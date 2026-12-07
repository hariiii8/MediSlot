/**
 * MediSlot Design System Tokens
 * Brand personality: Premium, Trustworthy, Warm, Modern, Reassuring, Professional.
 * Visual rule: Frosted Glass UI System across light (Warm Ivory/Butter) and dark (Deep Cocoa/Espresso).
 */

export const BRAND_PALETTE = {
  paleButter: '#FFF6D9',
  butterYellow: '#F8E7A2',
  softPeach: '#F5C5A9',
  apricotOrange: '#EDA477',
  warmIvory: '#FFFAF0',
  warmEspresso: '#594638',
} as const;

export const DARK_COCOA_PALETTE = {
  cocoaVoid: '#16100C',
  cocoaBase: '#1E1510',
  espressoSurface: '#2A1E17',
  espressoElevated: '#36271E',
  amberGlow: '#F8E7A2',
  peachAccent: '#EDA477',
  ivoryText: '#FFF8EC',
  mutedCreamText: '#D7C4B4',
} as const;

export const SEMANTIC_COLORS = {
  light: {
    canvas: BRAND_PALETTE.warmIvory,
    canvasAccent: BRAND_PALETTE.paleButter,
    textPrimary: BRAND_PALETTE.warmEspresso,
    textSecondary: '#7A6353',
    accentPrimary: BRAND_PALETTE.apricotOrange,
    accentSecondary: BRAND_PALETTE.butterYellow,
    success: '#2E7D5B',
    warning: '#C87D28',
    danger: '#C2463D',
    info: '#4C6E8A',
  },
  dark: {
    canvas: DARK_COCOA_PALETTE.cocoaVoid,
    canvasAccent: DARK_COCOA_PALETTE.cocoaBase,
    textPrimary: DARK_COCOA_PALETTE.ivoryText,
    textSecondary: DARK_COCOA_PALETTE.mutedCreamText,
    accentPrimary: DARK_COCOA_PALETTE.peachAccent,
    accentSecondary: DARK_COCOA_PALETTE.amberGlow,
    success: '#58B98D',
    warning: '#F0AF56',
    danger: '#E8736A',
    info: '#7FA8C9',
  },
} as const;

export interface FrostedGlassSurfaceToken {
  readonly background: string;
  readonly backdropBlurPx: number;
  readonly rimBorder: string;
  readonly topSpecularHighlight: string;
  readonly shadow: string;
  readonly borderRadiusPx: number;
}

export const FROSTED_GLASS_SURFACES = {
  light: {
    navigation: {
      background: 'rgba(255, 250, 240, 0.72)',
      backdropBlurPx: 20,
      rimBorder: 'rgba(237, 164, 119, 0.28)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.85)',
      shadow: '0 8px 30px rgba(89, 70, 56, 0.08)',
      borderRadiusPx: 20,
    },
    card: {
      background: 'rgba(255, 246, 217, 0.56)',
      backdropBlurPx: 16,
      rimBorder: 'rgba(255, 255, 255, 0.65)',
      topSpecularHighlight: 'inset 0 1px 1px rgba(255, 255, 255, 0.9)',
      shadow: '0 12px 32px rgba(89, 70, 56, 0.09), 0 2px 6px rgba(89, 70, 56, 0.05)',
      borderRadiusPx: 20,
    },
    elevatedDialog: {
      background: 'rgba(255, 250, 240, 0.86)',
      backdropBlurPx: 28,
      rimBorder: 'rgba(245, 197, 169, 0.55)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.95)',
      shadow: '0 24px 60px rgba(89, 70, 56, 0.18)',
      borderRadiusPx: 24,
    },
    pillControl: {
      background: 'rgba(248, 231, 162, 0.45)',
      backdropBlurPx: 12,
      rimBorder: 'rgba(237, 164, 119, 0.4)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.75)',
      shadow: '0 4px 14px rgba(89, 70, 56, 0.08)',
      borderRadiusPx: 9999,
    },
  },
  dark: {
    navigation: {
      background: 'rgba(30, 21, 16, 0.74)',
      backdropBlurPx: 22,
      rimBorder: 'rgba(248, 231, 162, 0.16)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 246, 217, 0.14)',
      shadow: '0 10px 32px rgba(0, 0, 0, 0.45)',
      borderRadiusPx: 20,
    },
    card: {
      background: 'rgba(42, 30, 23, 0.62)',
      backdropBlurPx: 18,
      rimBorder: 'rgba(245, 197, 169, 0.18)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 246, 217, 0.12)',
      shadow: '0 14px 36px rgba(0, 0, 0, 0.4)',
      borderRadiusPx: 20,
    },
    elevatedDialog: {
      background: 'rgba(54, 39, 30, 0.88)',
      backdropBlurPx: 28,
      rimBorder: 'rgba(237, 164, 119, 0.32)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 246, 217, 0.18)',
      shadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
      borderRadiusPx: 24,
    },
    pillControl: {
      background: 'rgba(237, 164, 119, 0.18)',
      backdropBlurPx: 12,
      rimBorder: 'rgba(248, 231, 162, 0.28)',
      topSpecularHighlight: 'inset 0 1px 0 rgba(255, 246, 217, 0.16)',
      shadow: '0 6px 18px rgba(0, 0, 0, 0.35)',
      borderRadiusPx: 9999,
    },
  },
} as const satisfies Record<'light' | 'dark', Record<string, FrostedGlassSurfaceToken>>;

export const ICON_SYSTEM_SPECS = {
  baseGridPx: 24,
  readableSizesPx: [16, 20, 24, 32, 40, 48] as const,
  strokeWeightPx: 1.75,
  format: 'SVG',
  states: [
    'default',
    'active',
    'selected',
    'disabled',
    'hover',
    'pressed',
    'notification',
  ] as const,
} as const;

export const TYPOGRAPHY_SCALE = {
  fontFamilySans:
    "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontFamilyMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;
