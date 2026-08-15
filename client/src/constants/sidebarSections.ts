import type { SidebarSection } from '../components/types';

export const ONLINE_BOOKING_HUB_PATH = '/online-booking-page';
export const DEFAULT_ADMIN_HOME_PATH = '/schedule';

/** Where to send a user right after claim/onboarding signup. */
export function getPostOnboardingPath(): string {
  return ONLINE_BOOKING_HUB_PATH;
}

/** Home for an already-authenticated admin (login bounce, `/`, etc.). */
export function getAuthenticatedHomePath(): string {
  if (sessionStorage.getItem('onboardingJustCompleted') === 'true') {
    return getPostOnboardingPath();
  }
  return DEFAULT_ADMIN_HOME_PATH;
}

export function clearOnboardingJustCompleted(): void {
  sessionStorage.removeItem('onboardingJustCompleted');
}

export const getSidebarSections = (): SidebarSection[] => [
    { name: 'Calendar', path: '/schedule', icon: '📅' },
    { name: 'Barbers', path: '/masters', icon: '✂️' },
    
    { name: 'Services', path: '/services', icon: '💈' },
    { name: 'Discounts', path: '/discounts', icon: '🏷️' },
    { name: 'Notifications', path: '/notifications', icon: '🔔' },
    { name: 'Clients', path: '/clients', icon: '👤' },
    { name: 'Statistics', path: '/reports', icon: '📊' },
    { name: 'Barber app', path: '/masters-qr', icon: '📱' },
    { name: 'Online booking page', path: ONLINE_BOOKING_HUB_PATH, icon: '🌐' },
];

export const getSettingsSection = (slug?: string): SidebarSection => ({
    name: 'Settings',
    path: '/settings/',
    icon: '⚙️'
});