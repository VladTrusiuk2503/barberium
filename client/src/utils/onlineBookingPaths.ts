export const buildOnlineBookingPath = (
  bookingSlug?: string,
  locationSlug?: string
): string | null => {
  if (!bookingSlug) return null;
  if (locationSlug) return `/online-booking/${bookingSlug}/${locationSlug}`;
  return `/online-booking/${bookingSlug}`;
};

export const buildOnlineBookingUrl = (
  bookingSlug?: string,
  locationSlug?: string
): string | null => {
  const path = buildOnlineBookingPath(bookingSlug, locationSlug);
  if (!path) return null;
  return `${window.location.origin}${path}`;
};
