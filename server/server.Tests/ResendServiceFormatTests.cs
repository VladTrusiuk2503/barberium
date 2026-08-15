using server.Services;
using Xunit;

namespace server.Tests;

public class ResendServiceFormatTests
{
    [Fact]
    public void FormatFromAddress_WithoutDisplayName_ReturnsEmailOnly()
    {
        var result = ResendService.FormatFromAddress(null, "appointments@reminder.barberium.app");
        Assert.Equal("appointments@reminder.barberium.app", result);
    }

    [Fact]
    public void FormatFromAddress_WithDisplayName_FormatsRFC5322()
    {
        var result = ResendService.FormatFromAddress("Vivien Studio", "appointments@reminder.barberium.app");
        Assert.Equal("Vivien Studio <appointments@reminder.barberium.app>", result);
    }

    [Fact]
    public void FormatFromAddress_WithQuotesInName_EscapesName()
    {
        var result = ResendService.FormatFromAddress("Shop \"Best\"", "test@example.com");
        Assert.Equal("\"Shop \\\"Best\\\"\" <test@example.com>", result);
    }

    [Fact]
    public void FormatFromAddress_LongName_TruncatesTo78Characters()
    {
        var longName = new string('A', 100);
        var result = ResendService.FormatFromAddress(longName, "test@example.com");

        var namePart = result.Split('<')[0].Trim();
        Assert.True(namePart.Length <= 78);
    }

    [Fact]
    public void FormatFromAddress_WhitespaceOnlyName_ReturnsEmailOnly()
    {
        var result = ResendService.FormatFromAddress("   ", "test@example.com");
        Assert.Equal("test@example.com", result);
    }
}
