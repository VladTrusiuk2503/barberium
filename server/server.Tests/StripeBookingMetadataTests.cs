using server.Utils;
using Xunit;

namespace server.Tests;

public class StripeBookingMetadataTests
{
    [Fact]
    public void TryGetBookingId_ParsesGuidValue()
    {
        var bookingId = Guid.NewGuid();
        var metadata = new Dictionary<string, string>
        {
            [StripeBookingMetadata.BookingIdKey] = bookingId.ToString()
        };

        var parsed = StripeBookingMetadata.TryGetBookingId(metadata, out var result);

        Assert.True(parsed);
        Assert.Equal(bookingId, result);
    }

    [Fact]
    public void TryGetBookingId_RejectsIntegerLegacyValue()
    {
        var metadata = new Dictionary<string, string>
        {
            [StripeBookingMetadata.BookingIdKey] = "42"
        };

        Assert.False(StripeBookingMetadata.TryGetBookingId(metadata, out _));
    }

    [Fact]
    public void TryGetBookingId_ReturnsFalseWhenMissing()
    {
        Assert.False(StripeBookingMetadata.TryGetBookingId(null, out _));
        Assert.False(StripeBookingMetadata.TryGetBookingId(new Dictionary<string, string>(), out _));
    }
}
