import type { ITheme } from '@xterm/xterm';
import type { AppSettings, GlassPreset, TerminalThemeId } from '../types';

export interface GlassPresetConfig {
  id: GlassPreset;
  name: string;
  description: string;
  blurIntensity: number;
  glassOpacity: number;
  accentColor: string;
  surfaceTint: string;
  bgGradient: string;
  previewSwatches: [string, string, string];
}

export const GLASS_PRESETS: Record<GlassPreset, GlassPresetConfig> = {
  'frosted-clear': {
    id: 'frosted-clear',
    name: 'Frosted Clear',
    description: 'Crisp Apple-inspired translucent glass with cool sky highlights',
    blurIntensity: 24,
    glassOpacity: 0.72,
    accentColor: '#38bdf8',
    surfaceTint: '18, 24, 38',
    bgGradient:
      'radial-gradient(ellipse 80% 60% at 15% 10%, rgba(56, 189, 248, 0.22), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 20%, rgba(129, 140, 248, 0.18), transparent 60%), radial-gradient(ellipse 65% 60% at 50% 90%, rgba(14, 165, 233, 0.14), transparent 65%), linear-gradient(145deg, #090d16 0%, #0f172a 52%, #0b1324 100%)',
    previewSwatches: ['#0f172a', '#38bdf8', '#818cf8'],
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Deep smoked-slate glass with high contrast and subtle silver rims',
    blurIntensity: 20,
    glassOpacity: 0.86,
    accentColor: '#a78bfa',
    surfaceTint: '12, 13, 18',
    bgGradient:
      'radial-gradient(ellipse 75% 55% at 20% 15%, rgba(167, 139, 250, 0.14), transparent 60%), radial-gradient(ellipse 65% 50% at 80% 80%, rgba(71, 85, 105, 0.18), transparent 60%), linear-gradient(155deg, #050608 0%, #0c0e14 50%, #11131c 100%)',
    previewSwatches: ['#050608', '#a78bfa', '#475569'],
  },
  aurora: {
    id: 'aurora',
    name: 'Aurora',
    description: 'Luminous northern-lights mesh with emerald and cyan glass refraction',
    blurIntensity: 30,
    glassOpacity: 0.64,
    accentColor: '#34d399',
    surfaceTint: '14, 26, 32',
    bgGradient:
      'radial-gradient(ellipse 80% 60% at 12% 18%, rgba(52, 211, 153, 0.24), transparent 58%), radial-gradient(ellipse 70% 55% at 88% 15%, rgba(34, 211, 238, 0.20), transparent 58%), radial-gradient(ellipse 75% 60% at 50% 88%, rgba(167, 139, 250, 0.18), transparent 62%), linear-gradient(145deg, #061318 0%, #0a1f24 50%, #0b1626 100%)',
    previewSwatches: ['#061318', '#34d399', '#22d3ee'],
  },
  custom: {
    id: 'custom',
    name: 'Custom',
    description: 'User-tuned blur intensity, surface opacity, and accent tint',
    blurIntensity: 24,
    glassOpacity: 0.72,
    accentColor: '#38bdf8',
    surfaceTint: '18, 24, 38',
    bgGradient:
      'radial-gradient(ellipse 80% 60% at 15% 10%, rgba(56, 189, 248, 0.20), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 20%, rgba(129, 140, 248, 0.16), transparent 60%), linear-gradient(145deg, #090d16 0%, #0f172a 52%, #0b1324 100%)',
    previewSwatches: ['#0f172a', '#38bdf8', '#f472b6'],
  },
};

export interface TerminalThemeConfig {
  id: TerminalThemeId;
  name: string;
  description: string;
  theme: ITheme;
  swatches: [string, string, string, string, string];
}

export const TERMINAL_THEMES: Record<TerminalThemeId, TerminalThemeConfig> = {
  'macos-dark': {
    id: 'macos-dark',
    name: 'macOS Dark',
    description: 'Balanced dark terminal palette inspired by macOS Terminal & SF Mono',
    theme: {
      background: '#0d1117',
      foreground: '#e6edf3',
      cursor: '#38bdf8',
      cursorAccent: '#0d1117',
      selectionBackground: 'rgba(56, 189, 248, 0.28)',
      selectionForeground: '#ffffff',
      black: '#161b22',
      red: '#ff6b6b',
      green: '#4ade80',
      yellow: '#fbbf24',
      blue: '#60a5fa',
      magenta: '#c084fc',
      cyan: '#38bdf8',
      white: '#e6edf3',
      brightBlack: '#6e7681',
      brightRed: '#ff8787',
      brightGreen: '#6ee7b7',
      brightYellow: '#fde047',
      brightBlue: '#93c5fd',
      brightMagenta: '#d8b4fe',
      brightCyan: '#67e8f9',
      brightWhite: '#ffffff',
    },
    swatches: ['#0d1117', '#e6edf3', '#38bdf8', '#4ade80', '#ff6b6b'],
  },
  nord: {
    id: 'nord',
    name: 'Nord',
    description: 'Arctic, north-bluish clean and understated palette',
    theme: {
      background: '#2e3440',
      foreground: '#eceff4',
      cursor: '#88c0d0',
      cursorAccent: '#2e3440',
      selectionBackground: 'rgba(136, 192, 208, 0.26)',
      selectionForeground: '#eceff4',
      black: '#3b4252',
      red: '#bf616a',
      green: '#a3be8c',
      yellow: '#ebcb8b',
      blue: '#81a1c1',
      magenta: '#b48ead',
      cyan: '#88c0d0',
      white: '#e5e9f0',
      brightBlack: '#4c566a',
      brightRed: '#bf616a',
      brightGreen: '#a3be8c',
      brightYellow: '#ebcb8b',
      brightBlue: '#81a1c1',
      brightMagenta: '#b48ead',
      brightCyan: '#8fbcbb',
      brightWhite: '#eceff4',
    },
    swatches: ['#2e3440', '#eceff4', '#88c0d0', '#a3be8c', '#bf616a'],
  },
  dracula: {
    id: 'dracula',
    name: 'Dracula',
    description: 'Vibrant high-contrast purple, pink, and cyan dark theme',
    theme: {
      background: '#1e1f29',
      foreground: '#f8f8f2',
      cursor: '#ff79c6',
      cursorAccent: '#1e1f29',
      selectionBackground: 'rgba(189, 147, 249, 0.30)',
      selectionForeground: '#f8f8f2',
      black: '#21222c',
      red: '#ff5555',
      green: '#50fa7b',
      yellow: '#f1fa8c',
      blue: '#bd93f9',
      magenta: '#ff79c6',
      cyan: '#8be9fd',
      white: '#f8f8f2',
      brightBlack: '#6272a4',
      brightRed: '#ff6e6e',
      brightGreen: '#69ff94',
      brightYellow: '#ffffa5',
      brightBlue: '#d6acff',
      brightMagenta: '#ff92df',
      brightCyan: '#a4ffff',
      brightWhite: '#ffffff',
    },
    swatches: ['#1e1f29', '#f8f8f2', '#bd93f9', '#ff79c6', '#50fa7b'],
  },
  'solarized-dark': {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    description: 'Precision-engineered low-glare teal and amber palette',
    theme: {
      background: '#002b36',
      foreground: '#93a1a1',
      cursor: '#2aa198',
      cursorAccent: '#002b36',
      selectionBackground: 'rgba(42, 161, 152, 0.28)',
      selectionForeground: '#fdf6e3',
      black: '#073642',
      red: '#dc322f',
      green: '#859900',
      yellow: '#b58900',
      blue: '#268bd2',
      magenta: '#d33682',
      cyan: '#2aa198',
      white: '#eee8d5',
      brightBlack: '#586e75',
      brightRed: '#cb4b16',
      brightGreen: '#586e75',
      brightYellow: '#657b83',
      brightBlue: '#839496',
      brightMagenta: '#6c71c4',
      brightCyan: '#93a1a1',
      brightWhite: '#fdf6e3',
    },
    swatches: ['#002b36', '#93a1a1', '#2aa198', '#268bd2', '#b58900'],
  },
};

export interface AccentSwatch {
  name: string;
  color: string;
}

export const ACCENT_SWATCHES: AccentSwatch[] = [
  { name: 'Sky', color: '#38bdf8' },
  { name: 'Indigo', color: '#818cf8' },
  { name: 'Violet', color: '#a78bfa' },
  { name: 'Emerald', color: '#34d399' },
  { name: 'Cyan', color: '#22d3ee' },
  { name: 'Rose', color: '#fb7185' },
  { name: 'Amber', color: '#fbbf24' },
];

export const FONT_FAMILY_OPTIONS: { label: string; value: string }[] = [
  {
    label: 'JetBrains Mono',
    value: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
  },
  {
    label: 'Cascadia Code',
    value: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
  },
  {
    label: 'SF Mono / Menlo',
    value: '"SF Mono", Menlo, Monaco, Consolas, monospace',
  },
  {
    label: 'Fira Code',
    value: '"Fira Code", "JetBrains Mono", Consolas, monospace',
  },
  {
    label: 'Consolas',
    value: 'Consolas, "Courier New", monospace',
  },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  glassPreset: 'frosted-clear',
  blurIntensity: 24,
  glassOpacity: 0.72,
  accentColor: '#38bdf8',
  terminalTheme: 'macos-dark',
  fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
  fontSize: 13,
  cursorStyle: 'bar',
  showFolderTree: true,
  swapSplitSides: false,
};

function hexToRgbTuple(hex: string): string {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `${r}, ${g}, ${b}`;
    }
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `${r}, ${g}, ${b}`;
    }
  }
  return '56, 189, 248';
}

/**
 * Applies Liquid Glass CSS custom properties to `document.documentElement`.
 */
export function applyGlassThemeVars(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const preset = GLASS_PRESETS[settings.glassPreset] ?? GLASS_PRESETS['frosted-clear'];

  root.style.setProperty('--glass-blur', `${settings.blurIntensity}px`);
  root.style.setProperty('--glass-opacity', `${settings.glassOpacity}`);
  root.style.setProperty('--glass-surface-rgb', preset.surfaceTint);
  root.style.setProperty('--accent-color', settings.accentColor);
  root.style.setProperty('--accent-rgb', hexToRgbTuple(settings.accentColor));
  root.style.setProperty('--glass-bg-gradient', preset.bgGradient);
}
