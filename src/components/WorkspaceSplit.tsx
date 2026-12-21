import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, FolderTree, Terminal } from 'lucide-react';
import { FolderTreePane } from './FolderTreePane';
import { ScpPane } from './ScpPane';
import { ServerStatsStrip } from './ServerStatsStrip';
import { SnippetsBar } from './SnippetsBar';
import { SshTerminalPane, type SshTerminalHandle } from './SshTerminalPane';
import type {
  AppSettings,
  HostProfile,
  RemoteEntry,
  SessionTab,
  SnippetItem,
} from '../types';

export interface WorkspaceSplitProps {
  tab: SessionTab;
  host: HostProfile;
  isActive?: boolean;
  settings: AppSettings;
  snippets: SnippetItem[];
  onSaveSnippet: (s: SnippetItem) => void;
  onDeleteSnippet: (id: string) => void;
  onPathChange: (path: string) => void;
  onOpenEditor: (entry: RemoteEntry) => void;
  onDisconnect: () => void;
  onOpenTunnels: () => void;
  onOpenSettings: () => void;
}

export const WorkspaceSplit: React.FC<WorkspaceSplitProps> = ({
  tab,
  host,
  isActive = true,
  settings,
  snippets,
  onSaveSnippet,
  onDeleteSnippet,
  onPathChange,
  onOpenEditor,
  onDisconnect,
  onOpenTunnels,
  onOpenSettings,
}) => {
  // 2/3 (66.67%) for SSH Terminal side, 1/3 (33.33%) for SCP side
  const [sshPercent, setSshPercent] = useState<number>(66.67);
  const [isDragging, setIsDragging] = useState(false);
  const [showTreeLocal, setShowTreeLocal] = useState<boolean>(settings.showFolderTree);
  const [mobileView, setMobileView] = useState<'tree' | 'terminal' | 'sftp'>('terminal');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<SshTerminalHandle | null>(null);

  useEffect(() => {
    setShowTreeLocal(settings.showFolderTree);
  }, [settings.showFolderTree]);

  const handleMouseDownDivider = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;

      const relativeX = e.clientX - rect.left;
      const leftRatio = (relativeX / rect.width) * 100;
      const nextSshPercent = settings.swapSplitSides ? 100 - leftRatio : leftRatio;
      const clamped = Math.min(82, Math.max(35, nextSshPercent));
      setSshPercent(clamped);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      terminalRef.current?.fit();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, settings.swapSplitSides]);

  const handleCdToPath = useCallback((path: string) => {
    const escaped = path.replace(/'/g, `'\\''`);
    terminalRef.current?.writeCommand(`cd '${escaped}'`, true);
    setMobileView('terminal');
  }, []);

  useEffect(() => {
    if (isActive && mobileView === 'terminal') {
      const raf = window.requestAnimationFrame(() => {
        terminalRef.current?.fit();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isActive, mobileView]);

  const handleExecuteSnippet = useCallback((command: string) => {
    terminalRef.current?.writeCommand(command, true);
  }, []);

  const sshPane = (
    <div
      className={`glass-panel split-pane-shell split-pane-shell--ssh ${
        mobileView === 'sftp' ? 'mobile-hidden' : ''
      }`}
      style={{
        width: `${sshPercent}%`,
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderRadius: '14px',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--glass-shadow-sm), inset 0 1px 0 var(--glass-rim-top)',
      }}
    >
      <ServerStatsStrip
        sessionId={tab.id}
        host={host}
        status={tab.status}
        showTree={showTreeLocal}
        onToggleTree={() => setShowTreeLocal((v) => !v)}
        onOpenTunnels={onOpenTunnels}
        onOpenSettings={onOpenSettings}
        onDisconnect={onDisconnect}
      />

      <div
        className="workspace-inner-row"
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'row',
          overflow: 'hidden',
        }}
      >
        <div
          className={`workspace-tree-slot ${
            showTreeLocal ? 'workspace-tree-slot--desktop-open' : ''
          } ${mobileView === 'tree' ? 'mobile-visible' : 'mobile-hidden'}`}
        >
          <FolderTreePane
            sessionId={tab.id}
            currentPath={tab.currentPath}
            onCdToPath={handleCdToPath}
            onSyncScpPath={(path) => {
              onPathChange(path);
              setMobileView('sftp');
            }}
          />
        </div>

        <div
          className={`workspace-terminal-slot ${
            mobileView === 'terminal' ? 'mobile-visible' : 'mobile-hidden'
          }`}
        >
          <SshTerminalPane
            ref={terminalRef}
            sessionId={tab.id}
            status={tab.status}
            settings={settings}
          />
        </div>
      </div>

      <div className={mobileView === 'terminal' ? 'workspace-snippets-slot' : 'workspace-snippets-slot mobile-hidden'}>
        <SnippetsBar
          snippets={snippets}
          onExecuteSnippet={handleExecuteSnippet}
          onSaveSnippet={onSaveSnippet}
          onDeleteSnippet={onDeleteSnippet}
        />
      </div>
    </div>
  );

  const scpPane = (
    <div
      className={`glass-panel split-pane-shell split-pane-shell--scp ${
        mobileView === 'sftp' ? 'mobile-visible' : 'mobile-hidden'
      }`}
      style={{
        width: `${100 - sshPercent}%`,
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderRadius: '14px',
        border: '1px solid var(--glass-border)',
        boxShadow: 'var(--glass-shadow-sm), inset 0 1px 0 var(--glass-rim-top)',
      }}
    >
      <ScpPane
        sessionId={tab.id}
        currentPath={tab.currentPath}
        isActive={isActive}
        onOpenEditor={onOpenEditor}
        onNavigate={onPathChange}
      />
    </div>
  );

  const divider = (
    <div
      role="separator"
      aria-orientation="vertical"
      className="split-divider-handle"
      onMouseDown={handleMouseDownDivider}
      title="Drag to resize split"
      style={{
        width: '8px',
        flexShrink: 0,
        cursor: 'col-resize',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: '3px',
          height: '44px',
          borderRadius: '9999px',
          background: isDragging
            ? 'var(--accent-color, #38bdf8)'
            : 'rgba(255, 255, 255, 0.2)',
          boxShadow: isDragging
            ? '0 0 10px var(--accent-color, #38bdf8)'
            : 'none',
          transition: 'background 0.15s ease',
        }}
      />
    </div>
  );

  return (
    <div className="workspace-root">
      <div
        ref={containerRef}
        className="split-workspace"
        style={{
          display: 'flex',
          flexDirection: 'row',
          width: '100%',
          height: '100%',
          minHeight: 0,
          padding: '8px',
          gap: 0,
          boxSizing: 'border-box',
          overflow: 'hidden',
          cursor: isDragging ? 'col-resize' : 'default',
        }}
      >
        {settings.swapSplitSides ? (
          <>
            {scpPane}
            {divider}
            {sshPane}
          </>
        ) : (
          <>
            {sshPane}
            {divider}
            {scpPane}
          </>
        )}
      </div>

      {/* Mobile bottom pill switcher (hidden on desktop > 900px) */}
      <nav className="mobile-pane-switcher" aria-label="Workspace view switcher">
        <button
          type="button"
          className={`mobile-pane-btn ${mobileView === 'tree' ? 'mobile-pane-btn--active' : ''}`}
          aria-pressed={mobileView === 'tree'}
          onClick={() => setMobileView('tree')}
        >
          <FolderTree size={16} />
          <span>Hosts</span>
        </button>
        <button
          type="button"
          className={`mobile-pane-btn ${mobileView === 'terminal' ? 'mobile-pane-btn--active' : ''}`}
          aria-pressed={mobileView === 'terminal'}
          onClick={() => setMobileView('terminal')}
        >
          <Terminal size={16} />
          <span>Terminal</span>
        </button>
        <button
          type="button"
          className={`mobile-pane-btn ${mobileView === 'sftp' ? 'mobile-pane-btn--active' : ''}`}
          aria-pressed={mobileView === 'sftp'}
          onClick={() => setMobileView('sftp')}
        >
          <FolderOpen size={16} />
          <span>SFTP</span>
        </button>
      </nav>
    </div>
  );
};
