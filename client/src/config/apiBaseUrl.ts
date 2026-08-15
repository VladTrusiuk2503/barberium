const PRODUCTION_API_ORIGIN = 'https://api.barberium.app';

const BARBERIUM_HOSTS = new Set(['barberium.app', 'www.barberium.app']);

const UPLOADS_PATH_MARKER = '/uploads/';

const PLACEHOLDER_MEDIA_PATHS = new Set([
  '/default-avatar.svg',
  '/default-logo.svg',
  'default-avatar.svg',
  'default-logo.svg',
]);

/** Bundled placeholders in client/public — must exist in production build */
export const DEFAULT_AVATAR_PATH = '/default-avatar.svg';
export const DEFAULT_LOGO_PATH = '/default-logo.svg';

export function getApiBaseUrl(): string {
  const hostname = window.location.hostname;

  if (BARBERIUM_HOSTS.has(hostname)) {
    return PRODUCTION_API_ORIGIN;
  }

  const fromEnv = import.meta.env.VITE_API_URL?.trim().replace(/\/$/, '');
  if (fromEnv) {
    return fromEnv;
  }

  return window.location.origin;
}

/** Origin of the admin SPA (default avatars, /images/, etc.). */
export function getAppBaseUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return getApiBaseUrl();
}

export function isPlaceholderMediaPath(path: string | undefined | null): boolean {
  if (!path?.trim()) return true;

  const trimmed = path.trim();
  if (PLACEHOLDER_MEDIA_PATHS.has(trimmed)) return true;

  return trimmed.includes('default-avatar') || trimmed.includes('default-logo');
}

function isUserUploadPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.includes(UPLOADS_PATH_MARKER) || lower.startsWith('uploads/');
}

function extractUploadPath(path: string): string {
  const idx = path.toLowerCase().indexOf(UPLOADS_PATH_MARKER);
  if (idx >= 0) {
    return path.substring(idx);
  }
  return path.startsWith('/') ? path : `/${path}`;
}

/** Normalize stored DB/API value to a relative uploads path or null. */
export function normalizeStoredMediaPath(path: string | undefined | null): string | null {
  if (isPlaceholderMediaPath(path)) {
    return null;
  }

  const trimmed = path!.trim();

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return null;
  }

  if (isUserUploadPath(trimmed)) {
    return extractUploadPath(trimmed);
  }

  return null;
}

export function resolveUploadUrl(path: string | undefined | null): string | null {
  if (!path || path.trim() === '') {
    return null;
  }

  const trimmed = path.trim();

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  if (isPlaceholderMediaPath(trimmed)) {
    return null;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (isUserUploadPath(trimmed)) {
      return `${getApiBaseUrl()}${extractUploadPath(trimmed)}`;
    }
    return trimmed;
  }

  if (isUserUploadPath(trimmed)) {
    const uploadPath = extractUploadPath(trimmed);
    return `${getApiBaseUrl()}${uploadPath}`;
  }

  const appBase = getAppBaseUrl();
  if (trimmed.startsWith('/')) {
    return `${appBase}${trimmed}`;
  }
  return `${appBase}/${trimmed}`;
}

/** Absolute URL for avatars, logos, QR images, etc. */
export function resolveMediaUrl(
  path: string | undefined | null,
  fallback: string = DEFAULT_AVATAR_PATH
): string {
  return resolveUploadUrl(path) ?? fallback;
}

/** Persist only relative uploads path in API payloads. */
export function toStoredMediaPath(path: string | undefined | null): string {
  return normalizeStoredMediaPath(path) ?? '';
}
