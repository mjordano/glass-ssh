import React, { useEffect, useState } from 'react';
import { ArrowRight, Network, Play, Plus, Square, Trash2, X } from 'lucide-react';
import type { HostProfile, TunnelConfig, TunnelType } from '../types';

export interface TunnelManagerModalProps {
  isOpen: boolean;
  tunnels: TunnelConfig[];
  hosts: HostProfile[];
  initialHostId?: string;
  onSaveTunnel: (tunnel: TunnelConfig) => Promise<void>;
  onDeleteTunnel: (id: string) => Promise<void>;
  onStartTunnel: (id: string) => Promise<void>;
  onStopTunnel: (id: string) => Promise<void>;
  onClose: () => void;
}

export const TunnelManagerModal: React.FC<TunnelManagerModalProps> = ({
  isOpen,
  tunnels,
  hosts,
  initialHostId,
  onSaveTunnel,
  onDeleteTunnel,
  onStartTunnel,
  onStopTunnel,
  onClose,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [hostId, setHostId] = useState('');
  const [type, setType] = useState<TunnelType>('local');
  const [localPort, setLocalPort] = useState('15432');
  const [remoteHost, setRemoteHost] = useState('127.0.0.1');
  const [remotePort, setRemotePort] = useState('5432');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setHostId(initialHostId || hosts[0]?.id || '');
    setError(null);
  }, [isOpen, initialHostId, hosts]);

  if (!isOpen) return null;

  const getHostName = (id: string) =>
    hosts.find((h) => h.id === id)?.name ?? 'Unknown Host';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const lp = Number.parseInt(localPort, 10);
    const rp = Number.parseInt(remotePort, 10);
    if (!hostId) {
      setError('Select a target SSH host.');
      return;
    }
    if (Number.isNaN(lp) || lp < 1 || lp > 65535 || Number.isNaN(rp) || rp < 1 || rp > 65535) {
      setError('Ports must be between 1 and 65535.');
      return;
    }
    if (!remoteHost.trim()) {
      setError('Remote host is required.');
      return;
    }

    const tunnel: TunnelConfig = {
      id: `tun-${Date.now()}`,
      hostId,
      name: name.trim() || `${type === 'local' ? 'L' : 'R'}:${lp} -> ${remoteHost.trim()}:${rp}`,
      type,
      localPort: lp,
      remoteHost: remoteHost.trim(),
      remotePort: rp,
      active: false,
    };

    try {
      setBusyId('create');
      setError(null);
      await onSaveTunnel(tunnel);
      setName('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (tunnel: TunnelConfig) => {
    try {
      setBusyId(tunnel.id);
      setError(null);
      if (tunnel.active) {
        await onStopTunnel(tunnel.id);
      } else {
        await onStartTunnel(tunnel.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={backdropStyle} onClick={onClose}>
      <div
        className="glass-modal"
        style={modalStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Network size={18} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 650, color: '#f8fafc' }}>
              Port Forwarding Tunnels
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="glass-btn"
              onClick={() => setShowForm((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: 650,
                cursor: 'pointer',
                background: 'var(--accent-color, #38bdf8)',
                color: '#082f49',
                border: '1px solid rgba(255,255,255,0.35)',
              }}
            >
              <Plus size={14} />
              + New Tunnel
            </button>
            <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {error && <div style={errorBoxStyle}>{error}</div>}

        {showForm && (
          <form
            onSubmit={handleCreate}
            className="glass-panel"
            style={{
              padding: '16px',
              borderRadius: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={fieldStyle}>
                <label style={labelStyle}>Tunnel Name</label>
                <input
                  type="text"
                  className="glass-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Postgres Local Forward"
                  style={inputStyle}
                />
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>SSH Host *</label>
                <select
                  className="glass-input"
                  value={hostId}
                  onChange={(e) => setHostId(e.target.value)}
                  required
                  style={inputStyle}
                >
                  {hosts.length === 0 && (
                    <option value="" style={{ color: '#0f172a' }}>
                      No hosts available
                    </option>
                  )}
                  {hosts.map((h) => (
                    <option key={h.id} value={h.id} style={{ color: '#0f172a' }}>
                      {h.name} ({h.host})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '140px 100px 1fr 100px', gap: '10px' }}>
              <div style={fieldStyle}>
                <label style={labelStyle}>Direction</label>
                <select
                  className="glass-input"
                  value={type}
                  onChange={(e) => setType(e.target.value as TunnelType)}
                  style={inputStyle}
                >
                  <option value="local" style={{ color: '#0f172a' }}>
                    Local (-L)
                  </option>
                  <option value="remote" style={{ color: '#0f172a' }}>
                    Remote (-R)
                  </option>
                </select>
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>Local Port</label>
                <input
                  type="number"
                  className="glass-input"
                  min={1}
                  max={65535}
                  value={localPort}
                  onChange={(e) => setLocalPort(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>Remote Host</label>
                <input
                  type="text"
                  className="glass-input"
                  value={remoteHost}
                  onChange={(e) => setRemoteHost(e.target.value)}
                  placeholder="127.0.0.1"
                  style={inputStyle}
                />
              </div>

              <div style={fieldStyle}>
                <label style={labelStyle}>Remote Port</label>
                <input
                  type="number"
                  className="glass-input"
                  min={1}
                  max={65535}
                  value={remotePort}
                  onChange={(e) => setRemotePort(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                style={cancelBtnStyle}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'create' || hosts.length === 0}
                style={primaryBtnStyle}
              >
                {busyId === 'create' ? 'Creating...' : 'Save Tunnel'}
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '380px', overflowY: 'auto' }}>
          {tunnels.length === 0 ? (
            <div style={emptyStyle}>
              No port tunnels configured. Click &ldquo;+ New Tunnel&rdquo; to forward local or remote ports.
            </div>
          ) : (
            tunnels.map((t) => {
              const isActive = Boolean(t.active);
              const isBusy = busyId === t.id;
              return (
                <div
                  key={t.id}
                  className="glass-panel"
                  style={{
                    padding: '14px 16px',
                    borderRadius: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: isActive ? '#34d399' : 'rgba(148,163,184,0.5)',
                          boxShadow: isActive ? '0 0 8px #34d399' : 'none',
                        }}
                      />
                      <span style={{ fontSize: '14px', fontWeight: 650, color: '#f8fafc' }}>
                        {t.name}
                      </span>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 650,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background:
                            t.type === 'local'
                              ? 'rgba(56, 189, 248, 0.16)'
                              : 'rgba(167, 139, 250, 0.18)',
                          border:
                            t.type === 'local'
                              ? '1px solid rgba(56, 189, 248, 0.35)'
                              : '1px solid rgba(167, 139, 250, 0.35)',
                          color: t.type === 'local' ? '#bae6fd' : '#ddd6fe',
                        }}
                      >
                        {t.type === 'local' ? 'Local (-L)' : 'Remote (-R)'}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '12px',
                        color: 'rgba(226,232,240,0.78)',
                      }}
                    >
                      <span>{getHostName(t.hostId)}</span>
                      <span style={{ opacity: 0.4 }}>•</span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                        }}
                      >
                        :{t.localPort}
                        <ArrowRight size={12} />
                        {t.remoteHost}:{t.remotePort}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <button
                      type="button"
                      className="glass-btn"
                      disabled={isBusy}
                      onClick={() => handleToggle(t)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '7px 12px',
                        borderRadius: '10px',
                        fontSize: '12px',
                        fontWeight: 650,
                        cursor: isBusy ? 'wait' : 'pointer',
                        background: isActive
                          ? 'rgba(244, 63, 94, 0.22)'
                          : 'rgba(52, 211, 153, 0.2)',
                        color: isActive ? '#fecdd3' : '#a7f3d0',
                        border: isActive
                          ? '1px solid rgba(244, 63, 94, 0.4)'
                          : '1px solid rgba(52, 211, 153, 0.4)',
                      }}
                    >
                      {isActive ? <Square size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
                      {isActive ? 'Stop' : 'Start'}
                    </button>

                    <button
                      type="button"
                      className="glass-btn"
                      disabled={isBusy}
                      onClick={() => onDeleteTunnel(t.id)}
                      title="Delete tunnel"
                      aria-label={`Delete ${t.name}`}
                      style={{
                        padding: '7px 9px',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        background: 'rgba(255,255,255,0.08)',
                        color: '#fda4af',
                        border: '1px solid rgba(244,63,94,0.28)',
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

const backdropStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 60,
  background: 'rgba(2, 6, 23, 0.6)',
  backdropFilter: 'blur(8px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '20px',
};

const modalStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '660px',
  borderRadius: '22px',
  padding: '22px',
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxHeight: '90vh',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
};

const closeBtnStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '999px',
  width: '30px',
  height: '30px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#e2e8f0',
  cursor: 'pointer',
};

const emptyStyle: React.CSSProperties = {
  padding: '28px 16px',
  borderRadius: '14px',
  textAlign: 'center',
  fontSize: '13px',
  color: 'rgba(226,232,240,0.65)',
  background: 'rgba(255,255,255,0.04)',
  border: '1px dashed rgba(255,255,255,0.15)',
};

const fieldStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
};

const labelStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 600,
  color: 'rgba(226,232,240,0.82)',
};

const inputStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: '10px',
  fontSize: '13px',
  background: 'rgba(255,255,255,0.08)',
  border: '1px solid rgba(255,255,255,0.16)',
  color: '#f8fafc',
  outline: 'none',
};

const errorBoxStyle: React.CSSProperties = {
  padding: '9px 12px',
  borderRadius: '10px',
  fontSize: '12px',
  background: 'rgba(244, 63, 94, 0.16)',
  border: '1px solid rgba(244, 63, 94, 0.35)',
  color: '#fecdd3',
};

const cancelBtnStyle: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: '10px',
  fontSize: '12px',
  fontWeight: 550,
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.08)',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.16)',
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '8px 16px',
  borderRadius: '10px',
  fontSize: '12px',
  fontWeight: 650,
  cursor: 'pointer',
  background: 'var(--accent-color, #38bdf8)',
  color: '#082f49',
  border: '1px solid rgba(255,255,255,0.35)',
};

export default TunnelManagerModal;
