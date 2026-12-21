export type AuthType = 'password' | 'key' | 'agent';

export interface HostProfile {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  authType: AuthType;
  keyId?: string;
  password?: string;
  group?: string;
  colorTag?: string;
  lastConnected?: string;
  favorite?: boolean;
}

export type SshKeyType = 'ed25519' | 'rsa';

export interface SshKeyItem {
  id: string;
  name: string;
  type: SshKeyType;
  publicKey: string;
  privateKeyPath: string;
  fingerprint: string;
  createdAt: string;
}

export interface SnippetItem {
  id: string;
  name: string;
  command: string;
  category: string;
  description?: string;
}

export type TunnelType = 'local' | 'remote';

export interface TunnelConfig {
  id: string;
  hostId: string;
  name: string;
  type: TunnelType;
  localPort: number;
  remoteHost: string;
  remotePort: number;
  active?: boolean;
}

export interface RemoteEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  permissions: string;
  modified: string;
  owner?: string;
}

export interface ServerStats {
  cpuPercent: number;
  memUsedMb: number;
  memTotalMb: number;
  diskPercent: number;
  uptime: string;
  loadAvg: string;
}

export type GlassPreset = 'frosted-clear' | 'obsidian' | 'aurora' | 'custom';

export type TerminalThemeId = 'macos-dark' | 'nord' | 'dracula' | 'solarized-dark';

export type CursorStyle = 'block' | 'underline' | 'bar';

export interface AppSettings {
  glassPreset: GlassPreset;
  blurIntensity: number;
  glassOpacity: number;
  accentColor: string;
  terminalTheme: TerminalThemeId;
  fontFamily: string;
  fontSize: number;
  cursorStyle: CursorStyle;
  showFolderTree: boolean;
  swapSplitSides: boolean;
}

export type SessionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface SessionTab {
  id: string;
  hostId: string;
  title: string;
  status: SessionStatus;
  currentPath: string;
  stats?: ServerStats;
}

export interface SshOutputEvent {
  sessionId: string;
  data: string;
}

export interface SshStatusEvent {
  sessionId: string;
  status: SessionStatus;
  message?: string;
}

export interface SftpProgressEvent {
  sessionId: string;
  operation: 'upload' | 'download';
  fileName: string;
  bytesTransferred: number;
  totalBytes: number;
}
