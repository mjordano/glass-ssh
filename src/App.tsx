import { useCallback, useEffect, useState } from 'react';
import { HomeView } from './components/HomeView';
import { HostModal } from './components/HostModal';
import { KeyManagerModal } from './components/KeyManagerModal';
import { RemoteFileEditorModal } from './components/RemoteFileEditorModal';
import { SettingsModal } from './components/SettingsModal';
import { TabBar } from './components/TabBar';
import { TitleBar } from './components/TitleBar';
import { TunnelManagerModal } from './components/TunnelManagerModal';
import { WorkspaceSplit } from './components/WorkspaceSplit';
import { tauriApi } from './services/tauriApi';
import { DEFAULT_APP_SETTINGS, GLASS_PRESETS } from './styles/themes';
import type {
  AppSettings,
  HostProfile,
  RemoteEntry,
  SessionTab,
  SnippetItem,
  SshKeyItem,
  SshKeyType,
  TunnelConfig,
} from './types';

function hexToRgbTuple(hex: string): string {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num) || full.length !== 6) return '56, 189, 248';
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `${r}, ${g}, ${b}`;
}

function parseQuickConnectTarget(raw: string): {
  username: string;
  host: string;
  port: number;
} {
  let rest = raw.trim();
  let username = 'root';
  const atIdx = rest.indexOf('@');
  if (atIdx > 0) {
    username = rest.slice(0, atIdx).trim() || 'root';
    rest = rest.slice(atIdx + 1).trim();
  }

  let host = rest;
  let port = 22;
  const colonIdx = rest.lastIndexOf(':');
  if (colonIdx > 0 && !rest.endsWith(']')) {
    const maybePort = Number.parseInt(rest.slice(colonIdx + 1), 10);
    if (!Number.isNaN(maybePort) && maybePort >= 1 && maybePort <= 65535) {
      host = rest.slice(0, colonIdx).trim();
      port = maybePort;
    }
  }

  return { username, host, port };
}

export function App() {
  const [hosts, setHosts] = useState<HostProfile[]>([]);
  const [keys, setKeys] = useState<SshKeyItem[]>([]);
  const [snippets, setSnippets] = useState<SnippetItem[]>([]);
  const [tunnels, setTunnels] = useState<TunnelConfig[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  const [tabs, setTabs] = useState<SessionTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | 'home'>('home');

  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [editingHost, setEditingHost] = useState<HostProfile | null>(null);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [tunnelModalOpen, setTunnelModalOpen] = useState(false);
  const [tunnelHostId, setTunnelHostId] = useState<string | undefined>(undefined);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [editorTarget, setEditorTarget] = useState<{
    sessionId: string;
    entry: RemoteEntry;
  } | null>(null);

  // Initial data load
  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      try {
        const [loadedHosts, loadedKeys, loadedSnippets, loadedTunnels, loadedSettings] =
          await Promise.all([
            tauriApi.listHosts(),
            tauriApi.listKeys(),
            tauriApi.listSnippets(),
            tauriApi.listTunnels(),
            tauriApi.loadSettings(),
          ]);
        if (!mounted) return;
        setHosts(loadedHosts);
        setKeys(loadedKeys);
        setSnippets(loadedSnippets);
        setTunnels(loadedTunnels);
        setSettings(loadedSettings);
      } catch (err) {
        console.error('Failed to bootstrap GlassSSH state:', err);
      }
    };
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  // Apply Liquid Glass CSS variables & preset attribute on settings change
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--glass-blur', `${settings.blurIntensity}px`);
    root.style.setProperty('--glass-opacity', String(settings.glassOpacity));
    root.style.setProperty('--accent-color', settings.accentColor);
    root.style.setProperty('--accent-rgb', hexToRgbTuple(settings.accentColor));
    root.setAttribute('data-glass-preset', settings.glassPreset);

    const preset = GLASS_PRESETS[settings.glassPreset];
    if (preset?.bgGradient) {
      root.style.setProperty('--glass-bg-gradient', preset.bgGradient);
    }
  }, [settings]);

  // Live SSH session status listener
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    tauriApi
      .onSshStatus((evt) => {
        if (!active) return;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === evt.sessionId ? { ...t, status: evt.status } : t
          )
        );
      })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch((err) => console.error('onSshStatus subscription failed:', err));

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, []);

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    void tauriApi.saveSettings(next);
  }, []);

  const connectHost = useCallback(async (host: HostProfile) => {
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTab: SessionTab = {
      id: sessionId,
      hostId: host.id,
      title: host.name || `${host.username}@${host.host}`,
      status: 'connecting',
      currentPath: `/home/${host.username}`,
    };

    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(sessionId);

    const updatedHost: HostProfile = {
      ...host,
      lastConnected: new Date().toISOString(),
    };
    setHosts((prev) => {
      const exists = prev.some((h) => h.id === updatedHost.id);
      return exists
        ? prev.map((h) => (h.id === updatedHost.id ? updatedHost : h))
        : [updatedHost, ...prev];
    });
    void tauriApi.saveHost(updatedHost);

    try {
      const initialPath = await tauriApi.sshConnect(sessionId, host.id);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === sessionId
            ? {
                ...t,
                status: 'connected',
                currentPath: initialPath || t.currentPath,
              }
            : t
        )
      );
    } catch (err) {
      console.error('sshConnect failed:', err);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === sessionId ? { ...t, status: 'error' } : t
        )
      );
    }
  }, []);

  const handleQuickConnect = useCallback(
    async (rawTarget: string) => {
      const { username, host, port } = parseQuickConnectTarget(rawTarget);
      if (!host) return;
      try {
        const quickHost: HostProfile = {
          id: `host-quick-${Date.now()}`,
          name: `${username}@${host}`,
          host,
          port,
          username,
          authType: keys.length > 0 ? 'key' : 'agent',
          keyId: keys[0]?.id,
          group: 'Quick Connect',
          colorTag: settings.accentColor,
        };
        const saved = await tauriApi.saveHost(quickHost);
        setHosts((prev) => [saved, ...prev.filter((h) => h.id !== saved.id)]);
        await connectHost(saved);
      } catch (err) {
        console.error('Quick connect failed:', err);
      }
    },
    [connectHost, keys, settings.accentColor]
  );

  const handleCloseTab = useCallback(
    async (tabId: string) => {
      try {
        await tauriApi.sshDisconnect(tabId);
      } catch {
        // ignore disconnect errors for already-closed sessions
      }
      setTabs((prev) => {
        const remaining = prev.filter((t) => t.id !== tabId);
        setActiveTabId((curr) => {
          if (curr !== tabId) return curr;
          return remaining.length > 0 ? remaining[remaining.length - 1].id : 'home';
        });
        return remaining;
      });
    },
    []
  );

  const handleSaveHost = useCallback(async (host: HostProfile) => {
    const saved = await tauriApi.saveHost(host);
    setHosts((prev) => {
      const idx = prev.findIndex((h) => h.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  }, []);

  const handleDeleteHost = useCallback(async (host: HostProfile) => {
    await tauriApi.deleteHost(host.id);
    setHosts((prev) => prev.filter((h) => h.id !== host.id));
  }, []);

  const handleToggleFavorite = useCallback(async (host: HostProfile) => {
    const updated = { ...host, favorite: !host.favorite };
    await tauriApi.saveHost(updated);
    setHosts((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
  }, []);

  const handleGenerateKey = useCallback(
    async (name: string, keyType: SshKeyType, passphrase?: string) => {
      const created = await tauriApi.generateKey(name, keyType, passphrase);
      setKeys((prev) => [created, ...prev]);
    },
    []
  );

  const handleImportKey = useCallback(
    async (name: string, privateKeyPath: string) => {
      const imported = await tauriApi.importKey(name, privateKeyPath);
      setKeys((prev) => [imported, ...prev]);
    },
    []
  );

  const handleDeleteKey = useCallback(async (id: string) => {
    await tauriApi.deleteKey(id);
    setKeys((prev) => prev.filter((k) => k.id !== id));
  }, []);

  const handleSaveSnippet = useCallback(async (snippet: SnippetItem) => {
    const saved = await tauriApi.saveSnippet(snippet);
    setSnippets((prev) => {
      const idx = prev.findIndex((s) => s.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  }, []);

  const handleDeleteSnippet = useCallback(async (id: string) => {
    await tauriApi.deleteSnippet(id);
    setSnippets((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleSaveTunnel = useCallback(async (tunnel: TunnelConfig) => {
    const saved = await tauriApi.saveTunnel(tunnel);
    setTunnels((prev) => {
      const idx = prev.findIndex((t) => t.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  }, []);

  const handleDeleteTunnel = useCallback(async (id: string) => {
    await tauriApi.deleteTunnel(id);
    setTunnels((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleStartTunnel = useCallback(async (id: string) => {
    const updated = await tauriApi.startTunnel(id);
    setTunnels((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  const handleStopTunnel = useCallback(async (id: string) => {
    const updated = await tauriApi.stopTunnel(id);
    setTunnels((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId);

  return (
    <div className="app-shell">
      <TitleBar
        onGoHome={() => setActiveTabId('home')}
        onOpenSettings={() => setSettingsModalOpen(true)}
        isHomeActive={activeTabId === 'home'}
        activeSessionTitle={activeTab?.title}
      />

      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        onSelectTab={setActiveTabId}
        onCloseTab={handleCloseTab}
        onNewTab={() => setActiveTabId('home')}
      />

      <main className="app-main">
        {activeTabId === 'home' && (
          <HomeView
            hosts={hosts}
            onConnect={connectHost}
            onQuickConnect={handleQuickConnect}
            onAddHost={() => {
              setEditingHost(null);
              setHostModalOpen(true);
            }}
            onEditHost={(host) => {
              setEditingHost(host);
              setHostModalOpen(true);
            }}
            onDeleteHost={handleDeleteHost}
            onToggleFavorite={handleToggleFavorite}
            onOpenKeys={() => setKeyModalOpen(true)}
            onOpenTunnels={(hostId) => {
              setTunnelHostId(hostId);
              setTunnelModalOpen(true);
            }}
            onOpenSettings={() => setSettingsModalOpen(true)}
          />
        )}

        {tabs.map((tab) => {
          const host = hosts.find((h) => h.id === tab.hostId) ?? {
            id: tab.hostId,
            name: tab.title,
            host: tab.title,
            port: 22,
            username: 'root',
            authType: 'agent',
          };
          const isActive = activeTabId === tab.id;
          return (
            <div
              key={tab.id}
              style={{
                display: isActive ? 'flex' : 'none',
                flex: 1,
                minHeight: 0,
                width: '100%',
              }}
            >
              <WorkspaceSplit
                tab={tab}
                host={host}
                isActive={isActive}
                settings={settings}
                snippets={snippets}
                onSaveSnippet={handleSaveSnippet}
                onDeleteSnippet={handleDeleteSnippet}
                onPathChange={(nextPath) =>
                  setTabs((prev) =>
                    prev.map((t) =>
                      t.id === tab.id ? { ...t, currentPath: nextPath } : t
                    )
                  )
                }
                onOpenEditor={(entry) =>
                  setEditorTarget({ sessionId: tab.id, entry })
                }
                onDisconnect={() => void handleCloseTab(tab.id)}
                onOpenTunnels={() => {
                  setTunnelHostId(host.id);
                  setTunnelModalOpen(true);
                }}
                onOpenSettings={() => setSettingsModalOpen(true)}
              />
            </div>
          );
        })}
      </main>

      <HostModal
        isOpen={hostModalOpen}
        host={editingHost}
        keys={keys}
        onSave={handleSaveHost}
        onClose={() => setHostModalOpen(false)}
      />

      <KeyManagerModal
        isOpen={keyModalOpen}
        keys={keys}
        onGenerateKey={handleGenerateKey}
        onImportKey={handleImportKey}
        onDeleteKey={handleDeleteKey}
        onClose={() => setKeyModalOpen(false)}
      />

      <TunnelManagerModal
        isOpen={tunnelModalOpen}
        tunnels={tunnels}
        hosts={hosts}
        initialHostId={tunnelHostId}
        onSaveTunnel={handleSaveTunnel}
        onDeleteTunnel={handleDeleteTunnel}
        onStartTunnel={handleStartTunnel}
        onStopTunnel={handleStopTunnel}
        onClose={() => setTunnelModalOpen(false)}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        settings={settings}
        onUpdate={handleUpdateSettings}
        onClose={() => setSettingsModalOpen(false)}
      />

      <RemoteFileEditorModal
        sessionId={editorTarget?.sessionId ?? ''}
        entry={editorTarget?.entry ?? null}
        onClose={() => setEditorTarget(null)}
      />
    </div>
  );
}

export default App;
