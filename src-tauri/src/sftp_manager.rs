use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;

use chrono::{DateTime, Local, Utc};
use ssh2::Sftp;
use tauri::{AppHandle, Emitter};

use crate::models::{RemoteEntry, SftpOperation, SftpProgressEvent};
use crate::ssh_manager::SshManager;

const CHUNK_SIZE: usize = 64 * 1024;

pub fn sftp_list(ssh: &SshManager, session_id: &str, path: &str) -> Result<Vec<RemoteEntry>, String> {
    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;

        let target = if path.trim().is_empty() { "." } else { path };
        let entries = sftp
            .readdir(Path::new(target))
            .map_err(|e| format!("SFTP readdir '{target}' failed: {e}"))?;

        let base = target.trim_end_matches('/');
        let mut result = Vec::with_capacity(entries.len());

        for (entry_path, stat) in entries {
            let name = match entry_path.file_name().and_then(|n| n.to_str()) {
                Some(n) if n != "." && n != ".." => n.to_string(),
                _ => continue,
            };

            let full_path = if base.is_empty() {
                format!("/{name}")
            } else if base == "." {
                name.clone()
            } else {
                format!("{base}/{name}")
            };

            let is_dir = stat.is_dir();
            let size = stat.size.unwrap_or(0);
            let permissions = format_permissions(is_dir, stat.perm.unwrap_or(0));
            let modified = stat
                .mtime
                .and_then(|ts| DateTime::<Utc>::from_timestamp(ts as i64, 0))
                .map(|dt| dt.with_timezone(&Local).format("%Y-%m-%d %H:%M").to_string())
                .unwrap_or_else(|| "-".to_string());
            let owner = stat.uid.map(|u| u.to_string());

            result.push(RemoteEntry {
                name,
                path: full_path,
                is_dir,
                size,
                permissions,
                modified,
                owner,
            });
        }

        result.sort_by(|a, b| {
            b.is_dir
                .cmp(&a.is_dir)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        Ok(result)
    })
}

pub fn sftp_upload(
    app: &AppHandle,
    ssh: &SshManager,
    session_id: &str,
    local_path: &str,
    remote_path: &str,
) -> Result<(), String> {
    let mut local_file = File::open(local_path)
        .map_err(|e| format!("Failed to open local file '{local_path}': {e}"))?;
    let total_bytes = local_file
        .metadata()
        .map(|m| m.len())
        .unwrap_or(0);

    let file_name = Path::new(local_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("upload")
        .to_string();

    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;
        let mut remote_file = sftp
            .create(Path::new(remote_path))
            .map_err(|e| format!("Failed to create remote file '{remote_path}': {e}"))?;

        let mut buf = vec![0u8; CHUNK_SIZE];
        let mut bytes_transferred: u64 = 0;

        loop {
            let n = local_file
                .read(&mut buf)
                .map_err(|e| format!("Local read error: {e}"))?;
            if n == 0 {
                break;
            }
            remote_file
                .write_all(&buf[..n])
                .map_err(|e| format!("Remote write error: {e}"))?;
            bytes_transferred += n as u64;

            let _ = app.emit(
                "sftp-progress",
                SftpProgressEvent {
                    session_id: session_id.to_string(),
                    operation: SftpOperation::Upload,
                    file_name: file_name.clone(),
                    bytes_transferred,
                    total_bytes,
                },
            );
        }

        if total_bytes == 0 {
            let _ = app.emit(
                "sftp-progress",
                SftpProgressEvent {
                    session_id: session_id.to_string(),
                    operation: SftpOperation::Upload,
                    file_name,
                    bytes_transferred: 0,
                    total_bytes: 0,
                },
            );
        }

        remote_file
            .flush()
            .map_err(|e| format!("Remote flush error: {e}"))?;
        Ok(())
    })
}

pub fn sftp_download(
    app: &AppHandle,
    ssh: &SshManager,
    session_id: &str,
    remote_path: &str,
    local_path: &str,
) -> Result<(), String> {
    let file_name = remote_path
        .rsplit('/')
        .next()
        .filter(|s| !s.is_empty())
        .unwrap_or("download")
        .to_string();

    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;

        let stat = sftp
            .stat(Path::new(remote_path))
            .map_err(|e| format!("Failed to stat remote file '{remote_path}': {e}"))?;
        let total_bytes = stat.size.unwrap_or(0);

        let mut remote_file = sftp
            .open(Path::new(remote_path))
            .map_err(|e| format!("Failed to open remote file '{remote_path}': {e}"))?;
        let mut local_file = File::create(local_path)
            .map_err(|e| format!("Failed to create local file '{local_path}': {e}"))?;

        let mut buf = vec![0u8; CHUNK_SIZE];
        let mut bytes_transferred: u64 = 0;

        loop {
            let n = remote_file
                .read(&mut buf)
                .map_err(|e| format!("Remote read error: {e}"))?;
            if n == 0 {
                break;
            }
            local_file
                .write_all(&buf[..n])
                .map_err(|e| format!("Local write error: {e}"))?;
            bytes_transferred += n as u64;

            let _ = app.emit(
                "sftp-progress",
                SftpProgressEvent {
                    session_id: session_id.to_string(),
                    operation: SftpOperation::Download,
                    file_name: file_name.clone(),
                    bytes_transferred,
                    total_bytes,
                },
            );
        }

        if total_bytes == 0 {
            let _ = app.emit(
                "sftp-progress",
                SftpProgressEvent {
                    session_id: session_id.to_string(),
                    operation: SftpOperation::Download,
                    file_name,
                    bytes_transferred: 0,
                    total_bytes: 0,
                },
            );
        }

        local_file
            .flush()
            .map_err(|e| format!("Local flush error: {e}"))?;
        Ok(())
    })
}

pub fn sftp_read_file(
    ssh: &SshManager,
    session_id: &str,
    remote_path: &str,
) -> Result<String, String> {
    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;
        let mut file = sftp
            .open(Path::new(remote_path))
            .map_err(|e| format!("Failed to open '{remote_path}': {e}"))?;
        let mut buf = Vec::new();
        file.read_to_end(&mut buf)
            .map_err(|e| format!("Failed to read '{remote_path}': {e}"))?;
        Ok(String::from_utf8_lossy(&buf).to_string())
    })
}

pub fn sftp_write_file(
    ssh: &SshManager,
    session_id: &str,
    remote_path: &str,
    content: &str,
) -> Result<(), String> {
    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;
        let mut file = sftp
            .create(Path::new(remote_path))
            .map_err(|e| format!("Failed to create '{remote_path}': {e}"))?;
        file.write_all(content.as_bytes())
            .map_err(|e| format!("Failed to write '{remote_path}': {e}"))?;
        file.flush()
            .map_err(|e| format!("Failed to flush '{remote_path}': {e}"))?;
        Ok(())
    })
}

pub fn sftp_mkdir(
    ssh: &SshManager,
    session_id: &str,
    remote_path: &str,
) -> Result<(), String> {
    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;
        sftp.mkdir(Path::new(remote_path), 0o755)
            .map_err(|e| format!("Failed to mkdir '{remote_path}': {e}"))
    })
}

pub fn sftp_delete(
    ssh: &SshManager,
    session_id: &str,
    remote_path: &str,
    is_dir: bool,
) -> Result<(), String> {
    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;
        if is_dir {
            remove_dir_recursive(&sftp, Path::new(remote_path))
        } else {
            sftp.unlink(Path::new(remote_path))
                .map_err(|e| format!("Failed to delete '{remote_path}': {e}"))
        }
    })
}

fn remove_dir_recursive(sftp: &Sftp, dir: &Path) -> Result<(), String> {
    let entries = sftp
        .readdir(dir)
        .map_err(|e| format!("Failed to list directory '{}': {e}", dir.display()))?;
    for (path, stat) in entries {
        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            if name == "." || name == ".." {
                continue;
            }
        }
        if stat.is_dir() {
            remove_dir_recursive(sftp, &path)?;
        } else {
            sftp.unlink(&path)
                .map_err(|e| format!("Failed to delete '{}': {e}", path.display()))?;
        }
    }
    sftp.rmdir(dir)
        .map_err(|e| format!("Failed to remove directory '{}': {e}", dir.display()))
}

pub fn sftp_rename(
    ssh: &SshManager,
    session_id: &str,
    old_path: &str,
    new_path: &str,
) -> Result<(), String> {
    ssh.with_session(session_id, |session| {
        let sftp = session
            .sftp()
            .map_err(|e| format!("Failed to initialize SFTP subsystem: {e}"))?;
        sftp.rename(Path::new(old_path), Path::new(new_path), None)
            .map_err(|e| format!("Failed to rename '{old_path}' to '{new_path}': {e}"))
    })
}

fn format_permissions(is_dir: bool, mode: u32) -> String {
    let mut s = String::with_capacity(10);
    s.push(if is_dir { 'd' } else { '-' });
    let flags = [
        (0o400, 'r'),
        (0o200, 'w'),
        (0o100, 'x'),
        (0o040, 'r'),
        (0o020, 'w'),
        (0o010, 'x'),
        (0o004, 'r'),
        (0o002, 'w'),
        (0o001, 'x'),
    ];
    for (bit, ch) in flags {
        s.push(if mode & bit != 0 { ch } else { '-' });
    }
    s
}
