use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use ssh2::{Channel, Session};
use tauri::{AppHandle, Emitter};

use crate::models::{
    AuthType, HostProfile, ServerStats, SessionStatus, SshKeyItem, SshOutputEvent, SshStatusEvent,
};

struct BlockingGuard<'a> {
    session: &'a Session,
}

impl<'a> BlockingGuard<'a> {
    fn new(session: &'a Session) -> Self {
        session.set_blocking(true);
        Self { session }
    }
}

impl<'a> Drop for BlockingGuard<'a> {
    fn drop(&mut self) {
        self.session.set_blocking(false);
    }
}

pub struct SshSessionInner {
    pub session: Session,
    pub channel: Channel,
}

// SAFETY: `Session` and `Channel` are protected by the same `Mutex<SshSessionInner>`,
// ensuring libssh2 is never accessed concurrently from multiple threads.
unsafe impl Send for SshSessionInner {}

pub struct SshSessionHandle {
    pub host_id: String,
    pub inner: Arc<Mutex<SshSessionInner>>,
    pub closed: Arc<AtomicBool>,
}

pub struct SshManager {
    sessions: Mutex<HashMap<String, Arc<SshSessionHandle>>>,
}

impl SshManager {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }

    pub fn connect(
        &self,
        app: AppHandle,
        session_id: String,
        host: &HostProfile,
        key: Option<&SshKeyItem>,
        cols: u32,
        rows: u32,
    ) -> Result<String, String> {
        let _ = app.emit(
            "ssh-status",
            SshStatusEvent {
                session_id: session_id.clone(),
                status: SessionStatus::Connecting,
                message: None,
            },
        );

        let addr = format!("{}:{}", host.host, host.port);
        let tcp = TcpStream::connect(&addr).map_err(|e| {
            let msg = format!("TCP connect to {addr} failed: {e}");
            let _ = app.emit(
                "ssh-status",
                SshStatusEvent {
                    session_id: session_id.clone(),
                    status: SessionStatus::Error,
                    message: Some(msg.clone()),
                },
            );
            msg
        })?;

        let mut session = Session::new().map_err(|e| format!("Failed to create SSH session: {e}"))?;
        session.set_tcp_stream(tcp);
        session.handshake().map_err(|e| {
            let msg = format!("SSH handshake failed: {e}");
            let _ = app.emit(
                "ssh-status",
                SshStatusEvent {
                    session_id: session_id.clone(),
                    status: SessionStatus::Error,
                    message: Some(msg.clone()),
                },
            );
            msg
        })?;

        // Authenticate
        let auth_res = match host.auth_type {
            AuthType::Password => {
                let password = host.password.as_deref().unwrap_or("");
                session.userauth_password(&host.username, password)
            }
            AuthType::Key => {
                let key_item = key.ok_or_else(|| {
                    "Key authentication selected, but no matching SSH key was found".to_string()
                })?;
                let priv_path = Path::new(&key_item.private_key_path);
                let pub_path_str = format!("{}.pub", key_item.private_key_path);
                let pub_path = Path::new(&pub_path_str);
                let pub_opt = if pub_path.exists() { Some(pub_path) } else { None };
                session.userauth_pubkey_file(
                    &host.username,
                    pub_opt,
                    priv_path,
                    host.password.as_deref(),
                )
            }
            AuthType::Agent => session.userauth_agent(&host.username),
        };

        if let Err(e) = auth_res {
            let msg = format!("Authentication failed for {}: {e}", host.username);
            let _ = app.emit(
                "ssh-status",
                SshStatusEvent {
                    session_id: session_id.clone(),
                    status: SessionStatus::Error,
                    message: Some(msg.clone()),
                },
            );
            return Err(msg);
        }

        if !session.authenticated() {
            let msg = "SSH authentication did not succeed".to_string();
            let _ = app.emit(
                "ssh-status",
                SshStatusEvent {
                    session_id: session_id.clone(),
                    status: SessionStatus::Error,
                    message: Some(msg.clone()),
                },
            );
            return Err(msg);
        }

        // Determine initial working directory via a quick one-shot channel
        let initial_cwd = Self::query_pwd(&session).unwrap_or_else(|_| "/".to_string());

        // Open primary PTY shell channel
        let mut channel = session
            .channel_session()
            .map_err(|e| format!("Failed to open SSH channel: {e}"))?;
        channel
            .request_pty("xterm-256color", None, Some((cols.max(20), rows.max(5), 0, 0)))
            .map_err(|e| format!("Failed to request PTY: {e}"))?;
        channel
            .shell()
            .map_err(|e| format!("Failed to start shell: {e}"))?;

        session.set_blocking(false);

        let inner = Arc::new(Mutex::new(SshSessionInner { session, channel }));
        let closed = Arc::new(AtomicBool::new(false));

        let handle = Arc::new(SshSessionHandle {
            host_id: host.id.clone(),
            inner: Arc::clone(&inner),
            closed: Arc::clone(&closed),
        });

        {
            let mut map = self.sessions.lock().map_err(|e| e.to_string())?;
            if let Some(prev) = map.insert(session_id.clone(), handle) {
                prev.closed.store(true, Ordering::SeqCst);
            }
        }

        let _ = app.emit(
            "ssh-status",
            SshStatusEvent {
                session_id: session_id.clone(),
                status: SessionStatus::Connected,
                message: None,
            },
        );

        // Spawn reader thread for PTY output
        let reader_app = app.clone();
        let reader_session_id = session_id;
        thread::spawn(move || {
            let mut buf = [0u8; 8192];
            loop {
                if closed.load(Ordering::SeqCst) {
                    break;
                }

                let read_result = {
                    let mut guard = match inner.lock() {
                        Ok(g) => g,
                        Err(_) => break,
                    };
                    let stdout_res = guard.channel.read(&mut buf);
                    match stdout_res {
                        Ok(0) => {
                            if guard.channel.eof() {
                                Ok(None)
                            } else {
                                Err(io::Error::new(io::ErrorKind::WouldBlock, "not eof"))
                            }
                        }
                        Ok(n) => Ok(Some(buf[..n].to_vec())),
                        Err(e) => Err(e),
                    }
                };

                match read_result {
                    Ok(Some(bytes)) => {
                        let data = String::from_utf8_lossy(&bytes).to_string();
                        let _ = reader_app.emit(
                            "ssh-output",
                            SshOutputEvent {
                                session_id: reader_session_id.clone(),
                                data,
                            },
                        );
                    }
                    Ok(None) => {
                        let _ = reader_app.emit(
                            "ssh-status",
                            SshStatusEvent {
                                session_id: reader_session_id.clone(),
                                status: SessionStatus::Disconnected,
                                message: Some("Remote shell closed".to_string()),
                            },
                        );
                        break;
                    }
                    Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(12));
                    }
                    Err(e) => {
                        let status = if closed.load(Ordering::SeqCst) {
                            SessionStatus::Disconnected
                        } else {
                            SessionStatus::Error
                        };
                        let _ = reader_app.emit(
                            "ssh-status",
                            SshStatusEvent {
                                session_id: reader_session_id.clone(),
                                status,
                                message: Some(format!("SSH read error: {e}")),
                            },
                        );
                        break;
                    }
                }
            }
        });

        Ok(initial_cwd)
    }

    fn query_pwd(session: &Session) -> Result<String, String> {
        let mut ch = session
            .channel_session()
            .map_err(|e| format!("channel_session failed: {e}"))?;
        ch.exec("pwd").map_err(|e| format!("exec pwd failed: {e}"))?;
        let mut out = String::new();
        ch.read_to_string(&mut out)
            .map_err(|e| format!("read pwd failed: {e}"))?;
        let _ = ch.wait_close();
        let trimmed = out.trim().to_string();
        if trimmed.is_empty() {
            Ok("/".to_string())
        } else {
            Ok(trimmed)
        }
    }

    pub fn write(&self, session_id: &str, data: &str) -> Result<(), String> {
        let handle = self.get_handle(session_id)?;
        let mut guard = handle.inner.lock().map_err(|e| e.to_string())?;
        let _blocking = BlockingGuard::new(&guard.session);
        guard
            .channel
            .write_all(data.as_bytes())
            .map_err(|e| format!("SSH write failed: {e}"))?;
        guard
            .channel
            .flush()
            .map_err(|e| format!("SSH flush failed: {e}"))?;
        Ok(())
    }

    pub fn resize(&self, session_id: &str, cols: u32, rows: u32) -> Result<(), String> {
        let handle = self.get_handle(session_id)?;
        let mut guard = handle.inner.lock().map_err(|e| e.to_string())?;
        let _blocking = BlockingGuard::new(&guard.session);
        guard
            .channel
            .request_pty_size(cols.max(10), rows.max(4), None, None)
            .map_err(|e| format!("SSH resize failed: {e}"))?;
        Ok(())
    }

    pub fn disconnect(&self, app: &AppHandle, session_id: &str) -> Result<(), String> {
        let handle = {
            let mut map = self.sessions.lock().map_err(|e| e.to_string())?;
            map.remove(session_id)
        };

        if let Some(handle) = handle {
            handle.closed.store(true, Ordering::SeqCst);
            if let Ok(mut guard) = handle.inner.lock() {
                let _blocking = BlockingGuard::new(&guard.session);
                let _ = guard.channel.send_eof();
                let _ = guard.channel.close();
                let _ = guard.session.disconnect(None, "Disconnected by user", None);
            }
        }

        let _ = app.emit(
            "ssh-status",
            SshStatusEvent {
                session_id: session_id.to_string(),
                status: SessionStatus::Disconnected,
                message: None,
            },
        );
        Ok(())
    }

    pub fn exec_stats(&self, session_id: &str) -> Result<ServerStats, String> {
        self.with_session(session_id, |session| {
            let cmd = concat!(
                "(grep '^cpu ' /proc/stat; sleep 0.15; grep '^cpu ' /proc/stat) | ",
                "awk 'NR==1{u1=$2+$4; t1=$2+$3+$4+$5+$6+$7+$8} ",
                "NR==2{u2=$2+$4; t2=$2+$3+$4+$5+$6+$7+$8; dt=t2-t1; ",
                "if(dt>0) printf \"%.1f\\n\", (u2-u1)*100/dt; else print \"0.0\"}'; ",
                "free -m | awk '/^Mem:/{print $3\" \"$2}'; ",
                "df -P / | awk 'NR==2{gsub(/%/,\"\",$5); print $5}'; ",
                "awk '{d=int($1/86400); h=int(($1%86400)/3600); m=int(($1%3600)/60); ",
                "if(d>0) printf \"%dd %02dh %02dm\\n\",d,h,m; else printf \"%02dh %02dm\\n\",h,m}' /proc/uptime; ",
                "awk '{print $1\", \"$2\", \"$3}' /proc/loadavg"
            );

            let mut ch = session
                .channel_session()
                .map_err(|e| format!("Failed to open stats channel: {e}"))?;
            ch.exec(cmd)
                .map_err(|e| format!("Failed to execute stats command: {e}"))?;
            let mut out = String::new();
            ch.read_to_string(&mut out)
                .map_err(|e| format!("Failed to read stats output: {e}"))?;
            let _ = ch.wait_close();

            let lines: Vec<&str> = out.lines().map(str::trim).collect();
            let cpu_percent = lines
                .first()
                .and_then(|s| s.parse::<f64>().ok())
                .unwrap_or(0.0);

            let (mem_used_mb, mem_total_mb) = lines
                .get(1)
                .map(|s| {
                    let mut parts = s.split_whitespace();
                    let used = parts.next().and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
                    let total = parts.next().and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
                    (used, total)
                })
                .unwrap_or((0, 0));

            let disk_percent = lines
                .get(2)
                .and_then(|s| s.parse::<u64>().ok())
                .unwrap_or(0);

            let uptime = lines
                .get(3)
                .map(|s| (*s).to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "unknown".to_string());

            let load_avg = lines
                .get(4)
                .map(|s| (*s).to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "0.00, 0.00, 0.00".to_string());

            Ok(ServerStats {
                cpu_percent,
                mem_used_mb,
                mem_total_mb,
                disk_percent,
                uptime,
                load_avg,
            })
        })
    }

    pub fn with_session<F, R>(&self, session_id: &str, f: F) -> Result<R, String>
    where
        F: FnOnce(&Session) -> Result<R, String>,
    {
        let handle = self.get_handle(session_id)?;
        let guard = handle.inner.lock().map_err(|e| e.to_string())?;
        let _blocking = BlockingGuard::new(&guard.session);
        f(&guard.session)
    }

    fn get_handle(&self, session_id: &str) -> Result<Arc<SshSessionHandle>, String> {
        let map = self.sessions.lock().map_err(|e| e.to_string())?;
        map.get(session_id)
            .cloned()
            .ok_or_else(|| format!("Active SSH session not found: {session_id}"))
    }
}
