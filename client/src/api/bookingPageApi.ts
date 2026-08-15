import {
  type Service,
  type MasterWithPrices,
  type AvailableSlot,
  type BookingCreateUpdatePayload,
  type BookingPaymentResponse,
  type FinalPriceCalculationResponse,
  type SetupIntentResponse,
  type PaymentIntentRequest,
  type PaymentMethodRequest,
  type PaymentStatusResponse,
  type StripeSettings,
  type LocationSettings,
} from '../components/types';
import { api } from './interceptor';
import { handleResponse, throwApiError } from './errorHandler';
import { normalizeLocationSettings } from './locationApi';

const BASE_URL = '/api';

export const fetchUserLocations = async (): Promise<LocationSettings[]> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/locations/active`);
  return handleResponse(response);
};

export const fetchPublicBookingServices = async (locationId: string): Promise<Service[]> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/bookingpage/services/${locationId}`);
  return handleResponse(response);
};

/** @deprecated Use fetchPublicBookingServices */
export const fetchServices = fetchPublicBookingServices;

export const fetchAvailableBarbers = async (
  serviceIds: number[],
  promoCode?: string,
  locationId?: string
): Promise<MasterWithPrices[]> => {
  if (!locationId) throw new Error('Location ID is required');

  const response = await api.fetchWithAuth(`${BASE_URL}/bookingpage/masters`, {
    method: 'POST',
    body: JSON.stringify({ serviceIds, promoCode: promoCode || '', locationId }),
  });
  return handleResponse(response);
};

export const fetchAvailableSlots = async (params: {
  masterId: number;
  serviceIds: number[];
  selectedDate: string;
  slotIntervalMinutes: number;
  locationId?: string;
}): Promise<AvailableSlot[]> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/bookingpage/slots`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data: any[] = await handleResponse(response);
  return data.map((slot) => ({
    ...slot,
    startTime: new Date(slot.startTime),
    endTime: new Date(slot.endTime),
  }));
};

export const calculateFinalPrice = async (
  masterId: number,
  serviceIds: number[],
  appointmentDateTime: string,
  bookingCreatedAt: string,
  promoCode?: string,
  locationId?: string
): Promise<FinalPriceCalculationResponse> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/bookingpage/calculate-final-price`, {
    method: 'POST',
    body: JSON.stringify({
      masterId,
      serviceIds,
      appointmentDateTime,
      bookingCreatedAt,
      promoCode: promoCode || '',
      locationId: locationId || '',
    }),
  });
  return handleResponse(response);
};

export const createBooking = async (bookingData: BookingCreateUpdatePayload): Promise<BookingPaymentResponse> => {
  const payload = {
    ...bookingData,
    clientId: bookingData.clientId && bookingData.clientId > 0 ? bookingData.clientId : null,
  };
  const response = await api.fetchWithAuth(`${BASE_URL}/bookingpage/create`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    await throwApiError(response, 'Error creating booking');
  }
  return response.json();
};

export const getStripeSettings = async (locationId: string): Promise<StripeSettings> => {
  const apiBase = api.getBaseURL();
  const response = await fetch(`${apiBase}${BASE_URL}/bookingpage/stripe-public/${locationId}`);
  return handleResponse(response);
};

export const createSetupIntent = async (request: PaymentIntentRequest): Promise<SetupIntentResponse> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/stripepayment/create-setup-intent`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    await throwApiError(response, 'Failed to create payment intent');
  }
  return response.json();
};

export const confirmPaymentAuthorization = async (
  bookingId: string
): Promise<{ success: boolean; message: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/stripepayment/confirm-authorization`, {
    method: 'POST',
    body: JSON.stringify({ bookingId }),
  });
  if (!response.ok) {
    await throwApiError(response, 'Failed to confirm payment authorization');
  }
  return response.json();
};

/** @deprecated Use confirmPaymentAuthorization */
export const attachPaymentMethod = confirmPaymentAuthorization;

export const getPaymentStatus = async (bookingId: string): Promise<PaymentStatusResponse> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/stripepayment/payment-status/${bookingId}`);
  return handleResponse(response);
};

export const cancelPaymentAuthorization = async (
  bookingId: string
): Promise<{ success: boolean; message: string }> => {
  const response = await api.fetchWithAuth(
    `${BASE_URL}/stripepayment/cancel-authorization/${bookingId}`,
    { method: 'POST' }
  );
  if (!response.ok) {
    await throwApiError(response, 'Failed to cancel payment authorization');
  }
  return response.json();
};

export const getBooking = async (id: string): Promise<{
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
}> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/bookingpage/booking/${id}`);
  return handleResponse(response);
};

export const getLocationBySlug = async (slug: string): Promise<LocationSettings> => {
  const apiBase = api.getBaseURL();
  const response = await fetch(
    `${apiBase}/api/bookingpage/location-by-slug/${encodeURIComponent(slug)}`
  );
  if (!response.ok) {
    if (response.status === 404) throw new Error(`Location with slug "${slug}" not found`);
    throw new Error(await response.text().catch(() => 'Failed to load location'));
  }
  const data = await response.json();
  return normalizeLocationSettings(data);
};

export const fetchBusinessLocations = async (
  businessSlug: string
): Promise<{ bookingSlug: string; bookingButtonColor?: string | null; bookingFont?: string | null; locations: LocationSettings[] } | null> => {
  const apiBase = api.getBaseURL();
  const response = await fetch(
    `${apiBase}/api/bookingpage/business-by-slug/${encodeURIComponent(businessSlug)}`
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(await response.text().catch(() => 'Failed to load locations'));
  }
  const data = await response.json();
  const locations = Array.isArray(data?.locations) ? data.locations : [];
  return {
    bookingSlug: data.bookingSlug || businessSlug,
    bookingButtonColor: data.bookingButtonColor ?? null,
    bookingFont: data.bookingFont ?? null,
    locations: locations.map((item: unknown) => normalizeLocationSettings(item)),
  };
};

export const getBusinessLocationBySlug = async (
  businessSlug: string,
  locationSlug: string
): Promise<LocationSettings> => {
  const apiBase = api.getBaseURL();
  const response = await fetch(
    `${apiBase}/api/bookingpage/business-by-slug/${encodeURIComponent(businessSlug)}/location/${encodeURIComponent(locationSlug)}`
  );
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`Location "${locationSlug}" not found for this business`);
    }
    throw new Error(await response.text().catch(() => 'Failed to load location'));
  }
  const data = await response.json();
  return normalizeLocationSettings(data);
};
