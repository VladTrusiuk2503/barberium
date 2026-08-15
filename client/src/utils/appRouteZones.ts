export type AppRouteZone =
  | 'static-public'
  | 'booking'
  | 'master'
  | 'email-public'
  | 'admin-auth'
  | 'admin-app';

const STATIC_PUBLIC_ROUTES = [
  '/',
  '/home',
  '/terms',
  '/privacy',
  '/refund',
  '/pricing',
  '/instruction',
  '/features',
  '/alternatives',
] as const;

const ADMIN_AUTH_ROUTES = [
  '/login',
  '/onboarding',
  '/forgot-password',
  '/reset-password',
] as const;

const CLAIM_ROUTE_PREFIX = '/claim/';

const BOOKING_ROUTE_PREFIXES = ['/online-booking/', '/booking-widget/'] as const;

const EMAIL_PUBLIC_ROUTES = ['/email-preferences', '/notifications/optout'] as const;

export function isStaticPublicRoute(pathname: string = window.location.pathname): boolean {
  const path = normalizePath(pathname);
  return STATIC_PUBLIC_ROUTES.some((route) => path === route || path.startsWith(`${route}/`));
}

export function isBookingRoute(pathname: string = window.location.pathname): boolean {
  return BOOKING_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isMasterZoneRoute(pathname: string = window.location.pathname): boolean {
  return pathname.startsWith('/master') || pathname.startsWith('/qr-login/');
}

export function isAdminAuthRoute(pathname: string = window.location.pathname): boolean {
  const path = normalizePath(pathname);
  return ADMIN_AUTH_ROUTES.includes(path as (typeof ADMIN_AUTH_ROUTES)[number]);
}

export function isClaimRoute(pathname: string = window.location.pathname): boolean {
  return pathname.startsWith(CLAIM_ROUTE_PREFIX);
}

export function isEmailPublicRoute(pathname: string = window.location.pathname): boolean {
  const path = normalizePath(pathname);
  return EMAIL_PUBLIC_ROUTES.some((route) => path === route || path.startsWith(`${route}/`));
}

export function getAppRouteZone(pathname: string = window.location.pathname): AppRouteZone {
  if (isStaticPublicRoute(pathname)) return 'static-public';
  if (isBookingRoute(pathname)) return 'booking';
  if (isMasterZoneRoute(pathname)) return 'master';
  if (isEmailPublicRoute(pathname)) return 'email-public';
  if (isClaimRoute(pathname) || isAdminAuthRoute(pathname)) return 'admin-auth';
  return 'admin-app';
}

/** Routes that must not initialize the admin session or send admin tokens. */
export function isPublicAppRoute(pathname: string = window.location.pathname): boolean {
  const zone = getAppRouteZone(pathname);
  return (
    zone === 'static-public' ||
    zone === 'booking' ||
    zone === 'email-public' ||
    zone === 'admin-auth'
  );
}

export function isUnauthenticatedFriendlyRoute(
  pathname: string = window.location.pathname
): boolean {
  return isPublicAppRoute(pathname) || isMasterZoneRoute(pathname);
}

export function shouldUseAnonymousApi(pathname: string = window.location.pathname): boolean {
  return isBookingRoute(pathname) || isEmailPublicRoute(pathname);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const isiOSStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isStandalone || isiOSStandalone;
}

export function hasAdminSession(): boolean {
  return !!(localStorage.getItem('accessToken') && localStorage.getItem('username'));
}

export function hasMasterSession(): boolean {
  return !!localStorage.getItem('masterToken');
}

function normalizePath(pathname: string): string {
  if (!pathname) return '/';
  const withoutTrailing = pathname.replace(/\/+$/, '');
  return withoutTrailing || '/';
}
