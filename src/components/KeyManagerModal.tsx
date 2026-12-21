import React, { useState } from 'react';
import { Check, Copy, FileKey, Key, Plus, Trash2, Upload, X } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';
import { isTauri } from '../services/tauriApi';
import type { SshKeyItem, SshKeyType } from '../types';

export interface KeyManagerModalProps {
  isOpen: boolean;
  keys: SshKeyItem[];
  onGenerateKey: (
    name: string,
    keyType: SshKeyType,
    passphrase?: string
  ) => Promise<void>;
  onImportKey: (name: string, privateKeyPath: string) => Promise<void>;
  onDeleteKey: (id: string) => Promise<void>;
  onClose: () => void;
}

export const KeyManagerModal: React.FC<KeyManagerModalProps> = ({
  isOpen,
  keys,
  onGenerateKey,
  onImportKey,
  onDeleteKey,
  onClose,
}) => {
  const [mode, setMode] = useState<'list' | 'generate' | 'import'>('list');
  const [genName, setGenName] = useState('');
  const [genType, setGenType] = useState<SshKeyType>('ed25519');
  const [genPassphrase, setGenPassphrase] = useState('');

  const [impName, setImpName] = useState('');
  const [impPath, setImpPath] = useState('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = async (key: SshKeyItem) => {
    try {
      await navigator.clipboard.writeText(key.publicKey);
      setCopiedId(key.id);
      setTimeout(() => setCopiedId((curr) => (curr === key.id ? null : curr)), 1800);
    } catch {
      setError('Failed to copy public key to clipboard.');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genName.trim()) {
      setError('Key name is required.');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      await onGenerateKey(
        genName.trim(),
        genType,
        genPassphrase.trim() ? genPassphrase : undefined
      );
      setGenName('');
      setGenPassphrase('');
      setMode('list');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBrowsePrivateKey = async () => {
    if (!isTauri()) return;
    try {
      const selected = await open({
        multiple: false,
        title: 'Select Private SSH Key',
      });
      if (typeof selected === 'string') {
        setImpPath(selected);
        if (!impName.trim()) {
          const base = selected.split(/[\\/]/).pop() ?? '';
          setImpName(base.replace(/\.(pem|key)$/i, ''));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impName.trim() || !impPath.trim()) {
      setError('Both key name and private key path are required.');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      await onImportKey(impName.trim(), impPath.trim());
      setImpName('');
      setImpPath('');
      setMode('list');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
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
            <Key size={18} style={{ color: 'var(--accent-color, #38bdf8)' }} />
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 650, color: '#f8fafc' }}>
              SSH Key Manager
            </h2>
          </div>
          <button type="button" onClick={onClose} style={closeBtnStyle} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={() => {
              setMode('list');
              setError(null);
            }}
            style={tabBtnStyle(mode === 'list')}
          >
            <FileKey size={14} />
            Saved Keys ({keys.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('generate');
              setError(null);
            }}
            style={tabBtnStyle(mode === 'generate')}
          >
            <Plus size={14} />
            Generate Key
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('import');
              setError(null);
            }}
            style={tabBtnStyle(mode === 'import')}
          >
            <Upload size={14} />
            Import Key
          </button>
        </div>

        {error && <div style={errorBoxStyle}>{error}</div>}

        {mode === 'list' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '380px', overflowY: 'auto' }}>
            {keys.length === 0 ? (
              <div style={emptyStyle}>
                No SSH keys configured. Generate a new key pair or import an existing private key.
              </div>
            ) : (
              keys.map((k) => (
                <div
                  key={k.id}
                  className="glass-panel"
                  style={{
                    padding: '14px',
                    borderRadius: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <span style={{ fontSize: '14px', fontWeight: 650, color: '#f8fafc' }}>
                        {k.name}
                      </span>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 650,
                          textTransform: 'uppercase',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: 'rgba(56, 189, 248, 0.18)',
                          border: '1px solid rgba(56, 189, 248, 0.35)',
                          color: '#bae6fd',
                        }}
                      >
                        {k.type}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        className="glass-btn"
                        onClick={() => handleCopy(k)}
                        style={smallBtnStyle}
                        title="Copy public key"
                      >
                        {copiedId === k.id ? <Check size={13} /> : <Copy size={13} />}
                        {copiedId === k.id ? 'Copied' : 'Copy Pub'}
                      </button>
                      <button
                        type="button"
                        className="glass-btn"
                        onClick={() => onDeleteKey(k.id)}
                        style={{
                          ...smallBtnStyle,
                          color: '#fda4af',
                          borderColor: 'rgba(244,63,94,0.3)',
                        }}
                        title="Delete key"
                        aria-label={`Delete ${k.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: '11px',
                      color: 'rgba(226,232,240,0.72)',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                      wordBreak: 'break-all',
                    }}
                  >
                    Fingerprint: {k.fingerprint}
                  </div>
                  <div
                    style={{
                      fontSize: '11px',
                      color: 'rgba(226,232,240,0.52)',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={k.privateKeyPath}
                  >
                    Path: {k.privateKeyPath}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {mode === 'generate' && (
          <form onSubmit={handleGenerate} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={fieldStyle}>
              <label style={labelStyle}>Key Name *</label>
              <input
                type="text"
                className="glass-input"
                value={genName}
                onChange={(e) => setGenName(e.target.value)}
                placeholder="e.g. prod-ed25519"
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label style={labelStyle}>Algorithm</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {(['ed25519', 'rsa'] as SshKeyType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGenType(t)}
                    style={tabBtnStyle(genType === t)}
                  >
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div style={fieldStyle}>
              <label style={labelStyle}>Passphrase (Optional)</label>
              <input
                type="password"
                className="glass-input"
                value={genPassphrase}
                onChange={(e) => setGenPassphrase(e.target.value)}
                placeholder="Leave blank for no passphrase"
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button type="button" onClick={() => setMode('list')} style={cancelBtnStyle}>
                Back
              </button>
              <button type="submit" disabled={busy} style={primaryBtnStyle}>
                {busy ? 'Generating...' : 'Generate Key Pair'}
              </button>
            </div>
          </form>
        )}

        {mode === 'import' && (
          <form onSubmit={handleImport} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={fieldStyle}>
              <label style={labelStyle}>Key Name *</label>
              <input
                type="text"
                className="glass-input"
                value={impName}
                onChange={(e) => setImpName(e.target.value)}
                placeholder="e.g. aws-bastion"
                required
                style={inputStyle}
              />
            </div>

            <div style={fieldStyle}>
              <label style={labelStyle}>Private Key Path *</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="glass-input"
                  value={impPath}
                  onChange={(e) => setImpPath(e.target.value)}
                  placeholder="C:\Users\you\.ssh\id_ed25519"
                  required
                  style={{ ...inputStyle, flex: 1 }}
                />
                {isTauri() && (
                  <button
                    type="button"
                    onClick={handleBrowsePrivateKey}
                    style={cancelBtnStyle}
                  >
                    Browse...
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button type="button" onClick={() => setMode('list')} style={cancelBtnStyle}>
                Back
              </button>
              <button type="submit" disabled={busy} style={primaryBtnStyle}>
                {busy ? 'Importing...' : 'Import Key'}
              </button>
            </div>
          </form>
        )}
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
  maxWidth: '600px',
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

const tabBtnStyle = (active: boolean): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  padding: '8px 13px',
  borderRadius: '10px',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  background: active ? 'var(--accent-color, #38bdf8)' : 'rgba(255,255,255,0.08)',
  color: active ? '#082f49' : '#e2e8f0',
  border: active
    ? '1px solid rgba(255,255,255,0.4)'
    : '1px solid rgba(255,255,255,0.14)',
});

const smallBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px',
  padding: '5px 10px',
  borderRadius: '8px',
  fontSize: '11px',
  fontWeight: 600,
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.08)',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.14)',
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
  padding: '9px 14px',
  borderRadius: '10px',
  fontSize: '13px',
  fontWeight: 550,
  cursor: 'pointer',
  background: 'rgba(255,255,255,0.08)',
  color: '#e2e8f0',
  border: '1px solid rgba(255,255,255,0.16)',
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '9px 16px',
  borderRadius: '10px',
  fontSize: '13px',
  fontWeight: 650,
  cursor: 'pointer',
  background: 'var(--accent-color, #38bdf8)',
  color: '#082f49',
  border: '1px solid rgba(255,255,255,0.35)',
};

export default KeyManagerModal;
