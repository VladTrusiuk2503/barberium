export interface StoredCustomerDetails {
  name: string;
  phone: string;
  email: string;
  promoCode?: string;
}

const STORAGE_KEY_PREFIX = 'onlineBookingCustomer';

export function getOnlineBookingStorageKey(
  businessSlug?: string,
  locationId?: string,
  locationSlug?: string
): string {
  return `${STORAGE_KEY_PREFIX}:${businessSlug || 'default'}:${locationSlug || ''}:${locationId || ''}`;
}

export function loadStoredCustomerDetails(key: string): StoredCustomerDetails | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCustomerDetails;
    if (!parsed?.name && !parsed?.phone && !parsed?.email && !parsed?.promoCode) return null;
    return {
      name: parsed.name ?? '',
      phone: parsed.phone ?? '',
      email: parsed.email ?? '',
      promoCode: parsed.promoCode ?? '',
    };
  } catch {
    return null;
  }
}

export function saveStoredCustomerDetails(key: string, details: StoredCustomerDetails): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        name: details.name.trim(),
        phone: details.phone.trim(),
        email: details.email.trim(),
        promoCode: (details.promoCode ?? '').trim(),
      })
    );
  } catch {
    // ignore quota / private mode errors
  }
}

/** Canonical US-style format used by admin schedule bookings. */
export function formatPhoneForBooking(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6, 10)}`;
  }
  if (cleaned.length === 11 && cleaned[0] === '1') {
    return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7, 11)}`;
  }
  return phone.trim();
}
