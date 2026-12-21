import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  AppSettings,
  HostProfile,
  RemoteEntry,
  ServerStats,
  SftpProgressEvent,
  SnippetItem,
  SshKeyItem,
  SshKeyType,
  SshOutputEvent,
  SshStatusEvent,
  TunnelConfig,
} from '../types';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export const isTauri = (): boolean =>
  typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);

// ============================================================================
// Browser Preview Mock Store (used only when running in Vite without Tauri)
// ============================================================================

const mockListeners = new Map<string, Set<(payload: unknown) => void>>();

function emitMockEvent<T>(eventName: string, payload: T): void {
  const listeners = mockListeners.get(eventName);
  if (!listeners) return;
  listeners.forEach((cb) => cb(payload));
}

function subscribeMockEvent<T>(
  eventName: string,
  handler: (payload: T) => void
): UnlistenFn {
  if (!mockListeners.has(eventName)) {
    mockListeners.set(eventName, new Set());
  }
  const set = mockListeners.get(eventName)!;
  const wrapped = (p: unknown) => handler(p as T);
  set.add(wrapped);
  return () => {
    set.delete(wrapped);
  };
}

let mockHosts: HostProfile[] = [
  {
    id: 'host-prod-1',
    name: 'Production API (eu-central)',
    host: '192.168.10.42',
    port: 22,
    username: 'deploy',
    authType: 'key',
    keyId: 'key-1',
    group: 'Production',
    colorTag: '#38bdf8',
    lastConnected: new Date(Date.now() - 3600_000).toISOString(),
    favorite: true,
  },
  {
    id: 'host-stg-1',
    name: 'Staging Web Node',
    host: '10.0.4.18',
    port: 2222,
    username: 'ubuntu',
    authType: 'password',
    group: 'Staging',
    colorTag: '#a78bfa',
    lastConnected: new Date(Date.now() - 86400_000).toISOString(),
    favorite: false,
  },
  {
    id: 'host-db-1',
    name: 'Postgres Primary',
    host: '10.0.8.90',
    port: 22,
    username: 'postgres',
    authType: 'agent',
    group: 'Databases',
    colorTag: '#34d399',
    favorite: true,
  },
];

let mockKeys: SshKeyItem[] = [
  {
    id: 'key-1',
    name: 'workstation-ed25519',
    type: 'ed25519',
    publicKey: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGlassSSHMockKeyPreviewOnly dev@glassssh',
    privateKeyPath: 'C:\\Users\\user\\.ssh\\id_ed25519',
    fingerprint: 'SHA256:xK9mP2vQ8rT4nL7wZ1yC5bJ6hF3dG0aE9sU8iO2pM4',
    createdAt: new Date(Date.now() - 7 * 86400_000).toISOString(),
  },
];

let mockSnippets: SnippetItem[] = [
  {
    id: 'snip-1',
    name: 'Docker PS',
    command: 'docker ps --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"',
    category: 'Docker',
    description: 'List running containers cleanly',
  },
  {
    id: 'snip-2',
    name: 'Systemd Failed Units',
    command: 'systemctl --failed',
    category: 'System',
    description: 'Check failed systemd services',
  },
  {
    id: 'snip-3',
    name: 'Disk Usage Top 10',
    command: 'du -sh * | sort -hr | head -n 10',
    category: 'Diagnostics',
    description: 'Find largest folders in current directory',
  },
];

let mockTunnels: TunnelConfig[] = [
  {
    id: 'tun-1',
    hostId: 'host-db-1',
    name: 'Postgres Local Forward',
    type: 'local',
    localPort: 15432,
    remoteHost: '127.0.0.1',
    remotePort: 5432,
    active: false,
  },
];

let mockSettings: AppSettings = {
  glassPreset: 'frosted-clear',
  blurIntensity: 24,
  glassOpacity: 0.72,
  accentColor: '#38bdf8',
  terminalTheme: 'macos-dark',
  fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
  fontSize: 13,
  cursorStyle: 'bar',
  showFolderTree: true,
  swapSplitSides: false,
};

const mockRemoteFiles: Record<string, RemoteEntry[]> = {
  '/home/deploy': [
    { name: '.ssh', path: '/home/deploy/.ssh', isDir: true, size: 4096, permissions: 'drwx------', modified: '2026-12-20 14:12', owner: 'deploy' },
    { name: 'app', path: '/home/deploy/app', isDir: true, size: 4096, permissions: 'drwxr-xr-x', modified: '2026-12-21 09:30', owner: 'deploy' },
    { name: 'logs', path: '/home/deploy/logs', isDir: true, size: 4096, permissions: 'drwxr-xr-x', modified: '2026-12-21 18:01', owner: 'deploy' },
    { name: 'docker-compose.yml', path: '/home/deploy/docker-compose.yml', isDir: false, size: 2418, permissions: '-rw-r--r--', modified: '2026-12-19 11:45', owner: 'deploy' },
    { name: '.env.production', path: '/home/deploy/.env.production', isDir: false, size: 612, permissions: '-rw-------', modified: '2026-12-18 08:20', owner: 'deploy' },
    { name: 'deploy.sh', path: '/home/deploy/deploy.sh', isDir: false, size: 1840, permissions: '-rwxr-xr-x', modified: '2026-12-15 16:04', owner: 'deploy' },
  ],
  '/home/deploy/app': [
    { name: 'src', path: '/home/deploy/app/src', isDir: true, size: 4096, permissions: 'drwxr-xr-x', modified: '2026-12-21 09:30', owner: 'deploy' },
    { name: 'package.json', path: '/home/deploy/app/package.json', isDir: false, size: 1024, permissions: '-rw-r--r--', modified: '2026-12-21 09:28', owner: 'deploy' },
    { name: 'README.md', path: '/home/deploy/app/README.md', isDir: false, size: 3200, permissions: '-rw-r--r--', modified: '2026-12-10 12:00', owner: 'deploy' },
  ],
  '/home/deploy/logs': [
    { name: 'nginx-access.log', path: '/home/deploy/logs/nginx-access.log', isDir: false, size: 1482904, permissions: '-rw-r-----', modified: '2026-12-21 18:22', owner: 'www-data' },
    { name: 'app.log', path: '/home/deploy/logs/app.log', isDir: false, size: 542100, permissions: '-rw-r--r--', modified: '2026-12-21 18:24', owner: 'deploy' },
  ],
};

const mockFileContents: Record<string, string> = {
  '/home/deploy/docker-compose.yml':
    'services:\n  api:\n    image: ghcr.io/glassssh/api:latest\n    restart: unless-stopped\n    ports:\n      - "8080:8080"\n',
  '/home/deploy/deploy.sh':
    '#!/usr/bin/env bash\nset -euo pipefail\ndocker compose pull && docker compose up -d\n',
  '/home/deploy/app/package.json':
    '{\n  "name": "sample-service",\n  "version": "1.2.0",\n  "private": true\n}\n',
};

// ============================================================================
// Typed IPC Wrapper
// ============================================================================

export const tauriApi = {
  // Hosts CRUD
  async listHosts(): Promise<HostProfile[]> {
    if (!isTauri()) return [...mockHosts];
    return invoke<HostProfile[]>('list_hosts');
  },

  async saveHost(host: HostProfile): Promise<HostProfile> {
    if (!isTauri()) {
      const idx = mockHosts.findIndex((h) => h.id === host.id);
      if (idx >= 0) mockHosts[idx] = host;
      else mockHosts = [host, ...mockHosts];
      return host;
    }
    return invoke<HostProfile>('save_host', { host });
  },

  async deleteHost(id: string): Promise<void> {
    if (!isTauri()) {
      mockHosts = mockHosts.filter((h) => h.id !== id);
      return;
    }
    return invoke<void>('delete_host', { id });
  },

  // SSH Keys CRUD / Generate / Import
  async listKeys(): Promise<SshKeyItem[]> {
    if (!isTauri()) return [...mockKeys];
    return invoke<SshKeyItem[]>('list_keys');
  },

  async generateKey(
    name: string,
    keyType: SshKeyType,
    passphrase?: string
  ): Promise<SshKeyItem> {
    if (!isTauri()) {
      const item: SshKeyItem = {
        id: `key-${Date.now()}`,
        name,
        type: keyType,
        publicKey: `ssh-${keyType} AAAAC3NzaC1lZDI1NTE5AAAAIMockGeneratedKey ${name}`,
        privateKeyPath: `C:\\Users\\user\\.ssh\\${name}`,
        fingerprint: `SHA256:mock${Math.random().toString(36).slice(2, 14)}`,
        createdAt: new Date().toISOString(),
      };
      mockKeys = [item, ...mockKeys];
      return item;
    }
    return invoke<SshKeyItem>('generate_key', { name, keyType, passphrase });
  },

  async importKey(name: string, privateKeyPath: string): Promise<SshKeyItem> {
    if (!isTauri()) {
      const item: SshKeyItem = {
        id: `key-${Date.now()}`,
        name,
        type: 'ed25519',
        publicKey: `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMockImportedKey ${name}`,
        privateKeyPath,
        fingerprint: `SHA256:imp${Math.random().toString(36).slice(2, 14)}`,
        createdAt: new Date().toISOString(),
      };
      mockKeys = [item, ...mockKeys];
      return item;
    }
    return invoke<SshKeyItem>('import_key', { name, privateKeyPath });
  },

  async deleteKey(id: string): Promise<void> {
    if (!isTauri()) {
      mockKeys = mockKeys.filter((k) => k.id !== id);
      return;
    }
    return invoke<void>('delete_key', { id });
  },

  // Snippets CRUD
  async listSnippets(): Promise<SnippetItem[]> {
    if (!isTauri()) return [...mockSnippets];
    return invoke<SnippetItem[]>('list_snippets');
  },

  async saveSnippet(snippet: SnippetItem): Promise<SnippetItem> {
    if (!isTauri()) {
      const idx = mockSnippets.findIndex((s) => s.id === snippet.id);
      if (idx >= 0) mockSnippets[idx] = snippet;
      else mockSnippets = [snippet, ...mockSnippets];
      return snippet;
    }
    return invoke<SnippetItem>('save_snippet', { snippet });
  },

  async deleteSnippet(id: string): Promise<void> {
    if (!isTauri()) {
      mockSnippets = mockSnippets.filter((s) => s.id !== id);
      return;
    }
    return invoke<void>('delete_snippet', { id });
  },

  // Tunnels CRUD / Start / Stop
  async listTunnels(): Promise<TunnelConfig[]> {
    if (!isTauri()) return [...mockTunnels];
    return invoke<TunnelConfig[]>('list_tunnels');
  },

  async saveTunnel(tunnel: TunnelConfig): Promise<TunnelConfig> {
    if (!isTauri()) {
      const idx = mockTunnels.findIndex((t) => t.id === tunnel.id);
      if (idx >= 0) mockTunnels[idx] = tunnel;
      else mockTunnels = [tunnel, ...mockTunnels];
      return tunnel;
    }
    return invoke<TunnelConfig>('save_tunnel', { tunnel });
  },

  async deleteTunnel(id: string): Promise<void> {
    if (!isTauri()) {
      mockTunnels = mockTunnels.filter((t) => t.id !== id);
      return;
    }
    return invoke<void>('delete_tunnel', { id });
  },

  async startTunnel(id: string): Promise<TunnelConfig> {
    if (!isTauri()) {
      mockTunnels = mockTunnels.map((t) =>
        t.id === id ? { ...t, active: true } : t
      );
      return mockTunnels.find((t) => t.id === id)!;
    }
    return invoke<TunnelConfig>('start_tunnel', { id });
  },

  async stopTunnel(id: string): Promise<TunnelConfig> {
    if (!isTauri()) {
      mockTunnels = mockTunnels.map((t) =>
        t.id === id ? { ...t, active: false } : t
      );
      return mockTunnels.find((t) => t.id === id)!;
    }
    return invoke<TunnelConfig>('stop_tunnel', { id });
  },

  // SSH Session Lifecycle
  async sshConnect(
    sessionId: string,
    hostId: string,
    cols = 120,
    rows = 32
  ): Promise<string> {
    if (!isTauri()) {
      const host = mockHosts.find((h) => h.id === hostId);
      setTimeout(() => {
        emitMockEvent<SshStatusEvent>('ssh-status', {
          sessionId,
          status: 'connected',
        });
        emitMockEvent<SshOutputEvent>('ssh-output', {
          sessionId,
          data: `\r\n\x1b[36mConnected to ${host?.name ?? hostId} (browser preview mock)\x1b[0m\r\n${host?.username ?? 'deploy'}@${host?.host ?? 'localhost'}:~$ `,
        });
      }, 250);
      return '/home/deploy';
    }
    return invoke<string>('ssh_connect', { sessionId, hostId, cols, rows });
  },

  async sshWrite(sessionId: string, data: string): Promise<void> {
    if (!isTauri()) {
      if (data === '\r' || data === '\n') {
        emitMockEvent<SshOutputEvent>('ssh-output', {
          sessionId,
          data: '\r\ndeploy@preview:~$ ',
        });
      } else {
        emitMockEvent<SshOutputEvent>('ssh-output', { sessionId, data });
      }
      return;
    }
    return invoke<void>('ssh_write', { sessionId, data });
  },

  async sshResize(sessionId: string, cols: number, rows: number): Promise<void> {
    if (!isTauri()) return;
    return invoke<void>('ssh_resize', { sessionId, cols, rows });
  },

  async sshDisconnect(sessionId: string): Promise<void> {
    if (!isTauri()) {
      emitMockEvent<SshStatusEvent>('ssh-status', {
        sessionId,
        status: 'disconnected',
      });
      return;
    }
    return invoke<void>('ssh_disconnect', { sessionId });
  },

  async sshExecStats(sessionId: string): Promise<ServerStats> {
    if (!isTauri()) {
      return {
        cpuPercent: Math.round((12 + Math.random() * 25) * 10) / 10,
        memUsedMb: 2840,
        memTotalMb: 8192,
        diskPercent: 44,
        uptime: '14d 06h 32m',
        loadAvg: '0.42, 0.38, 0.31',
      };
    }
    return invoke<ServerStats>('ssh_exec_stats', { sessionId });
  },

  // SFTP / SCP Operations
  async sftpList(sessionId: string, path: string): Promise<RemoteEntry[]> {
    if (!isTauri()) {
      return mockRemoteFiles[path] ?? mockRemoteFiles['/home/deploy'] ?? [];
    }
    return invoke<RemoteEntry[]>('sftp_list', { sessionId, path });
  },

  async sftpUpload(
    sessionId: string,
    localPath: string,
    remotePath: string
  ): Promise<void> {
    if (!isTauri()) {
      const fileName = localPath.split(/[\\/]/).pop() ?? 'uploaded.bin';
      emitMockEvent<SftpProgressEvent>('sftp-progress', {
        sessionId,
        operation: 'upload',
        fileName,
        bytesTransferred: 1024,
        totalBytes: 1024,
      });
      return;
    }
    return invoke<void>('sftp_upload', { sessionId, localPath, remotePath });
  },

  async sftpDownload(
    sessionId: string,
    remotePath: string,
    localPath: string
  ): Promise<void> {
    if (!isTauri()) {
      const fileName = remotePath.split('/').pop() ?? 'downloaded.bin';
      emitMockEvent<SftpProgressEvent>('sftp-progress', {
        sessionId,
        operation: 'download',
        fileName,
        bytesTransferred: 1024,
        totalBytes: 1024,
      });
      return;
    }
    return invoke<void>('sftp_download', { sessionId, remotePath, localPath });
  },

  async sftpReadFile(sessionId: string, remotePath: string): Promise<string> {
    if (!isTauri()) {
      return mockFileContents[remotePath] ?? `# Preview of ${remotePath}\n`;
    }
    return invoke<string>('sftp_read_file', { sessionId, remotePath });
  },

  async sftpWriteFile(
    sessionId: string,
    remotePath: string,
    content: string
  ): Promise<void> {
    if (!isTauri()) {
      mockFileContents[remotePath] = content;
      return;
    }
    return invoke<void>('sftp_write_file', { sessionId, remotePath, content });
  },

  async sftpMkdir(sessionId: string, remotePath: string): Promise<void> {
    if (!isTauri()) return;
    return invoke<void>('sftp_mkdir', { sessionId, remotePath });
  },

  async sftpDelete(
    sessionId: string,
    remotePath: string,
    isDir: boolean
  ): Promise<void> {
    if (!isTauri()) return;
    return invoke<void>('sftp_delete', { sessionId, remotePath, isDir });
  },

  async sftpRename(
    sessionId: string,
    oldPath: string,
    newPath: string
  ): Promise<void> {
    if (!isTauri()) return;
    return invoke<void>('sftp_rename', { sessionId, oldPath, newPath });
  },

  // Settings
  async loadSettings(): Promise<AppSettings> {
    if (!isTauri()) return { ...mockSettings };
    return invoke<AppSettings>('load_settings');
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    if (!isTauri()) {
      mockSettings = { ...settings };
      return;
    }
    return invoke<void>('save_settings', { settings });
  },

  // Events
  onSshOutput(handler: (event: SshOutputEvent) => void): Promise<UnlistenFn> {
    if (!isTauri()) {
      return Promise.resolve(subscribeMockEvent('ssh-output', handler));
    }
    return listen<SshOutputEvent>('ssh-output', (e) => handler(e.payload));
  },

  onSshStatus(handler: (event: SshStatusEvent) => void): Promise<UnlistenFn> {
    if (!isTauri()) {
      return Promise.resolve(subscribeMockEvent('ssh-status', handler));
    }
    return listen<SshStatusEvent>('ssh-status', (e) => handler(e.payload));
  },

  onSftpProgress(
    handler: (event: SftpProgressEvent) => void
  ): Promise<UnlistenFn> {
    if (!isTauri()) {
      return Promise.resolve(subscribeMockEvent('sftp-progress', handler));
    }
    return listen<SftpProgressEvent>('sftp-progress', (e) =>
      handler(e.payload)
    );
  },
};
