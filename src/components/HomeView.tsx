import React, { useMemo, useState } from 'react';
import {
  Key,
  Network,
  Pencil,
  Play,
  Plus,
  Search,
  Server,
  Settings,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import type { AuthType, HostProfile } from '../types';

export interface HomeViewProps {
  hosts: HostProfile[];
  onConnect: (host: HostProfile) => void;
  onQuickConnect: (target: string) => void;
  onAddHost: () => void;
  onEditHost: (host: HostProfile) => void;
  onDeleteHost: (host: HostProfile) => void;
  onToggleFavorite: (host: HostProfile) => void;
  onOpenKeys: () => void;
  onOpenTunnels: (hostId?: string) => void;
  onOpenSettings: () => void;
}

const AUTH_LABELS: Record<AuthType, string> = {
  key: 'Key',
  password: 'Password',
  agent: 'Agent',
};

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Never connected';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Never connected';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString();
}

export const HomeView: React.FC<HomeViewProps> = ({
  hosts,
  onConnect,
  onQuickConnect,
  onAddHost,
  onEditHost,
  onDeleteHost,
  onToggleFavorite,
  onOpenKeys,
  onOpenTunnels,
  onOpenSettings,
}) => {
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('All');
  const [quickTarget, setQuickTarget] = useState('');

  const groups = useMemo(() => {
    const set = new Set<string>();
    hosts.forEach((h) => {
      if (h.group && h.group.trim()) {
        set.add(h.group.trim());
      }
    });
    return ['All', 'Favorites', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [hosts]);

  const filteredHosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hosts
      .filter((h) => {
        if (selectedGroup === 'Favorites' && !h.favorite) return false;
        if (
          selectedGroup !== 'All' &&
          selectedGroup !== 'Favorites' &&
          (h.group?.trim() || '') !== selectedGroup
        ) {
          return false;
        }
        if (!q) return true;
        return (
          h.name.toLowerCase().includes(q) ||
          h.host.toLowerCase().includes(q) ||
          h.username.toLowerCase().includes(q) ||
          (h.group?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) {
          return a.favorite ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
  }, [hosts, search, selectedGroup]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTarget.trim();
    if (!trimmed) return;
    onQuickConnect(trimmed);
    setQuickTarget('');
  };

  return (
    <div
      className="home-view"
      style={{
        height: '100%',
        overflowY: 'auto',
        padding: '24px 28px 36px',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
      }}
    >
      {/* Top Hero & Action Bar */}
      <div
        className="glass-panel home-hero-panel"
        style={{
          padding: '20px 24px',
          borderRadius: '20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Server size={20} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <h1
              style={{
                margin: 0,
                fontSize: '20px',
                fontWeight: 650,
                letterSpacing: '-0.02em',
                color: '#f8fafc',
              }}
            >
              Remote Hosts
            </h1>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                padding: '2px 9px',
                borderRadius: '999px',
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: 'rgba(248,250,252,0.8)',
              }}
            >
              {hosts.length}
            </span>
          </div>
          <p
            className="home-hero-subtitle"
            style={{
              margin: 0,
              fontSize: '13px',
              color: 'rgba(226,232,240,0.7)',
            }}
          >
            Launch SSH sessions, manage SCP transfers, and forward ports with Liquid Glass clarity.
          </p>
        </div>

        <div className="home-hero-actions" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="glass-btn glass-btn-primary home-hero-add-btn"
            onClick={onAddHost}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 15px',
              borderRadius: '999px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
              background: 'var(--accent-color, #38bdf8)',
              color: '#082f49',
              border: '1px solid rgba(255,255,255,0.35)',
              boxShadow: '0 6px 20px rgba(56, 189, 248, 0.25)',
            }}
          >
            <Plus size={15} />
            Add Host
          </button>

          <button
            type="button"
            className="glass-btn"
            onClick={onOpenKeys}
            style={secondaryBtnStyle}
          >
            <Key size={14} />
            SSH Keys
          </button>

          <button
            type="button"
            className="glass-btn"
            onClick={() => onOpenTunnels()}
            style={secondaryBtnStyle}
          >
            <Network size={14} />
            Port Tunnels
          </button>

          <button
            type="button"
            className="glass-btn"
            onClick={onOpenSettings}
            style={secondaryBtnStyle}
          >
            <Settings size={14} />
            Customize
          </button>
        </div>
      </div>

      {/* Quick Connect & Search Controls */}
      <div
        className="home-controls-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 1fr) minmax(260px, 1.1fr)',
          gap: '14px',
        }}
      >
        <div
          className="glass-panel home-search-pill"
          style={{
            padding: '8px 14px',
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Search size={16} style={{ color: 'rgba(226,232,240,0.6)', flexShrink: 0 }} />
          <input
            type="text"
            className="glass-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hosts, IP, username, or group..."
            aria-label="Search hosts"
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f8fafc',
              fontSize: '13px',
            }}
          />
        </div>

        <form
          onSubmit={handleQuickSubmit}
          className="glass-panel home-quick-connect"
          style={{
            padding: '6px 8px 6px 14px',
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Zap size={15} style={{ color: 'var(--accent-color, #38bdf8)', flexShrink: 0 }} />
          <input
            type="text"
            className="glass-input"
            value={quickTarget}
            onChange={(e) => setQuickTarget(e.target.value)}
            placeholder="Quick Connect: user@host:port"
            aria-label="Quick Connect"
            style={{
              flex: 1,
              minWidth: 0,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f8fafc',
              fontSize: '13px',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            }}
          />
          <button
            type="submit"
            className="glass-btn"
            disabled={!quickTarget.trim()}
            style={{
              padding: '7px 14px',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: quickTarget.trim() ? 'pointer' : 'not-allowed',
              opacity: quickTarget.trim() ? 1 : 0.45,
              background: 'rgba(255,255,255,0.14)',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
          >
            Quick Connect
          </button>
        </form>
      </div>

      {/* Group Filter Pills */}
      <div className="home-group-chips" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        {groups.map((group) => {
          const active = selectedGroup === group;
          return (
            <button
              key={group}
              type="button"
              className={`home-group-chip ${active ? 'home-group-chip--active' : ''}`}
              onClick={() => setSelectedGroup(group)}
              style={{
                padding: '6px 14px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: active ? 650 : 500,
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
                background: active
                  ? 'var(--accent-color, #38bdf8)'
                  : 'rgba(255,255,255,0.08)',
                color: active ? '#082f49' : 'rgba(241,245,249,0.85)',
                border: active
                  ? '1px solid rgba(255,255,255,0.4)'
                  : '1px solid rgba(255,255,255,0.14)',
              }}
            >
              {group}
            </button>
          );
        })}
      </div>

      {/* Hosts Grid */}
      {filteredHosts.length === 0 ? (
        <div
          className="glass-panel"
          style={{
            padding: '48px 24px',
            borderRadius: '20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <Server size={32} style={{ color: 'rgba(226,232,240,0.4)' }} />
          <div style={{ fontSize: '15px', fontWeight: 600, color: '#f8fafc' }}>
            {hosts.length === 0 ? 'No saved hosts yet' : 'No hosts match your filter'}
          </div>
          <div style={{ fontSize: '13px', color: 'rgba(226,232,240,0.65)' }}>
            {hosts.length === 0
              ? 'Add your first SSH server or use Quick Connect above.'
              : 'Try clearing your search query or switching group filters.'}
          </div>
          {hosts.length === 0 && (
            <button
              type="button"
              className="glass-btn"
              onClick={onAddHost}
              style={{
                ...secondaryBtnStyle,
                marginTop: '4px',
                background: 'var(--accent-color, #38bdf8)',
                color: '#082f49',
              }}
            >
              <Plus size={14} />
              Add First Host
            </button>
          )}
        </div>
      ) : (
        <div
          className="home-hosts-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
            gap: '16px',
          }}
        >
          {filteredHosts.map((host) => {
            const tagColor = host.colorTag || 'var(--accent-color, #38bdf8)';
            return (
              <div
                key={host.id}
                className="glass-panel home-host-card"
                style={{
                  borderRadius: '18px',
                  padding: '18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s',
                }}
              >
                {/* Top Color Accent Strip */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '3px',
                    background: tagColor,
                    opacity: 0.9,
                  }}
                />

                {/* Header Row */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span
                      style={{
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        background: tagColor,
                        boxShadow: `0 0 10px ${tagColor}`,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '15px',
                          fontWeight: 650,
                          color: '#f8fafc',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={host.name}
                      >
                        {host.name}
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'rgba(226,232,240,0.72)',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {host.username}@{host.host}:{host.port}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(host)}
                    title={host.favorite ? 'Remove from favorites' : 'Mark as favorite'}
                    aria-label={host.favorite ? 'Remove from favorites' : 'Mark as favorite'}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: '4px',
                      cursor: 'pointer',
                      color: host.favorite ? '#fbbf24' : 'rgba(226,232,240,0.4)',
                      flexShrink: 0,
                    }}
                  >
                    <Star
                      size={16}
                      fill={host.favorite ? '#fbbf24' : 'none'}
                    />
                  </button>
                </div>

                {/* Metadata Badges */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    fontSize: '11px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: '999px',
                        background: 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        color: '#e2e8f0',
                        fontWeight: 600,
                      }}
                    >
                      {AUTH_LABELS[host.authType]}
                    </span>
                    {host.group && (
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid rgba(255,255,255,0.1)',
                          color: 'rgba(226,232,240,0.78)',
                        }}
                      >
                        {host.group}
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'rgba(226,232,240,0.58)' }}>
                    {formatRelativeTime(host.lastConnected)}
                  </span>
                </div>

                {/* Card Actions */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    paddingTop: '6px',
                    borderTop: '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  <button
                    type="button"
                    className="glass-btn"
                    onClick={() => onConnect(host)}
                    style={{
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '12px',
                      fontWeight: 650,
                      cursor: 'pointer',
                      background: 'var(--accent-color, #38bdf8)',
                      color: '#082f49',
                      border: '1px solid rgba(255,255,255,0.3)',
                    }}
                  >
                    <Play size={13} fill="currentColor" />
                    Connect
                  </button>

                  <button
                    type="button"
                    className="glass-btn"
                    onClick={() => onEditHost(host)}
                    title="Edit host"
                    style={iconActionBtnStyle}
                  >
                    <Pencil size={13} />
                    Edit
                  </button>

                  <button
                    type="button"
                    className="glass-btn"
                    onClick={() => onOpenTunnels(host.id)}
                    title="Port tunnels"
                    style={iconActionBtnStyle}
                  >
                    <Network size={13} />
                    Tunnels
                  </button>

                  <button
                    type="button"
                    className="glass-btn"
                    onClick={() => onDeleteHost(host)}
                    title="Delete host"
                    aria-label={`Delete ${host.name}`}
                    style={{
                      ...iconActionBtnStyle,
                      color: '#fda4af',
                      borderColor: 'rgba(244,63,94,0.28)',
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mobile Floating Circular + Action Button (hidden on desktop > 900px) */}
      <button
        type="button"
        className="home-fab-add"
        onClick={onAddHost}
        aria-label="Add new SSH host"
        title="Add Host"
      >
        <Plus size={24} strokeWidth={2.4} />
      </button>
    </div>
  );
};

const secondaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '7px',
  padding: '9px 14px',
  borderRadius: '999px',
  fontSize: '13px',
  fontWeight: 550,
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.09)',
  color: '#f1f5f9',
  border: '1px solid rgba(255,255,255,0.16)',
};

const iconActionBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px',
  padding: '7px 10px',
  borderRadius: '10px',
  fontSize: '12px',
  fontWeight: 550,
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.08)',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.14)',
};

export default HomeView;
