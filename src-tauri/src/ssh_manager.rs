use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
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
        let tcp = connect_tcp_with_timeout(&addr, Duration::from_secs(12)).map_err(|e| {
            let msg = format!("TCP connect to {addr} failed: {e}");
            emit_error(&app, &session_id, msg.clone());
            msg
        })?;
        let _ = tcp.set_nodelay(true);

        let mut session = Session::new().map_err(|e| {
            let msg = format!("Failed to create SSH session: {e}");
            emit_error(&app, &session_id, msg.clone());
            msg
        })?;
        session.set_timeout(15_000);
        session.set_tcp_stream(tcp);
        session.handshake().map_err(|e| {
            let msg = format!("SSH handshake failed: {e}");
            emit_error(&app, &session_id, msg.clone());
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
                    let msg = "Key authentication selected, but no matching SSH key was found".to_string();
                    emit_error(&app, &session_id, msg.clone());
                    msg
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
            emit_error(&app, &session_id, msg.clone());
            return Err(msg);
        }

        if !session.authenticated() {
            let msg = "SSH authentication did not succeed".to_string();
            emit_error(&app, &session_id, msg.clone());
            return Err(msg);
        }

        // Determine initial working directory via a quick one-shot channel
        let initial_cwd = Self::query_pwd(&session).unwrap_or_else(|_| "/".to_string());

        // Open primary PTY shell channel
        let mut channel = session.channel_session().map_err(|e| {
            let msg = format!("Failed to open SSH channel: {e}");
            emit_error(&app, &session_id, msg.clone());
            msg
        })?;
        channel
            .request_pty("xterm-256color", None, Some((cols.max(20), rows.max(5), 0, 0)))
            .map_err(|e| {
                let msg = format!("Failed to request PTY: {e}");
                emit_error(&app, &session_id, msg.clone());
                msg
            })?;
        channel.shell().map_err(|e| {
            let msg = format!("Failed to start shell: {e}");
            emit_error(&app, &session_id, msg.clone());
            msg
        })?;

        session.set_timeout(0);
        session.set_blocking(false);

        let inner = Arc::new(Mutex::new(SshSessionInner { session, channel }));
        let closed = Arc::new(AtomicBool::new(false));

        let handle = Arc::new(SshSessionHandle {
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
            let mut pending: Vec<u8> = Vec::with_capacity(4);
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
                        pending.extend_from_slice(&bytes);
                        let data = drain_utf8_prefix(&mut pending);
                        if !data.is_empty() {
                            let _ = reader_app.emit(
                                "ssh-output",
                                SshOutputEvent {
                                    session_id: reader_session_id.clone(),
                                    data,
                                },
                            );
                        }
                    }
                    Ok(None) => {
                        if !pending.is_empty() {
                            let data = String::from_utf8_lossy(&pending).to_string();
                            pending.clear();
                            let _ = reader_app.emit(
                                "ssh-output",
                                SshOutputEvent {
                                    session_id: reader_session_id.clone(),
                                    data,
                                },
                            );
                        }
                        if !closed.load(Ordering::SeqCst) {
                            let _ = reader_app.emit(
                                "ssh-status",
                                SshStatusEvent {
                                    session_id: reader_session_id.clone(),
                                    status: SessionStatus::Disconnected,
                                    message: Some("Remote shell closed".to_string()),
                                },
                            );
                        }
                        break;
                    }
                    Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(12));
                    }
                    Err(e) => {
                        if !closed.load(Ordering::SeqCst) {
                            let _ = reader_app.emit(
                                "ssh-status",
                                SshStatusEvent {
                                    session_id: reader_session_id.clone(),
                                    status: SessionStatus::Error,
                                    message: Some(format!("SSH read error: {e}")),
                                },
                            );
                        }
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
        let inner = &mut *guard;
        let _blocking = BlockingGuard::new(&inner.session);
        inner
            .channel
            .write_all(data.as_bytes())
            .map_err(|e| format!("SSH write failed: {e}"))?;
        inner
            .channel
            .flush()
            .map_err(|e| format!("SSH flush failed: {e}"))?;
        Ok(())
    }

    pub fn resize(&self, session_id: &str, cols: u32, rows: u32) -> Result<(), String> {
        let handle = self.get_handle(session_id)?;
        let mut guard = handle.inner.lock().map_err(|e| e.to_string())?;
        let inner = &mut *guard;
        let _blocking = BlockingGuard::new(&inner.session);
        inner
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
                let inner = &mut *guard;
                let _blocking = BlockingGuard::new(&inner.session);
                let _ = inner.channel.send_eof();
                let _ = inner.channel.close();
                let _ = inner.session.disconnect(None, "Disconnected by user", None);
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

fn emit_error(app: &AppHandle, session_id: &str, message: String) {
    let _ = app.emit(
        "ssh-status",
        SshStatusEvent {
            session_id: session_id.to_string(),
            status: SessionStatus::Error,
            message: Some(message),
        },
    );
}

pub(crate) fn connect_tcp_with_timeout(addr: &str, timeout: Duration) -> io::Result<TcpStream> {
    let mut last_err = None;
    for sock_addr in addr.to_socket_addrs()? {
        match TcpStream::connect_timeout(&sock_addr, timeout) {
            Ok(stream) => return Ok(stream),
            Err(e) => last_err = Some(e),
        }
    }
    Err(last_err.unwrap_or_else(|| {
        io::Error::new(io::ErrorKind::AddrNotAvailable, "Could not resolve host address")
    }))
}

fn drain_utf8_prefix(pending: &mut Vec<u8>) -> String {
    let mut out = String::new();
    while !pending.is_empty() {
        match std::str::from_utf8(pending) {
            Ok(valid) => {
                out.push_str(valid);
                pending.clear();
                break;
            }
            Err(err) => {
                let valid_up_to = err.valid_up_to();
                if valid_up_to > 0 {
                    out.push_str(std::str::from_utf8(&pending[..valid_up_to]).unwrap_or_default());
                    pending.drain(..valid_up_to);
                }
                match err.error_len() {
                    Some(invalid_len) => {
                        out.push(char::REPLACEMENT_CHARACTER);
                        pending.drain(..invalid_len);
                    }
                    None => {
                        // Incomplete multi-byte UTF-8 sequence at chunk boundary; wait for more bytes.
                        break;
                    }
                }
            }
        }
    }
    out
}
