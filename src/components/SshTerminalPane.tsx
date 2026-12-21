import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { tauriApi } from '../services/tauriApi';
import { TERMINAL_THEMES } from '../styles/themes';
import type { AppSettings, SessionStatus } from '../types';

export interface SshTerminalHandle {
  writeCommand: (command: string, execute?: boolean) => void;
  focus: () => void;
  clear: () => void;
  fit: () => void;
}

export interface SshTerminalPaneProps {
  sessionId: string;
  status: SessionStatus;
  settings: AppSettings;
}

export const SshTerminalPane = forwardRef<SshTerminalHandle, SshTerminalPaneProps>(
  ({ sessionId, status, settings }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const terminalRef = useRef<Terminal | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const [ctrlActive, setCtrlActive] = useState(false);
    const [altActive, setAltActive] = useState(false);
    const ctrlActiveRef = useRef(false);
    const altActiveRef = useRef(false);

    useEffect(() => {
      ctrlActiveRef.current = ctrlActive;
    }, [ctrlActive]);

    useEffect(() => {
      altActiveRef.current = altActive;
    }, [altActive]);

    const applyModifiers = useCallback((raw: string): string => {
      let output = raw;
      const useCtrl = ctrlActiveRef.current;
      const useAlt = altActiveRef.current;

      if (useCtrl && output.length === 1) {
        const code = output.toUpperCase().charCodeAt(0);
        if (code >= 64 && code <= 95) {
          output = String.fromCharCode(code - 64);
        } else if (output === ' ') {
          output = '\x00';
        }
        ctrlActiveRef.current = false;
        setCtrlActive(false);
      } else if (useCtrl) {
        ctrlActiveRef.current = false;
        setCtrlActive(false);
      }

      if (useAlt && output.length > 0) {
        output = `\x1b${output}`;
        altActiveRef.current = false;
        setAltActive(false);
      }

      return output;
    }, []);

    const sendQuickKey = useCallback(
      (sequence: string) => {
        const payload = applyModifiers(sequence);
        void tauriApi.sshWrite(sessionId, payload).catch(() => {});
        terminalRef.current?.focus();
      },
      [applyModifiers, sessionId]
    );

    useImperativeHandle(
      ref,
      () => ({
        writeCommand: (command: string, execute = true) => {
          const payload = execute ? `${command}\r` : command;
          void tauriApi.sshWrite(sessionId, payload).catch(() => {});
          terminalRef.current?.focus();
        },
        focus: () => {
          terminalRef.current?.focus();
        },
        clear: () => {
          terminalRef.current?.clear();
        },
        fit: () => {
          const fitAddon = fitAddonRef.current;
          const term = terminalRef.current;
          const container = containerRef.current;
          if (!fitAddon || !term || !container) return;
          if (container.clientWidth === 0 || container.clientHeight === 0) return;
          try {
            fitAddon.fit();
            if (term.cols > 0 && term.rows > 0) {
              void tauriApi.sshResize(sessionId, term.cols, term.rows).catch(() => {});
            }
          } catch {
            // Ignore fit errors when container is hidden
          }
        },
      }),
      [sessionId]
    );

    // Initialize xterm instance once per sessionId
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const themeEntry =
        TERMINAL_THEMES[settings.terminalTheme] ?? TERMINAL_THEMES['macos-dark'];

      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: settings.cursorStyle,
        fontFamily: settings.fontFamily,
        fontSize: settings.fontSize,
        lineHeight: 1.32,
        scrollback: 5000,
        allowTransparency: true,
        theme: themeEntry.theme,
      });

      const fitAddon = new FitAddon();
      const webLinksAddon = new WebLinksAddon();
      term.loadAddon(fitAddon);
      term.loadAddon(webLinksAddon);
      term.open(container);

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      const performFit = () => {
        if (container.clientWidth === 0 || container.clientHeight === 0) return;
        try {
          fitAddon.fit();
          if (term.cols > 0 && term.rows > 0) {
            void tauriApi.sshResize(sessionId, term.cols, term.rows).catch(() => {});
          }
        } catch {
          // Ignore fit errors when container is temporarily hidden
        }
      };

      const rafId = window.requestAnimationFrame(performFit);

      const dataDisposable = term.onData((data) => {
        void tauriApi.sshWrite(sessionId, applyModifiers(data)).catch(() => {});
      });

      let unlistenOutput: (() => void) | null = null;
      let isDisposed = false;

      void tauriApi
        .onSshOutput((event) => {
          if (event.sessionId === sessionId && !isDisposed) {
            term.write(event.data);
          }
        })
        .then((unlisten) => {
          if (isDisposed) {
            unlisten();
          } else {
            unlistenOutput = unlisten;
          }
        })
        .catch(() => {});

      const resizeObserver = new ResizeObserver(() => {
        performFit();
      });
      resizeObserver.observe(container);

      const viewport = window.visualViewport;
      if (viewport) {
        viewport.addEventListener('resize', performFit);
      }

      return () => {
        isDisposed = true;
        window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        if (viewport) {
          viewport.removeEventListener('resize', performFit);
        }
        dataDisposable.dispose();
        if (unlistenOutput) {
          unlistenOutput();
        }
        term.dispose();
        terminalRef.current = null;
        fitAddonRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sessionId]);

    // Live-update terminal appearance when settings change
    useEffect(() => {
      const term = terminalRef.current;
      const fitAddon = fitAddonRef.current;
      if (!term) return;

      const themeEntry =
        TERMINAL_THEMES[settings.terminalTheme] ?? TERMINAL_THEMES['macos-dark'];

      term.options.theme = themeEntry.theme;
      term.options.fontFamily = settings.fontFamily;
      term.options.fontSize = settings.fontSize;
      term.options.cursorStyle = settings.cursorStyle;

      if (fitAddon && containerRef.current && containerRef.current.clientWidth > 0 && containerRef.current.clientHeight > 0) {
        try {
          fitAddon.fit();
          if (term.cols > 0 && term.rows > 0) {
            void tauriApi.sshResize(sessionId, term.cols, term.rows).catch(() => {});
          }
        } catch {
          // Ignore fit errors when hidden
        }
      }
    }, [
      sessionId,
      settings.terminalTheme,
      settings.fontFamily,
      settings.fontSize,
      settings.cursorStyle,
    ]);

    const themeBg =
      (TERMINAL_THEMES[settings.terminalTheme] ?? TERMINAL_THEMES['macos-dark'])
        .theme.background ?? '#0d1117';

    return (
      <div
        className="ssh-terminal-wrapper"
        style={{
          position: 'relative',
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: themeBg,
          overflow: 'hidden',
        }}
      >
        <div
          className="ssh-terminal-well"
          style={{
            position: 'relative',
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            padding: '8px 10px',
            overflow: 'hidden',
          }}
          onClick={() => terminalRef.current?.focus()}
        >
          <div
            ref={containerRef}
            style={{
              flex: 1,
              width: '100%',
              height: '100%',
              minHeight: 0,
              overflow: 'hidden',
            }}
          />

          {status === 'connecting' && (
            <div
              style={{
                position: 'absolute',
                top: '12px',
                right: '14px',
                padding: '4px 10px',
                borderRadius: '9999px',
                background: 'rgba(251, 191, 36, 0.16)',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                color: '#fde68a',
                fontSize: '11px',
                pointerEvents: 'none',
              }}
            >
              Connecting SSH...
            </div>
          )}

          {(status === 'disconnected' || status === 'error') && (
            <div
              style={{
                position: 'absolute',
                top: '12px',
                right: '14px',
                padding: '4px 10px',
                borderRadius: '9999px',
                background: 'rgba(248, 113, 113, 0.18)',
                border: '1px solid rgba(248, 113, 113, 0.38)',
                color: '#fecaca',
                fontSize: '11px',
                pointerEvents: 'none',
              }}
            >
              {status === 'error' ? 'Session Error' : 'Disconnected'}
            </div>
          )}
        </div>

        {/* Touch-friendly SSH Quick Keys bar (visible on mobile/touch viewports) */}
        <div
          className="ssh-quick-keys"
          role="toolbar"
          aria-label="SSH Quick Keys"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            className="ssh-quick-key-btn"
            onClick={() => sendQuickKey('\x1b')}
          >
            Esc
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn"
            onClick={() => sendQuickKey('\t')}
          >
            Tab
          </button>
          <button
            type="button"
            className={`ssh-quick-key-btn ${ctrlActive ? 'ssh-quick-key-btn--active' : ''}`}
            aria-pressed={ctrlActive}
            onClick={() => {
              setCtrlActive((v) => !v);
              terminalRef.current?.focus();
            }}
          >
            Ctrl
          </button>
          <button
            type="button"
            className={`ssh-quick-key-btn ${altActive ? 'ssh-quick-key-btn--active' : ''}`}
            aria-pressed={altActive}
            onClick={() => {
              setAltActive((v) => !v);
              terminalRef.current?.focus();
            }}
          >
            Alt
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            aria-label="Arrow Up"
            onClick={() => sendQuickKey('\x1b[A')}
          >
            ↑
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            aria-label="Arrow Down"
            onClick={() => sendQuickKey('\x1b[B')}
          >
            ↓
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            aria-label="Arrow Left"
            onClick={() => sendQuickKey('\x1b[D')}
          >
            ←
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            aria-label="Arrow Right"
            onClick={() => sendQuickKey('\x1b[C')}
          >
            →
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            onClick={() => sendQuickKey('/')}
          >
            /
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            onClick={() => sendQuickKey('-')}
          >
            -
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            onClick={() => sendQuickKey('|')}
          >
            |
          </button>
          <button
            type="button"
            className="ssh-quick-key-btn ssh-quick-key-btn--symbol"
            onClick={() => sendQuickKey('~')}
          >
            ~
          </button>
        </div>
      </div>
    );
  }
);

SshTerminalPane.displayName = 'SshTerminalPane';
