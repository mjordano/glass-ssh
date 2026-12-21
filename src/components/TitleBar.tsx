import React, { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Copy, Home, Minus, Settings, Square, X } from 'lucide-react';
import { isTauri } from '../services/tauriApi';

export interface TitleBarProps {
  onGoHome: () => void;
  onOpenSettings: () => void;
  isHomeActive?: boolean;
  activeTitle?: string;
  activeSessionTitle?: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  onGoHome,
  onOpenSettings,
  isHomeActive = false,
  activeTitle,
  activeSessionTitle,
}) => {
  const sessionTitle = activeTitle ?? activeSessionTitle;
  const [isMaximized, setIsMaximized] = useState(false);
  const inTauri = isTauri();

  useEffect(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | undefined;
    let mounted = true;

    const syncMaximized = async () => {
      try {
        const win = getCurrentWindow();
        const max = await win.isMaximized();
        if (mounted) setIsMaximized(max);
        unlisten = await win.onResized(async () => {
          try {
            const current = await win.isMaximized();
            if (mounted) setIsMaximized(current);
          } catch {
            // ignore outside tauri
          }
        });
      } catch {
        // ignore outside tauri
      }
    };

    void syncMaximized();
    return () => {
      mounted = false;
      if (unlisten) unlisten();
    };
  }, [inTauri]);

  const handleMinimize = async () => {
    if (!inTauri) return;
    try {
      await getCurrentWindow().minimize();
    } catch {
      // ignore
    }
  };

  const handleToggleMaximize = async () => {
    if (!inTauri) return;
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      setIsMaximized(await win.isMaximized());
    } catch {
      // ignore
    }
  };

  const handleClose = async () => {
    if (!inTauri) return;
    try {
      await getCurrentWindow().close();
    } catch {
      // ignore
    }
  };

  return (
    <header className="glass-titlebar" data-tauri-drag-region>
      <div className="glass-titlebar-brand" data-tauri-drag-region>
        <span className="glass-titlebar-logo" aria-hidden="true">
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="4" width="18" height="16" rx="4" />
            <path d="M7 9l3 3-3 3" />
            <path d="M13 15h4" />
          </svg>
        </span>
        <span className="glass-titlebar-name" data-tauri-drag-region>
          GlassSSH
        </span>
        <span className="glass-titlebar-badge" data-tauri-drag-region>
          Midnight
        </span>
        {sessionTitle && (
          <span
            className="glass-titlebar-session-pill"
            data-tauri-drag-region
            title={sessionTitle}
          >
            {sessionTitle}
          </span>
        )}
      </div>

      <div
        className="glass-titlebar-actions glass-titlebar-no-drag"
        data-tauri-drag-region="false"
      >
        <button
          type="button"
          className={`glass-titlebar-action-btn ${
            isHomeActive ? 'glass-titlebar-action-btn--active' : ''
          }`}
          onClick={onGoHome}
          title="Home & Hosts"
        >
          <Home size={13} />
          <span className="glass-titlebar-action-label">Home</span>
        </button>

        <button
          type="button"
          className="glass-titlebar-action-btn"
          onClick={onOpenSettings}
          title="Appearance & Terminal Settings"
        >
          <Settings size={13} />
          <span className="glass-titlebar-action-label">Settings</span>
        </button>

        <div className="glass-win-controls">
          <button
            type="button"
            className="glass-win-btn"
            onClick={handleMinimize}
            title={inTauri ? 'Minimize' : 'Minimize (Desktop only)'}
            aria-label="Minimize window"
          >
            <Minus size={14} />
          </button>

          <button
            type="button"
            className="glass-win-btn"
            onClick={handleToggleMaximize}
            title={
              inTauri
                ? isMaximized
                  ? 'Restore'
                  : 'Maximize'
                : 'Maximize (Desktop only)'
            }
            aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>

          <button
            type="button"
            className="glass-win-btn glass-win-btn--close"
            onClick={handleClose}
            title={inTauri ? 'Close' : 'Close (Desktop only)'}
            aria-label="Close window"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  );
};

export default TitleBar;
