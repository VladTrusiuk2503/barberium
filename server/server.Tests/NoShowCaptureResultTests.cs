using server.Models;
using Xunit;

namespace server.Tests;

public class NoShowCaptureResultTests
{
    [Fact]
    public void ChargedAmount_SetsExpectedFlags()
    {
        var result = NoShowCaptureResult.ChargedAmount(25m);

        Assert.True(result.Charged);
        Assert.False(result.Skipped);
        Assert.Equal(25m, result.Amount);
    }

    [Fact]
    public void SkippedNoPayment_SetsSkippedFlag()
    {
        var result = NoShowCaptureResult.SkippedNoPayment("No card");

        Assert.False(result.Charged);
        Assert.True(result.Skipped);
        Assert.Equal("No card", result.Message);
    }
}
