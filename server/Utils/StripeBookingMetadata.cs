namespace server.Utils;

public static class StripeBookingMetadata
{
    public const string BookingIdKey = "booking_id";

    public static bool TryGetBookingId(IReadOnlyDictionary<string, string>? metadata, out Guid bookingId)
    {
        bookingId = default;
        if (metadata == null || !metadata.TryGetValue(BookingIdKey, out var raw) || string.IsNullOrWhiteSpace(raw))
            return false;

        return Guid.TryParse(raw, out bookingId);
    }
}
