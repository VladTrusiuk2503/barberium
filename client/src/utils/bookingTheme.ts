import type { CSSProperties } from 'react';
import { getBookingFontPreset } from './bookingFonts';

export const DEFAULT_BOOKING_BUTTON_COLOR = '#1A1A2E';

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export const normalizeHexColor = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!HEX_COLOR_PATTERN.test(trimmed)) return null;
  return trimmed.toUpperCase();
};

const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const normalized = hex.replace('#', '');
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
};

const rgbToHex = (r: number, g: number, b: number): string =>
  `#${[r, g, b]
    .map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

export const darkenHex = (hex: string, amount = 0.08): string => {
  const { r, g, b } = hexToRgb(hex);
  const factor = 1 - amount;
  return rgbToHex(r * factor, g * factor, b * factor);
};

export const getContrastText = (hex: string): string => {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#1A1A18' : '#FFFFFF';
};

export const buildBookingThemeStyle = (
  color: string | null | undefined,
  fontId?: string | null
): CSSProperties => {
  const accent = normalizeHexColor(color) ?? DEFAULT_BOOKING_BUTTON_COLOR;
  const rgb = hexToRgb(accent);
  const fontPreset = getBookingFontPreset(fontId);

  return {
    '--accent': accent,
    '--accent-hover': darkenHex(accent),
    '--accent-light': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`,
    '--on-accent': getContrastText(accent),
    '--font': fontPreset.bodyFamily,
    '--font-display': fontPreset.displayFamily,
  } as CSSProperties;
};
