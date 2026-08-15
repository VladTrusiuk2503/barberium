export type BookingFontId = 'classic' | 'clean' | 'heritage' | 'urban' | 'refined' | 'minimal';

export const DEFAULT_BOOKING_FONT_ID: BookingFontId = 'classic';

export type BookingFontPreset = {
  id: BookingFontId;
  label: string;
  bodyFamily: string;
  displayFamily: string;
  googleFontsHref: string;
  previewTitle: string;
  previewBody: string;
};

const GOOGLE_FONTS_BASE = 'https://fonts.googleapis.com/css2';

export const BOOKING_FONT_PRESETS: BookingFontPreset[] = [
  {
    id: 'classic',
    label: 'Classic',
    bodyFamily: "'DM Sans', system-ui, sans-serif",
    displayFamily: "'Playfair Display', Georgia, serif",
    googleFontsHref: `${GOOGLE_FONTS_BASE}?family=DM+Sans:opsz,wght@9..40,400;500;600;700&family=Playfair+Display:wght@400;600;700&display=swap`,
    previewTitle: 'Book your visit',
    previewBody: 'Choose a service and time that works for you.',
  },
  {
    id: 'clean',
    label: 'Clean',
    bodyFamily: "'Inter', system-ui, sans-serif",
    displayFamily: "'Inter', system-ui, sans-serif",
    googleFontsHref: `${GOOGLE_FONTS_BASE}?family=Inter:wght@400;500;600;700&display=swap`,
    previewTitle: 'Book your visit',
    previewBody: 'Choose a service and time that works for you.',
  },
  {
    id: 'heritage',
    label: 'Heritage',
    bodyFamily: "'Source Sans 3', system-ui, sans-serif",
    displayFamily: "'Libre Baskerville', Georgia, serif",
    googleFontsHref: `${GOOGLE_FONTS_BASE}?family=Libre+Baskerville:wght@400;700&family=Source+Sans+3:wght@400;500;600;700&display=swap`,
    previewTitle: 'Book your visit',
    previewBody: 'Choose a service and time that works for you.',
  },
  {
    id: 'urban',
    label: 'Urban',
    bodyFamily: "'Open Sans', system-ui, sans-serif",
    displayFamily: "'Oswald', system-ui, sans-serif",
    googleFontsHref: `${GOOGLE_FONTS_BASE}?family=Oswald:wght@400;500;600;700&family=Open+Sans:wght@400;500;600;700&display=swap`,
    previewTitle: 'Book your visit',
    previewBody: 'Choose a service and time that works for you.',
  },
  {
    id: 'refined',
    label: 'Refined',
    bodyFamily: "'Lato', system-ui, sans-serif",
    displayFamily: "'Cormorant Garamond', Georgia, serif",
    googleFontsHref: `${GOOGLE_FONTS_BASE}?family=Cormorant+Garamond:wght@400;600;700&family=Lato:wght@400;700&display=swap`,
    previewTitle: 'Book your visit',
    previewBody: 'Choose a service and time that works for you.',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    bodyFamily: "'Manrope', system-ui, sans-serif",
    displayFamily: "'Manrope', system-ui, sans-serif",
    googleFontsHref: `${GOOGLE_FONTS_BASE}?family=Manrope:wght@400;500;600;700&display=swap`,
    previewTitle: 'Book your visit',
    previewBody: 'Choose a service and time that works for you.',
  },
];

const PRESET_BY_ID = new Map(BOOKING_FONT_PRESETS.map((preset) => [preset.id, preset]));

export const isBookingFontId = (value: string | null | undefined): value is BookingFontId =>
  !!value && PRESET_BY_ID.has(value as BookingFontId);

export const normalizeBookingFontId = (
  value: string | null | undefined
): BookingFontId | null => {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  if (!isBookingFontId(trimmed)) return null;
  return trimmed === DEFAULT_BOOKING_FONT_ID ? null : trimmed;
};

export const getBookingFontPreset = (
  value: string | null | undefined
): BookingFontPreset => {
  const normalized = value?.trim().toLowerCase();
  if (isBookingFontId(normalized)) {
    return PRESET_BY_ID.get(normalized)!;
  }
  return PRESET_BY_ID.get(DEFAULT_BOOKING_FONT_ID)!;
};

export const resolveBookingFontId = (
  value: string | null | undefined
): BookingFontId => getBookingFontPreset(value).id;

const loadedFontLinks = new Set<string>();

export const ensureBookingFontLoaded = (fontId: string | null | undefined): void => {
  const preset = getBookingFontPreset(fontId);
  if (loadedFontLinks.has(preset.id)) return;

  const linkId = `booking-font-${preset.id}`;
  if (document.getElementById(linkId)) {
    loadedFontLinks.add(preset.id);
    return;
  }

  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = preset.googleFontsHref;
  document.head.appendChild(link);
  loadedFontLinks.add(preset.id);
};

export const ensureAllBookingFontsLoaded = (): void => {
  BOOKING_FONT_PRESETS.forEach((preset) => ensureBookingFontLoaded(preset.id));
};
