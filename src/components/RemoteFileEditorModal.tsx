import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileCode,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import type { RemoteEntry } from '../types';
import { tauriApi } from '../services/tauriApi';

export interface RemoteFileEditorModalProps {
  sessionId: string;
  entry: RemoteEntry | null;
  onClose: () => void;
  onSaved?: () => void;
}

export const RemoteFileEditorModal: React.FC<RemoteFileEditorModalProps> = ({
  sessionId,
  entry,
  onClose,
  onSaved,
}) => {
  const [content, setContent] = useState<string>('');
  const [originalContent, setOriginalContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState<boolean>(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  const isDirty = content !== originalContent;

  const loadSeqRef = useRef<number>(0);

  const loadFile = useCallback(async () => {
    if (!entry) return;
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    setConfirmDiscard(false);
    setSavedNotice(false);
    try {
      const text = await tauriApi.sftpReadFile(sessionId, entry.path);
      if (seq !== loadSeqRef.current) return;
      setContent(text);
      setOriginalContent(text);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [sessionId, entry]);

  useEffect(() => {
    if (!entry) {
      setContent('');
      setOriginalContent('');
      setError(null);
      setConfirmDiscard(false);
      return;
    }
    setContent('');
    setOriginalContent('');
    void loadFile();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [entry, loadFile]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const handleSave = useCallback(async () => {
    if (!entry || loading || saving) return;
    setSaving(true);
    setError(null);
    try {
      await tauriApi.sftpWriteFile(sessionId, entry.path, content);
      setOriginalContent(content);
      setConfirmDiscard(false);
      setSavedNotice(true);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        setSavedNotice(false);
      }, 2000);
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }, [entry, loading, saving, sessionId, content, onSaved]);

  const requestClose = useCallback(() => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  }, [isDirty, confirmDiscard, onClose]);

  // Global Ctrl+S / Cmd+S and Escape shortcuts while modal is open
  useEffect(() => {
    if (!entry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry, handleSave, requestClose]);

  const handleTextareaScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${content.slice(0, start)}  ${content.slice(end)}`;
      setContent(updated);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const lineCount = useMemo(() => Math.max(1, content.split('\n').length), [content]);

  const lineNumbers = useMemo(() => {
    const nums: number[] = [];
    for (let i = 1; i <= lineCount; i += 1) {
      nums.push(i);
    }
    return nums;
  }, [lineCount]);

  if (!entry) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${entry.name}`}
      className="remote-editor-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          requestClose();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'rgba(2, 6, 23, 0.62)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      }}
    >
      <div
        className="glass-modal remote-editor-modal"
        style={{
          width: 'min(980px, 94vw)',
          height: 'min(740px, 88vh)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: '18px',
          background: 'rgba(15, 23, 42, 0.78)',
          backdropFilter: 'blur(var(--glass-blur, 28px)) saturate(180%)',
          WebkitBackdropFilter: 'blur(var(--glass-blur, 28px)) saturate(180%)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          boxShadow:
            'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 24px 64px rgba(0, 0, 0, 0.55)',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'rgba(56, 189, 248, 0.15)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-color, #38bdf8)',
                flexShrink: 0,
              }}
            >
              <FileCode size={16} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#ffffff',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {entry.name}
                </span>
                {isDirty && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 600,
                      background: 'rgba(251, 191, 36, 0.18)',
                      border: '1px solid rgba(251, 191, 36, 0.4)',
                      color: '#fde68a',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '999px',
                        background: '#fbbf24',
                      }}
                    />
                    Unsaved
                  </span>
                )}
                {!isDirty && savedNotice && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 600,
                      background: 'rgba(52, 211, 153, 0.18)',
                      border: '1px solid rgba(52, 211, 153, 0.4)',
                      color: '#a7f3d0',
                      flexShrink: 0,
                    }}
                  >
                    <Check size={11} />
                    Saved
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: '11.5px',
                  color: 'rgba(255, 255, 255, 0.55)',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {entry.path} · {entry.permissions}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              className="glass-btn"
              onClick={() => void loadFile()}
              disabled={loading || saving}
              title="Reload from remote"
              style={headerBtnStyle(false)}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Reload</span>
            </button>

            <button
              type="button"
              className="glass-btn"
              onClick={() => void handleSave()}
              disabled={loading || saving || !isDirty}
              title="Save (Ctrl+S / Cmd+S)"
              style={{
                ...headerBtnStyle(!isDirty || loading || saving),
                background: isDirty
                  ? 'rgba(56, 189, 248, 0.24)'
                  : 'rgba(255, 255, 255, 0.08)',
                borderColor: isDirty
                  ? 'rgba(56, 189, 248, 0.5)'
                  : 'rgba(255, 255, 255, 0.14)',
                color: isDirty ? '#e0f2fe' : 'rgba(255, 255, 255, 0.5)',
              }}
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>

            <button
              type="button"
              className="glass-btn"
              onClick={requestClose}
              title="Close (Esc)"
              style={{
                ...headerBtnStyle(false),
                padding: '6px 8px',
              }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Unsaved discard confirmation bar */}
        {confirmDiscard && (
          <div
            style={{
              padding: '8px 16px',
              background: 'rgba(251, 191, 36, 0.14)',
              borderBottom: '1px solid rgba(251, 191, 36, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              fontSize: '12px',
              color: '#fde68a',
            }}
          >
            <span>You have unsaved changes. Discard and close?</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                style={headerBtnStyle(false)}
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                style={{
                  ...headerBtnStyle(false),
                  background: 'rgba(239, 68, 68, 0.25)',
                  borderColor: 'rgba(239, 68, 68, 0.5)',
                  color: '#fecaca',
                }}
              >
                Discard Changes
              </button>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div
            style={{
              padding: '8px 16px',
              background: 'rgba(239, 68, 68, 0.16)',
              borderBottom: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#fecaca',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={14} />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => setError(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#fecaca',
                cursor: 'pointer',
              }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Editor Body with Line Numbers Gutter */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            minHeight: 0,
            background: 'rgba(2, 6, 23, 0.45)',
            position: 'relative',
          }}
        >
          {loading ? (
            <div
              style={{
                margin: 'auto',
                color: 'rgba(255, 255, 255, 0.65)',
                fontSize: '13px',
              }}
            >
              Loading {entry.name}...
            </div>
          ) : (
            <>
              {/* Line Numbers Gutter */}
              <div
                ref={gutterRef}
                aria-hidden="true"
                style={{
                  width: '54px',
                  flexShrink: 0,
                  overflow: 'hidden',
                  padding: '14px 10px 14px 8px',
                  textAlign: 'right',
                  userSelect: 'none',
                  fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
                  fontSize: '13px',
                  lineHeight: '21px',
                  color: 'rgba(255, 255, 255, 0.35)',
                  background: 'rgba(0, 0, 0, 0.22)',
                  borderRight: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                {lineNumbers.map((num) => (
                  <div key={num}>{num}</div>
                ))}
              </div>

              {/* Code Textarea */}
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (confirmDiscard) setConfirmDiscard(false);
                }}
                onScroll={handleTextareaScroll}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                wrap="off"
                style={{
                  flex: 1,
                  width: '100%',
                  height: '100%',
                  resize: 'none',
                  border: 'none',
                  outline: 'none',
                  padding: '14px 16px',
                  background: 'transparent',
                  color: '#f1f5f9',
                  fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
                  fontSize: '13px',
                  lineHeight: '21px',
                  tabSize: 2,
                  overflow: 'auto',
                  whiteSpace: 'pre',
                }}
              />
            </>
          )}
        </div>

        {/* Status Footer */}
        <div
          style={{
            padding: '7px 16px',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            color: 'rgba(255, 255, 255, 0.5)',
            background: 'rgba(0, 0, 0, 0.2)',
          }}
        >
          <span>
            {lineCount} lines · {content.length} chars · UTF-8
          </span>
          <span>Ctrl+S / Cmd+S to save · Tab inserts 2 spaces</span>
        </div>
      </div>
    </div>
  );
};

function headerBtnStyle(disabled: boolean): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 11px',
    borderRadius: '9px',
    background: 'rgba(255, 255, 255, 0.08)',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    color: disabled ? 'rgba(255, 255, 255, 0.4)' : 'rgba(255, 255, 255, 0.9)',
    fontSize: '12px',
    fontWeight: 500,
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
}

export default RemoteFileEditorModal;
