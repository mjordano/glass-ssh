use std::path::PathBuf;
use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::models::{
    AppSettings, AuthType, HostProfile, RemoteEntry, ServerStats, SnippetItem, SshKeyItem,
    SshKeyType, TunnelConfig,
};
use crate::sftp_manager;
use crate::ssh_manager::SshManager;
use crate::storage::Storage;
use crate::tunnel_manager::TunnelManager;

pub struct AppState {
    pub storage: Arc<Storage>,
    pub ssh: Arc<SshManager>,
    pub tunnels: Arc<TunnelManager>,
}

impl AppState {
    pub fn new(base_dir: PathBuf) -> Result<Self, String> {
        Ok(Self {
            storage: Arc::new(Storage::new(base_dir)?),
            ssh: Arc::new(SshManager::new()),
            tunnels: Arc::new(TunnelManager::new()),
        })
    }
}

// ============================================================================
// Hosts CRUD
// ============================================================================

#[tauri::command]
pub async fn list_hosts(state: State<'_, AppState>) -> Result<Vec<HostProfile>, String> {
    state.storage.list_hosts()
}

#[tauri::command]
pub async fn save_host(
    state: State<'_, AppState>,
    host: HostProfile,
) -> Result<HostProfile, String> {
    state.storage.save_host(host)
}

#[tauri::command]
pub async fn delete_host(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.storage.delete_host(&id)
}

// ============================================================================
// SSH Keys CRUD / Generate / Import
// ============================================================================

#[tauri::command]
pub async fn list_keys(state: State<'_, AppState>) -> Result<Vec<SshKeyItem>, String> {
    state.storage.list_keys()
}

#[tauri::command]
pub async fn generate_key(
    state: State<'_, AppState>,
    name: String,
    key_type: SshKeyType,
    passphrase: Option<String>,
) -> Result<SshKeyItem, String> {
    let storage = Arc::clone(&state.storage);
    tokio::task::spawn_blocking(move || storage.generate_key(name, key_type, passphrase))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn import_key(
    state: State<'_, AppState>,
    name: String,
    private_key_path: String,
) -> Result<SshKeyItem, String> {
    let storage = Arc::clone(&state.storage);
    tokio::task::spawn_blocking(move || storage.import_key(name, private_key_path))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn delete_key(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.storage.delete_key(&id)
}

// ============================================================================
// Snippets CRUD
// ============================================================================

#[tauri::command]
pub async fn list_snippets(state: State<'_, AppState>) -> Result<Vec<SnippetItem>, String> {
    state.storage.list_snippets()
}

#[tauri::command]
pub async fn save_snippet(
    state: State<'_, AppState>,
    snippet: SnippetItem,
) -> Result<SnippetItem, String> {
    state.storage.save_snippet(snippet)
}

#[tauri::command]
pub async fn delete_snippet(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.storage.delete_snippet(&id)
}

// ============================================================================
// Tunnels CRUD / Start / Stop
// ============================================================================

#[tauri::command]
pub async fn list_tunnels(state: State<'_, AppState>) -> Result<Vec<TunnelConfig>, String> {
    let mut tunnels = state.storage.list_tunnels()?;
    for t in &mut tunnels {
        t.active = Some(state.tunnels.is_active(&t.id));
    }
    Ok(tunnels)
}

#[tauri::command]
pub async fn save_tunnel(
    state: State<'_, AppState>,
    mut tunnel: TunnelConfig,
) -> Result<TunnelConfig, String> {
    tunnel.active = Some(state.tunnels.is_active(&tunnel.id));
    state.storage.save_tunnel(tunnel)
}

#[tauri::command]
pub async fn delete_tunnel(state: State<'_, AppState>, id: String) -> Result<(), String> {
    if let Ok(Some(tunnel)) = state.storage.get_tunnel(&id) {
        let _ = state.tunnels.stop_tunnel(tunnel);
    }
    state.storage.delete_tunnel(&id)
}

#[tauri::command]
pub async fn start_tunnel(
    state: State<'_, AppState>,
    id: String,
) -> Result<TunnelConfig, String> {
    let tunnel = state
        .storage
        .get_tunnel(&id)?
        .ok_or_else(|| format!("Tunnel not found: {id}"))?;
    let host = state
        .storage
        .get_host(&tunnel.host_id)?
        .ok_or_else(|| format!("Host not found for tunnel: {}", tunnel.host_id))?;
    let key = if host.auth_type == AuthType::Key {
        if let Some(ref key_id) = host.key_id {
            state.storage.get_key(key_id)?
        } else {
            None
        }
    } else {
        None
    };

    let tunnels_mgr = Arc::clone(&state.tunnels);
    tokio::task::spawn_blocking(move || tunnels_mgr.start_tunnel(tunnel, &host, key.as_ref()))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn stop_tunnel(
    state: State<'_, AppState>,
    id: String,
) -> Result<TunnelConfig, String> {
    let tunnel = state
        .storage
        .get_tunnel(&id)?
        .ok_or_else(|| format!("Tunnel not found: {id}"))?;
    state.tunnels.stop_tunnel(tunnel)
}

// ============================================================================
// SSH Session Lifecycle
// ============================================================================

#[tauri::command]
pub async fn ssh_connect(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    host_id: String,
    cols: Option<u32>,
    rows: Option<u32>,
) -> Result<String, String> {
    let host = state
        .storage
        .get_host(&host_id)?
        .ok_or_else(|| format!("Host profile not found: {host_id}"))?;

    let key = if host.auth_type == AuthType::Key {
        if let Some(ref key_id) = host.key_id {
            state.storage.get_key(key_id)?
        } else {
            None
        }
    } else {
        None
    };

    let ssh = Arc::clone(&state.ssh);
    let storage = Arc::clone(&state.storage);
    let cols = cols.unwrap_or(120);
    let rows = rows.unwrap_or(32);

    let cwd = tokio::task::spawn_blocking(move || {
        let cwd = ssh.connect(app, session_id, &host, key.as_ref(), cols, rows)?;
        let _ = storage.touch_host_connected(&host.id);
        Ok::<String, String>(cwd)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))??;

    Ok(cwd)
}

#[tauri::command]
pub async fn ssh_write(
    state: State<'_, AppState>,
    session_id: String,
    data: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || ssh.write(&session_id, &data))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn ssh_resize(
    state: State<'_, AppState>,
    session_id: String,
    cols: u32,
    rows: u32,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || ssh.resize(&session_id, cols, rows))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn ssh_disconnect(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || ssh.disconnect(&app, &session_id))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn ssh_exec_stats(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<ServerStats, String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || ssh.exec_stats(&session_id))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

// ============================================================================
// SFTP / SCP Operations
// ============================================================================

#[tauri::command]
pub async fn sftp_list(
    state: State<'_, AppState>,
    session_id: String,
    path: String,
) -> Result<Vec<RemoteEntry>, String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || sftp_manager::sftp_list(&ssh, &session_id, &path))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_upload(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    local_path: String,
    remote_path: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || {
        sftp_manager::sftp_upload(&app, &ssh, &session_id, &local_path, &remote_path)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_download(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    remote_path: String,
    local_path: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || {
        sftp_manager::sftp_download(&app, &ssh, &session_id, &remote_path, &local_path)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_read_file(
    state: State<'_, AppState>,
    session_id: String,
    remote_path: String,
) -> Result<String, String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || sftp_manager::sftp_read_file(&ssh, &session_id, &remote_path))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_write_file(
    state: State<'_, AppState>,
    session_id: String,
    remote_path: String,
    content: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || {
        sftp_manager::sftp_write_file(&ssh, &session_id, &remote_path, &content)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_mkdir(
    state: State<'_, AppState>,
    session_id: String,
    remote_path: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || sftp_manager::sftp_mkdir(&ssh, &session_id, &remote_path))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_delete(
    state: State<'_, AppState>,
    session_id: String,
    remote_path: String,
    is_dir: bool,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || {
        sftp_manager::sftp_delete(&ssh, &session_id, &remote_path, is_dir)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
pub async fn sftp_rename(
    state: State<'_, AppState>,
    session_id: String,
    old_path: String,
    new_path: String,
) -> Result<(), String> {
    let ssh = Arc::clone(&state.ssh);
    tokio::task::spawn_blocking(move || {
        sftp_manager::sftp_rename(&ssh, &session_id, &old_path, &new_path)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

// ============================================================================
// Settings
// ============================================================================

#[tauri::command]
pub async fn load_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    state.storage.load_settings()
}

#[tauri::command]
pub async fn save_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<(), String> {
    state.storage.save_settings(&settings)
}
