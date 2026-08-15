using Microsoft.Extensions.Logging.Abstractions;
using server.Services;
using Xunit;

namespace server.Tests;

public class TimeZoneValidationTests
{
    public static IEnumerable<object[]> AmericanTimeZones =>
    [
        ["America/New_York"],
        ["America/Chicago"],
        ["America/Denver"],
        ["America/Los_Angeles"],
        ["America/Anchorage"],
        ["Pacific/Honolulu"],
        ["America/Phoenix"],
        ["America/Detroit"],
        ["America/Indiana/Indianapolis"],
        ["America/Juneau"],
        ["America/Boise"],
    ];

    [Theory]
    [MemberData(nameof(AmericanTimeZones))]
    public void AmericanTimeZone_IsValidAndConverts(string timeZoneId)
    {
        var helper = new TimeZoneHelper(NullLogger<TimeZoneHelper>.Instance);

        Assert.True(helper.IsValidTimeZone(timeZoneId));

        var local = helper.ConvertToLocationTime(new DateTime(2026, 6, 11, 12, 0, 0, DateTimeKind.Utc), timeZoneId);
        Assert.Equal(2026, local.Year);
        Assert.InRange(local.Month, 1, 12);
        Assert.InRange(local.Day, 1, 31);
    }

    [Fact]
    public void LegacyAmericaHonolulu_IsInvalidOnServer()
    {
        var helper = new TimeZoneHelper(NullLogger<TimeZoneHelper>.Instance);
        Assert.False(helper.IsValidTimeZone("America/Honolulu"));
    }
}
