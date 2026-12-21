import React, { useEffect } from 'react';
import { Check, RotateCcw, Sliders, Sparkles, Terminal, X } from 'lucide-react';
import type {
  AppSettings,
  CursorStyle,
  GlassPreset,
  TerminalThemeId,
} from '../types';
import {
  ACCENT_SWATCHES,
  DEFAULT_APP_SETTINGS,
  FONT_FAMILY_OPTIONS,
  GLASS_PRESETS,
  TERMINAL_THEMES,
} from '../styles/themes';

export interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onUpdate: (s: AppSettings) => void;
  onClose: () => void;
}

const PRESET_ORDER: GlassPreset[] = [
  'frosted-clear',
  'obsidian',
  'aurora',
  'custom',
];

const TERMINAL_THEME_ORDER: TerminalThemeId[] = [
  'macos-dark',
  'nord',
  'dracula',
  'solarized-dark',
];

const CURSOR_STYLES: { value: CursorStyle; label: string }[] = [
  { value: 'block', label: 'Block' },
  { value: 'underline', label: 'Underline' },
  { value: 'bar', label: 'Bar' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onUpdate,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectPreset = (presetId: GlassPreset) => {
    if (presetId === 'custom') {
      onUpdate({ ...settings, glassPreset: 'custom' });
      return;
    }
    const preset = GLASS_PRESETS[presetId];
    onUpdate({
      ...settings,
      glassPreset: presetId,
      blurIntensity: preset.blurIntensity,
      glassOpacity: preset.glassOpacity,
      accentColor: preset.accentColor,
    });
  };

  const handleReset = () => {
    onUpdate({ ...DEFAULT_APP_SETTINGS });
  };

  return (
    <div
      className="glass-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="glass-modal" onClick={(e) => e.stopPropagation()}>
        <div className="glass-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="glass-titlebar-logo"
              style={{ width: 28, height: 28 }}
              aria-hidden="true"
            >
              <Sliders size={14} />
            </span>
            <div>
              <h2
                id="settings-modal-title"
                style={{ margin: 0, fontSize: 15.5, fontWeight: 600 }}
              >
                Appearance &amp; Workspace Settings
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: 12,
                  color: 'var(--text-muted)',
                }}
              >
                Customize Liquid Glass translucency, terminal theme, and split layout
              </p>
            </div>
          </div>

          <button
            type="button"
            className="glass-icon-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={15} />
          </button>
        </div>

        <div className="glass-modal-body">
          {/* Liquid Glass Appearance */}
          <section className="settings-section">
            <div
              className="settings-section-title"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Sparkles size={13} />
              <span>Liquid Glass Theme</span>
            </div>

            <div className="settings-preset-grid">
              {PRESET_ORDER.map((presetId) => {
                const preset = GLASS_PRESETS[presetId];
                const active = settings.glassPreset === presetId;
                return (
                  <button
                    key={presetId}
                    type="button"
                    className={`settings-preset-card ${
                      active ? 'settings-preset-card--active' : ''
                    }`}
                    onClick={() => handleSelectPreset(presetId)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {preset.name}
                      </span>
                      <span style={{ display: 'flex', gap: 4 }}>
                        {preset.previewSwatches.map((color, idx) => (
                          <span
                            key={idx}
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              background: color,
                              border: '1px solid rgba(255,255,255,0.28)',
                            }}
                          />
                        ))}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-muted)',
                        lineHeight: 1.35,
                      }}
                    >
                      {preset.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
              <div>
                <div className="settings-row" style={{ marginBottom: 6 }}>
                  <label htmlFor="blur-slider" style={{ fontSize: 13 }}>
                    Blur Intensity
                  </label>
                  <span className="glass-pill">{settings.blurIntensity}px</span>
                </div>
                <input
                  id="blur-slider"
                  type="range"
                  className="glass-range"
                  min={8}
                  max={48}
                  step={1}
                  value={settings.blurIntensity}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      glassPreset: 'custom',
                      blurIntensity: Number(e.target.value),
                    })
                  }
                />
              </div>

              <div>
                <div className="settings-row" style={{ marginBottom: 6 }}>
                  <label htmlFor="opacity-slider" style={{ fontSize: 13 }}>
                    Glass Opacity
                  </label>
                  <span className="glass-pill">
                    {Math.round(settings.glassOpacity * 100)}%
                  </span>
                </div>
                <input
                  id="opacity-slider"
                  type="range"
                  className="glass-range"
                  min={0.35}
                  max={0.95}
                  step={0.01}
                  value={settings.glassOpacity}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      glassPreset: 'custom',
                      glassOpacity: Number(e.target.value),
                    })
                  }
                />
              </div>

              <div className="settings-row">
                <span style={{ fontSize: 13 }}>Accent Color</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  {ACCENT_SWATCHES.map((swatch) => {
                    const selected =
                      settings.accentColor.toLowerCase() ===
                      swatch.color.toLowerCase();
                    return (
                      <button
                        key={swatch.color}
                        type="button"
                        title={swatch.name}
                        aria-label={`Accent ${swatch.name}`}
                        onClick={() =>
                          onUpdate({
                            ...settings,
                            glassPreset: 'custom',
                            accentColor: swatch.color,
                          })
                        }
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          border: selected
                            ? '2px solid #ffffff'
                            : '1px solid rgba(255,255,255,0.28)',
                          background: swatch.color,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          padding: 0,
                          boxShadow: selected
                            ? `0 0 12px ${swatch.color}`
                            : 'none',
                        }}
                      >
                        {selected && <Check size={12} color="#06101b" strokeWidth={3} />}
                      </button>
                    );
                  })}
                  <input
                    type="color"
                    value={settings.accentColor}
                    aria-label="Custom accent color"
                    title="Pick custom accent color"
                    onChange={(e) =>
                      onUpdate({
                        ...settings,
                        glassPreset: 'custom',
                        accentColor: e.target.value,
                      })
                    }
                    style={{
                      width: 24,
                      height: 24,
                      padding: 0,
                      border: '1px solid rgba(255,255,255,0.25)',
                      borderRadius: '50%',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Terminal Settings */}
          <section className="settings-section">
            <div
              className="settings-section-title"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Terminal size={13} />
              <span>SSH Terminal</span>
            </div>

            <div className="settings-preset-grid">
              {TERMINAL_THEME_ORDER.map((themeId) => {
                const item = TERMINAL_THEMES[themeId];
                const active = settings.terminalTheme === themeId;
                return (
                  <button
                    key={themeId}
                    type="button"
                    className={`settings-preset-card ${
                      active ? 'settings-preset-card--active' : ''
                    }`}
                    onClick={() =>
                      onUpdate({ ...settings, terminalTheme: themeId })
                    }
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '100%',
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {item.name}
                      </span>
                      <span style={{ display: 'flex', gap: 3 }}>
                        {item.swatches.map((color, idx) => (
                          <span
                            key={idx}
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: 3,
                              background: color,
                              border: '1px solid rgba(255,255,255,0.22)',
                            }}
                          />
                        ))}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-muted)',
                        lineHeight: 1.35,
                      }}
                    >
                      {item.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="settings-row" style={{ marginTop: 4 }}>
              <label htmlFor="font-family-select" style={{ fontSize: 13 }}>
                Font Family
              </label>
              <select
                id="font-family-select"
                className="glass-select"
                style={{ maxWidth: 280 }}
                value={settings.fontFamily}
                onChange={(e) =>
                  onUpdate({ ...settings, fontFamily: e.target.value })
                }
              >
                {FONT_FAMILY_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {!FONT_FAMILY_OPTIONS.some(
                  (opt) => opt.value === settings.fontFamily
                ) && (
                  <option value={settings.fontFamily}>
                    {settings.fontFamily}
                  </option>
                )}
              </select>
            </div>

            <div className="settings-row">
              <label htmlFor="font-size-slider" style={{ fontSize: 13 }}>
                Font Size
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  width: 280,
                }}
              >
                <input
                  id="font-size-slider"
                  type="range"
                  className="glass-range"
                  min={10}
                  max={22}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) =>
                    onUpdate({ ...settings, fontSize: Number(e.target.value) })
                  }
                />
                <span className="glass-pill" style={{ minWidth: 48, justifyContent: 'center' }}>
                  {settings.fontSize}px
                </span>
              </div>
            </div>

            <div className="settings-row">
              <span style={{ fontSize: 13 }}>Cursor Style</span>
              <div className="settings-segmented" role="group" aria-label="Cursor style">
                {CURSOR_STYLES.map((styleOpt) => {
                  const active = settings.cursorStyle === styleOpt.value;
                  return (
                    <button
                      key={styleOpt.value}
                      type="button"
                      className={`settings-segmented-btn ${
                        active ? 'settings-segmented-btn--active' : ''
                      }`}
                      onClick={() =>
                        onUpdate({ ...settings, cursorStyle: styleOpt.value })
                      }
                    >
                      {styleOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Workspace Layout */}
          <section className="settings-section">
            <div className="settings-section-title">Workspace Layout</div>

            <div className="settings-row">
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>
                  Show SSH Folder Tree
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Display interactive remote directory tree beside the SSH terminal
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.showFolderTree}
                aria-label="Show SSH Folder Tree"
                className={`glass-toggle ${
                  settings.showFolderTree ? 'glass-toggle--on' : ''
                }`}
                onClick={() =>
                  onUpdate({
                    ...settings,
                    showFolderTree: !settings.showFolderTree,
                  })
                }
              >
                <span className="glass-toggle-thumb" />
              </button>
            </div>

            <div className="settings-row">
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>
                  Swap 2/3–1/3 Split Sides
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Place the SCP file browser on the left and SSH terminal on the right
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.swapSplitSides}
                aria-label="Swap Split Sides"
                className={`glass-toggle ${
                  settings.swapSplitSides ? 'glass-toggle--on' : ''
                }`}
                onClick={() =>
                  onUpdate({
                    ...settings,
                    swapSplitSides: !settings.swapSplitSides,
                  })
                }
              >
                <span className="glass-toggle-thumb" />
              </button>
            </div>
          </section>
        </div>

        <div className="glass-modal-footer">
          <button
            type="button"
            className="glass-btn glass-btn-ghost"
            onClick={handleReset}
          >
            <RotateCcw size={13} />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            className="glass-btn glass-btn-primary"
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
