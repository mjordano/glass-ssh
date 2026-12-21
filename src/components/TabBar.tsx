import React from 'react';
import { Home, Plus, Terminal, X } from 'lucide-react';
import type { SessionStatus, SessionTab } from '../types';

export interface TabBarProps {
  tabs: SessionTab[];
  activeTabId: string | 'home';
  onSelectTab: (tabId: string | 'home') => void;
  onCloseTab: (tabId: string) => void;
  onAddTab?: () => void;
  onNewTab?: () => void;
}

const STATUS_LABELS: Record<SessionStatus, string> = {
  connecting: 'Connecting',
  connected: 'Connected',
  disconnected: 'Disconnected',
  error: 'Connection error',
};

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onAddTab,
  onNewTab,
}) => {
  const handleAddTab = onAddTab ?? onNewTab ?? (() => onSelectTab('home'));
  return (
    <nav className="glass-tabbar" aria-label="Session tabs">
      <button
        type="button"
        className={`glass-tab ${activeTabId === 'home' ? 'glass-tab--active' : ''}`}
        onClick={() => onSelectTab('home')}
        title="Home — Hosts, Keys, Snippets & Tunnels"
      >
        <Home size={13} />
        <span className="glass-tab-title">Home</span>
      </button>

      {tabs.map((tab) => {
        const isActive = activeTabId === tab.id;
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            tabIndex={0}
            className={`glass-tab ${isActive ? 'glass-tab--active' : ''}`}
            onClick={() => onSelectTab(tab.id)}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                onCloseTab(tab.id);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTab(tab.id);
              }
            }}
            title={`${tab.title} — ${STATUS_LABELS[tab.status]}`}
          >
            <span
              className={`status-dot status-dot--${tab.status}`}
              aria-label={STATUS_LABELS[tab.status]}
            />
            <Terminal size={12} style={{ opacity: 0.78, flexShrink: 0 }} />
            <span className="glass-tab-title">{tab.title}</span>
            <button
              type="button"
              className="glass-tab-close"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tab.id);
              }}
              aria-label={`Close ${tab.title}`}
              title="Close session"
            >
              <X size={12} />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        className="glass-tab-add"
        onClick={handleAddTab}
        title="New connection (Go to Home)"
        aria-label="New connection"
      >
        <Plus size={14} />
      </button>
    </nav>
  );
};

export default TabBar;
