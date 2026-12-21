use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;

use chrono::Utc;
use serde::{de::DeserializeOwned, Serialize};
use uuid::Uuid;

use crate::models::{AppSettings, HostProfile, SnippetItem, SshKeyItem, SshKeyType, TunnelConfig};

pub struct Storage {
    base_dir: PathBuf,
    lock: Mutex<()>,
}

impl Storage {
    pub fn new(base_dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&base_dir)
            .map_err(|e| format!("Failed to create config directory: {e}"))?;
        fs::create_dir_all(base_dir.join("keys"))
            .map_err(|e| format!("Failed to create keys directory: {e}"))?;

        let storage = Self {
            base_dir,
            lock: Mutex::new(()),
        };
        storage.ensure_defaults()?;
        Ok(storage)
    }

    fn ensure_defaults(&self) -> Result<(), String> {
        let snippets_path = self.base_dir.join("snippets.json");
        if !snippets_path.exists() {
            let defaults = default_snippets();
            self.write_json(&snippets_path, &defaults)?;
        }

        let settings_path = self.base_dir.join("settings.json");
        if !settings_path.exists() {
            self.write_json(&settings_path, &AppSettings::default())?;
        }

        Ok(())
    }

    fn read_json_vec<T: DeserializeOwned>(&self, filename: &str) -> Result<Vec<T>, String> {
        let path = self.base_dir.join(filename);
        if !path.exists() {
            return Ok(Vec::new());
        }
        let content = fs::read_to_string(&path)
            .map_err(|e| format!("Failed to read {}: {e}", path.display()))?;
        if content.trim().is_empty() {
            return Ok(Vec::new());
        }
        serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse {}: {e}", path.display()))
    }

    fn write_json<T: Serialize + ?Sized>(&self, path: &Path, value: &T) -> Result<(), String> {
        let content = serde_json::to_string_pretty(value)
            .map_err(|e| format!("Failed to serialize JSON: {e}"))?;
        let tmp_path = path.with_extension("json.tmp");
        fs::write(&tmp_path, content)
            .map_err(|e| format!("Failed to write {}: {e}", tmp_path.display()))?;
        if let Err(e) = fs::rename(&tmp_path, path) {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("Failed to commit {}: {e}", path.display()));
        }
        Ok(())
    }

    // ------------------------------------------------------------------------
    // Hosts
    // ------------------------------------------------------------------------

    pub fn list_hosts(&self) -> Result<Vec<HostProfile>, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        self.read_json_vec("hosts.json")
    }

    pub fn get_host(&self, id: &str) -> Result<Option<HostProfile>, String> {
        let hosts = self.list_hosts()?;
        Ok(hosts.into_iter().find(|h| h.id == id))
    }

    pub fn save_host(&self, mut host: HostProfile) -> Result<HostProfile, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        if host.id.trim().is_empty() {
            host.id = format!("host-{}", Uuid::new_v4());
        }
        let mut hosts: Vec<HostProfile> = self.read_json_vec("hosts.json")?;
        if let Some(existing) = hosts.iter_mut().find(|h| h.id == host.id) {
            *existing = host.clone();
        } else {
            hosts.insert(0, host.clone());
        }
        self.write_json(&self.base_dir.join("hosts.json"), &hosts)?;
        Ok(host)
    }

    pub fn touch_host_connected(&self, id: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let mut hosts: Vec<HostProfile> = self.read_json_vec("hosts.json")?;
        if let Some(existing) = hosts.iter_mut().find(|h| h.id == id) {
            existing.last_connected = Some(Utc::now().to_rfc3339());
            self.write_json(&self.base_dir.join("hosts.json"), &hosts)?;
        }
        Ok(())
    }

    pub fn delete_host(&self, id: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let mut hosts: Vec<HostProfile> = self.read_json_vec("hosts.json")?;
        hosts.retain(|h| h.id != id);
        self.write_json(&self.base_dir.join("hosts.json"), &hosts)
    }

    // ------------------------------------------------------------------------
    // SSH Keys
    // ------------------------------------------------------------------------

    pub fn list_keys(&self) -> Result<Vec<SshKeyItem>, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        self.read_json_vec("keys.json")
    }

    pub fn get_key(&self, id: &str) -> Result<Option<SshKeyItem>, String> {
        let keys = self.list_keys()?;
        Ok(keys.into_iter().find(|k| k.id == id))
    }

    pub fn generate_key(
        &self,
        name: String,
        key_type: SshKeyType,
        passphrase: Option<String>,
    ) -> Result<SshKeyItem, String> {
        #[cfg(target_os = "android")]
        {
            let _ = (name, key_type, passphrase);
            return Err("Key generation requires ssh-keygen, which is not available on Android. Please import an existing private key instead.".to_string());
        }

        #[cfg(not(target_os = "android"))]
        {
            let _guard = self.lock.lock().map_err(|e| e.to_string())?;
            let id = format!("key-{}", Uuid::new_v4());
            let safe_name: String = name
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
                .collect();
            let file_stem = if safe_name.is_empty() { id.clone() } else { format!("{safe_name}_{}", &id[4..12]) };
            let key_path = self.base_dir.join("keys").join(&file_stem);
            let pub_path = PathBuf::from(format!("{}.pub", key_path.display()));

            let type_arg = match key_type {
                SshKeyType::Ed25519 => "ed25519",
                SshKeyType::Rsa => "rsa",
            };

            let mut cmd = Command::new("ssh-keygen");
            cmd.arg("-t").arg(type_arg);
            if key_type == SshKeyType::Rsa {
                cmd.arg("-b").arg("4096");
            }
            cmd.arg("-f")
                .arg(&key_path)
                .arg("-N")
                .arg(passphrase.as_deref().unwrap_or(""))
                .arg("-C")
                .arg(&name);

            let output = cmd
                .output()
                .map_err(|e| format!("Failed to invoke ssh-keygen: {e}"))?;
            if !output.status.success() {
                let stderr = String::from_utf8_lossy(&output.stderr);
                return Err(format!("ssh-keygen failed: {stderr}"));
            }

            let public_key = fs::read_to_string(&pub_path)
                .map(|s| s.trim().to_string())
                .unwrap_or_default();
            let fingerprint = read_fingerprint(&pub_path)
                .or_else(|| read_fingerprint(&key_path))
                .unwrap_or_else(|| format!("SHA256:{}", &id[4..16]));

            let item = SshKeyItem {
                id,
                name,
                key_type,
                public_key,
                private_key_path: key_path.to_string_lossy().to_string(),
                fingerprint,
                created_at: Utc::now().to_rfc3339(),
            };

            let mut keys: Vec<SshKeyItem> = self.read_json_vec("keys.json")?;
            keys.insert(0, item.clone());
            self.write_json(&self.base_dir.join("keys.json"), &keys)?;
            Ok(item)
        }
    }

    pub fn import_key(&self, name: String, private_key_path: String) -> Result<SshKeyItem, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let path = PathBuf::from(&private_key_path);
        if !path.exists() {
            return Err(format!("Private key file not found: {private_key_path}"));
        }

        let pub_path = PathBuf::from(format!("{}.pub", path.display()));
        let public_key = if pub_path.exists() {
            fs::read_to_string(&pub_path)
                .map(|s| s.trim().to_string())
                .unwrap_or_default()
        } else {
            derive_public_key(&path).unwrap_or_default()
        };

        let key_type = if public_key.starts_with("ssh-rsa") {
            SshKeyType::Rsa
        } else {
            SshKeyType::Ed25519
        };

        let id = format!("key-{}", Uuid::new_v4());
        let fingerprint = read_fingerprint(&path)
            .or_else(|| {
                if pub_path.exists() {
                    read_fingerprint(&pub_path)
                } else {
                    None
                }
            })
            .unwrap_or_else(|| format!("SHA256:{}", &id[4..16]));

        let item = SshKeyItem {
            id,
            name,
            key_type,
            public_key,
            private_key_path,
            fingerprint,
            created_at: Utc::now().to_rfc3339(),
        };

        let mut keys: Vec<SshKeyItem> = self.read_json_vec("keys.json")?;
        keys.insert(0, item.clone());
        self.write_json(&self.base_dir.join("keys.json"), &keys)?;
        Ok(item)
    }

    pub fn delete_key(&self, id: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let mut keys: Vec<SshKeyItem> = self.read_json_vec("keys.json")?;
        keys.retain(|k| k.id != id);
        self.write_json(&self.base_dir.join("keys.json"), &keys)
    }

    // ------------------------------------------------------------------------
    // Snippets
    // ------------------------------------------------------------------------

    pub fn list_snippets(&self) -> Result<Vec<SnippetItem>, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        self.read_json_vec("snippets.json")
    }

    pub fn save_snippet(&self, mut snippet: SnippetItem) -> Result<SnippetItem, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        if snippet.id.trim().is_empty() {
            snippet.id = format!("snip-{}", Uuid::new_v4());
        }
        let mut snippets: Vec<SnippetItem> = self.read_json_vec("snippets.json")?;
        if let Some(existing) = snippets.iter_mut().find(|s| s.id == snippet.id) {
            *existing = snippet.clone();
        } else {
            snippets.insert(0, snippet.clone());
        }
        self.write_json(&self.base_dir.join("snippets.json"), &snippets)?;
        Ok(snippet)
    }

    pub fn delete_snippet(&self, id: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let mut snippets: Vec<SnippetItem> = self.read_json_vec("snippets.json")?;
        snippets.retain(|s| s.id != id);
        self.write_json(&self.base_dir.join("snippets.json"), &snippets)
    }

    // ------------------------------------------------------------------------
    // Tunnels
    // ------------------------------------------------------------------------

    pub fn list_tunnels(&self) -> Result<Vec<TunnelConfig>, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        self.read_json_vec("tunnels.json")
    }

    pub fn get_tunnel(&self, id: &str) -> Result<Option<TunnelConfig>, String> {
        let tunnels = self.list_tunnels()?;
        Ok(tunnels.into_iter().find(|t| t.id == id))
    }

    pub fn save_tunnel(&self, mut tunnel: TunnelConfig) -> Result<TunnelConfig, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        if tunnel.id.trim().is_empty() {
            tunnel.id = format!("tun-{}", Uuid::new_v4());
        }
        let mut tunnels: Vec<TunnelConfig> = self.read_json_vec("tunnels.json")?;
        if let Some(existing) = tunnels.iter_mut().find(|t| t.id == tunnel.id) {
            *existing = tunnel.clone();
        } else {
            tunnels.insert(0, tunnel.clone());
        }
        self.write_json(&self.base_dir.join("tunnels.json"), &tunnels)?;
        Ok(tunnel)
    }

    pub fn delete_tunnel(&self, id: &str) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let mut tunnels: Vec<TunnelConfig> = self.read_json_vec("tunnels.json")?;
        tunnels.retain(|t| t.id != id);
        self.write_json(&self.base_dir.join("tunnels.json"), &tunnels)
    }

    // ------------------------------------------------------------------------
    // Settings
    // ------------------------------------------------------------------------

    pub fn load_settings(&self) -> Result<AppSettings, String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let path = self.base_dir.join("settings.json");
        if !path.exists() {
            let defaults = AppSettings::default();
            self.write_json(&path, &defaults)?;
            return Ok(defaults);
        }
        let content = fs::read_to_string(&path)
            .map_err(|e| format!("Failed to read settings.json: {e}"))?;
        serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse settings.json: {e}"))
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        self.write_json(&self.base_dir.join("settings.json"), settings)
    }
}

fn read_fingerprint(path: &Path) -> Option<String> {
    let out = Command::new("ssh-keygen")
        .arg("-lf")
        .arg(path)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    stdout.split_whitespace().nth(1).map(|s| s.to_string())
}

fn derive_public_key(private_key_path: &Path) -> Option<String> {
    let out = Command::new("ssh-keygen")
        .arg("-y")
        .arg("-f")
        .arg(private_key_path)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn default_snippets() -> Vec<SnippetItem> {
    vec![
        SnippetItem {
            id: "snip-system-info".to_string(),
            name: "System Info".to_string(),
            command: "uname -a && lsb_release -a 2>/dev/null || cat /etc/os-release".to_string(),
            category: "System".to_string(),
            description: Some("Show kernel and OS distribution details".to_string()),
        },
        SnippetItem {
            id: "snip-disk-usage".to_string(),
            name: "Disk Usage".to_string(),
            command: "df -hT && du -sh * 2>/dev/null | sort -hr | head -n 10".to_string(),
            category: "Diagnostics".to_string(),
            description: Some("Show filesystem usage and top 10 largest items".to_string()),
        },
        SnippetItem {
            id: "snip-docker-ps".to_string(),
            name: "Docker PS".to_string(),
            command: "docker ps --format \"table {{.Names}}\\t{{.Status}}\\t{{.Ports}}\"".to_string(),
            category: "Docker".to_string(),
            description: Some("List running Docker containers cleanly".to_string()),
        },
        SnippetItem {
            id: "snip-tail-syslog".to_string(),
            name: "Tail Syslog".to_string(),
            command: "sudo tail -n 100 -f /var/log/syslog 2>/dev/null || sudo journalctl -n 100 -f".to_string(),
            category: "Logs".to_string(),
            description: Some("Follow recent system logs".to_string()),
        },
        SnippetItem {
            id: "snip-network-ports".to_string(),
            name: "Network Ports".to_string(),
            command: "ss -tulpn".to_string(),
            category: "Network".to_string(),
            description: Some("List listening TCP/UDP sockets and processes".to_string()),
        },
    ]
}
