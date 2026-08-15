import type { SidebarData } from '../components/types';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';

const BASE_URL = '/api/sidebar';

const DEFAULT_SIDEBAR: SidebarData = {
  logoUrl: '/default-logo.svg',
  locations: [],
  bookingButtonColor: null,
  bookingFont: null,
};

export const fetchSidebarData = async (): Promise<SidebarData> => {
  try {
    const response = await api.fetchWithAuth(`${BASE_URL}/data`, {
      headers: { Accept: 'application/json' },
    });
    const data = await handleResponse<any>(response);
    return {
      logoUrl: data.logoUrl ?? data.LogoUrl ?? '/default-logo.svg',
      bookingSlug: data.bookingSlug ?? data.BookingSlug,
      bookingButtonColor: data.bookingButtonColor ?? data.BookingButtonColor ?? null,
      bookingFont: data.bookingFont ?? data.BookingFont ?? null,
      locations: (Array.isArray(data.locations) ? data.locations : data.Locations ?? []).map(
        (loc: any) => ({
          id: String(loc.id ?? loc.Id ?? ''),
          name: loc.name ?? loc.Name ?? '',
          address: loc.address ?? loc.Address ?? '',
          isCurrent: Boolean(loc.isCurrent ?? loc.IsCurrent),
          slug: loc.slug ?? loc.Slug,
          phone: loc.phone ?? loc.Phone,
          email: loc.email ?? loc.Email,
          logoUrl: loc.logoUrl ?? loc.LogoUrl ?? undefined,
        })
      ),
    };
  } catch (error) {
    console.warn('Sidebar data unavailable, using defaults:', error);
    return DEFAULT_SIDEBAR;
  }
};

/** Sidebar logo is derived from the current location; no dedicated update endpoint. */
export const updateSidebarSettings = async (_settings: unknown): Promise<SidebarData> => {
  return fetchSidebarData();
};

export const updateBookingButtonColor = async (
  bookingButtonColor: string | null
): Promise<SidebarData> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/booking-button-color`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bookingButtonColor }),
  });
  return handleResponse<SidebarData>(response);
};

export const updateBookingFont = async (
  bookingFont: string | null
): Promise<SidebarData> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/booking-font`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bookingFont }),
  });
  return handleResponse<SidebarData>(response);
};
