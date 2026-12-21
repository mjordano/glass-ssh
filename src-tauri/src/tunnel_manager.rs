use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::net::{TcpListener as StdTcpListener, TcpStream as StdTcpStream};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use ssh2::{Channel, Session};
use tokio::net::TcpListener;
use tokio::sync::watch;

use crate::models::{AuthType, HostProfile, SshKeyItem, TunnelConfig, TunnelType};
use crate::ssh_manager::connect_tcp_with_timeout;

struct ActiveTunnel {
    stop_flag: Arc<AtomicBool>,
    stop_tx: watch::Sender<bool>,
}

pub struct TunnelManager {
    active: Mutex<HashMap<String, ActiveTunnel>>,
}

impl TunnelManager {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(HashMap::new()),
        }
    }

    pub fn is_active(&self, id: &str) -> bool {
        self.active
            .lock()
            .map(|m| m.contains_key(id))
            .unwrap_or(false)
    }

    pub fn start_tunnel(
        &self,
        mut tunnel: TunnelConfig,
        host: &HostProfile,
        key: Option<&SshKeyItem>,
    ) -> Result<TunnelConfig, String> {
        {
            let map = self.active.lock().map_err(|e| e.to_string())?;
            if map.contains_key(&tunnel.id) {
                tunnel.active = Some(true);
                return Ok(tunnel);
            }
        }

        let session = connect_ssh_session(host, key)?;
        let stop_flag = Arc::new(AtomicBool::new(false));
        let (stop_tx, stop_rx) = watch::channel(false);

        match tunnel.tunnel_type {
            TunnelType::Local => {
                start_local_forward(
                    tunnel.local_port,
                    tunnel.remote_host.clone(),
                    tunnel.remote_port,
                    session,
                    Arc::clone(&stop_flag),
                    stop_rx,
                )?;
            }
            TunnelType::Remote => {
                start_remote_forward(
                    tunnel.local_port,
                    tunnel.remote_host.clone(),
                    tunnel.remote_port,
                    session,
                    Arc::clone(&stop_flag),
                )?;
            }
        }

        {
            let mut map = self.active.lock().map_err(|e| e.to_string())?;
            map.insert(tunnel.id.clone(), ActiveTunnel { stop_flag, stop_tx });
        }

        tunnel.active = Some(true);
        Ok(tunnel)
    }

    pub fn stop_tunnel(&self, mut tunnel: TunnelConfig) -> Result<TunnelConfig, String> {
        let removed = {
            let mut map = self.active.lock().map_err(|e| e.to_string())?;
            map.remove(&tunnel.id)
        };

        if let Some(active) = removed {
            active.stop_flag.store(true, Ordering::SeqCst);
            let _ = active.stop_tx.send(true);
        }

        tunnel.active = Some(false);
        Ok(tunnel)
    }
}

fn connect_ssh_session(host: &HostProfile, key: Option<&SshKeyItem>) -> Result<Session, String> {
    let addr = format!("{}:{}", host.host, host.port);
    let tcp = connect_tcp_with_timeout(&addr, Duration::from_secs(12))
        .map_err(|e| format!("Tunnel TCP connect to {addr} failed: {e}"))?;
    let _ = tcp.set_nodelay(true);

    let mut session = Session::new().map_err(|e| format!("Failed to create SSH session: {e}"))?;
    session.set_timeout(15_000);
    session.set_tcp_stream(tcp);
    session
        .handshake()
        .map_err(|e| format!("Tunnel SSH handshake failed: {e}"))?;

    let auth_res = match host.auth_type {
        AuthType::Password => {
            session.userauth_password(&host.username, host.password.as_deref().unwrap_or(""))
        }
        AuthType::Key => {
            let key_item = key.ok_or_else(|| {
                "Key authentication selected for tunnel host, but key was not found".to_string()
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

    auth_res.map_err(|e| format!("Tunnel SSH authentication failed: {e}"))?;
    if !session.authenticated() {
        return Err("Tunnel SSH authentication did not succeed".to_string());
    }

    session.set_timeout(0);
    Ok(session)
}

fn start_local_forward(
    local_port: u16,
    remote_host: String,
    remote_port: u16,
    session: Session,
    stop_flag: Arc<AtomicBool>,
    mut stop_rx: watch::Receiver<bool>,
) -> Result<(), String> {
    // Verify we can bind the local port synchronously before returning success
    let bind_addr = format!("127.0.0.1:{local_port}");
    let std_listener = StdTcpListener::bind(&bind_addr)
        .map_err(|e| format!("Failed to bind local port {bind_addr}: {e}"))?;
    std_listener
        .set_nonblocking(true)
        .map_err(|e| format!("Failed to set nonblocking on listener: {e}"))?;

    let session_arc = Arc::new(Mutex::new(session));

    tauri::async_runtime::spawn(async move {
        let listener = match TcpListener::from_std(std_listener) {
            Ok(l) => l,
            Err(_) => return,
        };

        loop {
            tokio::select! {
                _ = stop_rx.changed() => {
                    if *stop_rx.borrow() {
                        break;
                    }
                }
                accept_res = listener.accept() => {
                    match accept_res {
                        Ok((stream, _addr)) => {
                            let std_stream = match stream.into_std() {
                                Ok(s) => s,
                                Err(_) => continue,
                            };
                            let sess = Arc::clone(&session_arc);
                            let r_host = remote_host.clone();
                            let flag = Arc::clone(&stop_flag);
                            thread::spawn(move || {
                                handle_local_connection(std_stream, sess, &r_host, remote_port, flag);
                            });
                        }
                        Err(_) => break,
                    }
                }
            }
        }
    });

    Ok(())
}

fn handle_local_connection(
    client: StdTcpStream,
    session: Arc<Mutex<Session>>,
    remote_host: &str,
    remote_port: u16,
    stop_flag: Arc<AtomicBool>,
) {
    let _ = client.set_nonblocking(true);

    let channel = {
        let guard = match session.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        guard.set_blocking(true);
        let ch = guard.channel_direct_tcpip(remote_host, remote_port, None);
        guard.set_blocking(false);
        match ch {
            Ok(c) => c,
            Err(_) => return,
        }
    };

    pump_bidirectional(client, channel, session, stop_flag);
}

fn start_remote_forward(
    local_port: u16,
    remote_host: String,
    remote_port: u16,
    session: Session,
    stop_flag: Arc<AtomicBool>,
) -> Result<(), String> {
    let bind_host = if remote_host.trim().is_empty() {
        None
    } else {
        Some(remote_host.as_str())
    };
    let (mut listener, _bound_port) = session
        .channel_forward_listen(remote_port, bind_host, None)
        .map_err(|e| format!("Failed to start remote forward on port {remote_port}: {e}"))?;

    session.set_blocking(false);
    let session_arc = Arc::new(Mutex::new(session));

    thread::spawn(move || {
        let mut consecutive_errors: u32 = 0;
        while !stop_flag.load(Ordering::SeqCst) {
            let accepted = {
                let _guard = match session_arc.lock() {
                    Ok(g) => g,
                    Err(_) => break,
                };
                listener.accept()
            };

            match accepted {
                Ok(channel) => {
                    consecutive_errors = 0;
                    let flag = Arc::clone(&stop_flag);
                    let sess = Arc::clone(&session_arc);
                    thread::spawn(move || {
                        if let Ok(local_stream) = StdTcpStream::connect(("127.0.0.1", local_port)) {
                            let _ = local_stream.set_nonblocking(true);
                            pump_bidirectional(local_stream, channel, sess, flag);
                        }
                    });
                }
                Err(e) if e.code() == ssh2::ErrorCode::Session(-37) => {
                    // LIBSSH2_ERROR_EAGAIN
                    consecutive_errors = 0;
                    thread::sleep(Duration::from_millis(20));
                }
                Err(_) => {
                    consecutive_errors += 1;
                    if consecutive_errors >= 10 {
                        break;
                    }
                    thread::sleep(Duration::from_millis(50));
                }
            }
        }
    });

    Ok(())
}

fn pump_bidirectional(
    mut stream: StdTcpStream,
    mut channel: Channel,
    session: Arc<Mutex<Session>>,
    stop_flag: Arc<AtomicBool>,
) {
    let mut tcp_buf = [0u8; 8192];
    let mut ssh_buf = [0u8; 8192];

    while !stop_flag.load(Ordering::SeqCst) {
        let mut did_work = false;

        // TCP -> SSH
        match stream.read(&mut tcp_buf) {
            Ok(0) => break,
            Ok(n) => {
                did_work = true;
                let guard = match session.lock() {
                    Ok(g) => g,
                    Err(_) => break,
                };
                guard.set_blocking(true);
                let write_res = channel.write_all(&tcp_buf[..n]).and_then(|_| channel.flush());
                guard.set_blocking(false);
                if write_res.is_err() {
                    break;
                }
            }
            Err(e) if e.kind() == io::ErrorKind::WouldBlock => {}
            Err(_) => break,
        }

        // SSH -> TCP
        let ssh_read = {
            let _guard = match session.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            channel.read(&mut ssh_buf)
        };

        match ssh_read {
            Ok(0) => {
                let is_eof = session
                    .lock()
                    .map(|_| channel.eof())
                    .unwrap_or(true);
                if is_eof {
                    break;
                }
            }
            Ok(n) => {
                did_work = true;
                if !write_all_nonblocking(&mut stream, &ssh_buf[..n], &stop_flag) {
                    break;
                }
            }
            Err(e) if e.kind() == io::ErrorKind::WouldBlock => {}
            Err(_) => break,
        }

        if !did_work {
            thread::sleep(Duration::from_millis(8));
        }
    }

    if let Ok(guard) = session.lock() {
        guard.set_blocking(true);
        let _ = channel.send_eof();
        let _ = channel.close();
        guard.set_blocking(false);
    }
}

fn write_all_nonblocking(
    stream: &mut StdTcpStream,
    mut buf: &[u8],
    stop_flag: &AtomicBool,
) -> bool {
    while !buf.is_empty() {
        if stop_flag.load(Ordering::SeqCst) {
            return false;
        }
        match stream.write(buf) {
            Ok(0) => return false,
            Ok(n) => buf = &buf[n..],
            Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                thread::sleep(Duration::from_millis(4));
            }
            Err(_) => return false,
        }
    }
    true
}
