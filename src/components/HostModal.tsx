import React, { useEffect, useState } from 'react';
import { Server, X } from 'lucide-react';
import type { AuthType, HostProfile, SshKeyItem } from '../types';

export interface HostModalProps {
  isOpen: boolean;
  host?: HostProfile | null;
  keys: SshKeyItem[];
  onSave: (host: HostProfile) => Promise<void> | void;
  onClose: () => void;
}

const COLOR_TAGS = [
  '#38bdf8',
  '#a78bfa',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#60a5fa',
  '#f472b6',
];

export const HostModal: React.FC<HostModalProps> = ({
  isOpen,
  host,
  keys,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [hostAddr, setHostAddr] = useState('');
  const [port, setPort] = useState('22');
  const [username, setUsername] = useState('root');
  const [authType, setAuthType] = useState<AuthType>('key');
  const [keyId, setKeyId] = useState('');
  const [password, setPassword] = useState('');
  const [group, setGroup] = useState('');
  const [colorTag, setColorTag] = useState(COLOR_TAGS[0]);
  const [favorite, setFavorite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (host) {
      setName(host.name);
      setHostAddr(host.host);
      setPort(String(host.port || 22));
      setUsername(host.username);
      setAuthType(host.authType);
      setKeyId(host.keyId ?? keys[0]?.id ?? '');
      setPassword(host.password ?? '');
      setGroup(host.group ?? '');
      setColorTag(host.colorTag ?? COLOR_TAGS[0]);
      setFavorite(Boolean(host.favorite));
    } else {
      setName('');
      setHostAddr('');
      setPort('22');
      setUsername('deploy');
      setAuthType(keys.length > 0 ? 'key' : 'password');
      setKeyId(keys[0]?.id ?? '');
      setPassword('');
      setGroup('');
      setColorTag(COLOR_TAGS[0]);
      setFavorite(false);
    }
    setError(null);
  }, [isOpen, host, keys]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedHost = hostAddr.trim();
    const trimmedUser = username.trim();
    const parsedPort = Number.parseInt(port, 10);

    if (!trimmedHost) {
      setError('Host / IP address is required.');
      return;
    }
    if (!trimmedUser) {
      setError('Username is required.');
      return;
    }
    if (Number.isNaN(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setError('Port must be between 1 and 65535.');
      return;
    }

    const payload: HostProfile = {
      id: host?.id ?? `host-${Date.now()}`,
      name: name.trim() || `${trimmedUser}@${trimmedHost}`,
      host: trimmedHost,
      port: parsedPort,
      username: trimmedUser,
      authType,
      keyId: authType === 'key' ? keyId || undefined : undefined,
      password: authType === 'password' ? password : undefined,
      group: group.trim() || undefined,
      colorTag,
      lastConnected: host?.lastConnected,
      favorite,
    };

    try {
      setSaving(true);
      setError(null);
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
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
            <Server size={18} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 650, color: '#f8fafc' }}>
              {host ? 'Edit Host' : 'Add New Host'}
            </h2>
          </div>
          <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {error && <div style={errorBoxStyle}>{error}</div>}

          <div style={fieldStyle}>
            <label style={labelStyle}>Display Name</label>
            <input
              type="text"
              className="glass-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Production API (eu-central)"
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: '12px' }}>
            <div style={fieldStyle}>
              <label style={labelStyle}>Host / IP *</label>
              <input
                type="text"
                className="glass-input"
                value={hostAddr}
                onChange={(e) => setHostAddr(e.target.value)}
                placeholder="192.168.1.10 or server.example.com"
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label style={labelStyle}>Port</label>
              <input
                type="number"
                className="glass-input"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div style={fieldStyle}>
              <label style={labelStyle}>Username *</label>
              <input
                type="text"
                className="glass-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="deploy"
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label style={labelStyle}>Group</label>
              <input
                type="text"
                className="glass-input"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                placeholder="Production, Staging..."
                style={inputStyle}
              />
            </div>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>Authentication Method</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {(['key', 'password', 'agent'] as AuthType[]).map((type) => {
                const active = authType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setAuthType(type)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textTransform: 'capitalize',
                      background: active
                        ? 'var(--accent-color, #38bdf8)'
                        : 'rgba(255,255,255,0.08)',
                      color: active ? '#082f49' : '#e2e8f0',
                      border: active
                        ? '1px solid rgba(255,255,255,0.4)'
                        : '1px solid rgba(255,255,255,0.14)',
                    }}
                  >
                    {type === 'key' ? 'SSH Key' : type === 'password' ? 'Password' : 'SSH Agent'}
                  </button>
                );
              })}
            </div>
          </div>

          {authType === 'key' && (
            <div style={fieldStyle}>
              <label style={labelStyle}>SSH Key</label>
              <select
                className="glass-input"
                value={keyId}
                onChange={(e) => setKeyId(e.target.value)}
                style={inputStyle}
              >
                <option value="" style={{ color: '#0f172a' }}>
                  {keys.length === 0 ? 'No saved keys (import or generate in SSH Keys)' : 'Select SSH key...'}
                </option>
                {keys.map((k) => (
                  <option key={k.id} value={k.id} style={{ color: '#0f172a' }}>
                    {k.name} ({k.type})
                  </option>
                ))}
              </select>
            </div>
          )}

          {authType === 'password' && (
            <div style={fieldStyle}>
              <label style={labelStyle}>Password</label>
              <input
                type="password"
                className="glass-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter SSH password"
                style={inputStyle}
              />
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              paddingTop: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ ...labelStyle, marginRight: '4px' }}>Color Tag</span>
              {COLOR_TAGS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setColorTag(color)}
                  aria-label={`Select color ${color}`}
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    background: color,
                    border:
                      colorTag === color
                        ? '2px solid #ffffff'
                        : '1px solid rgba(255,255,255,0.25)',
                    boxShadow: colorTag === color ? `0 0 10px ${color}` : 'none',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13px',
                color: '#e2e8f0',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={favorite}
                onChange={(e) => setFavorite(e.target.checked)}
              />
              Favorite
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
              marginTop: '8px',
              paddingTop: '12px',
              borderTop: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <button type="button" className="glass-btn" onClick={onClose} style={cancelBtnStyle}>
              Cancel
            </button>
            <button
              type="submit"
              className="glass-btn"
              disabled={saving}
              style={primaryBtnStyle}
            >
              {saving ? 'Saving...' : host ? 'Save Changes' : 'Add Host'}
            </button>
          </div>
        </form>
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
  maxWidth: '520px',
  borderRadius: '22px',
  padding: '22px',
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxHeight: '90vh',
  overflowY: 'auto',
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

const fieldStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
};

const labelStyle: React.CSSProperties = {
  fontSize: '12px',
  fontWeight: 600,
  color: 'rgba(226,232,240,0.82)',
};

const inputStyle: React.CSSProperties = {
  padding: '9px 12px',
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
  padding: '9px 16px',
  borderRadius: '10px',
  fontSize: '13px',
  fontWeight: 550,
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.08)',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.16)',
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '9px 18px',
  borderRadius: '10px',
  fontSize: '13px',
  fontWeight: 650,
  cursor: 'pointer',
  background: 'var(--accent-color, #38bdf8)',
  color: '#082f49',
  border: '1px solid rgba(255,255,255,0.35)',
};

export default HostModal;
