using server.Utils;
using Xunit;

namespace server.Tests;

public class StripeKeyHelperTests
{
    [Theory]
    [InlineData("pk_test_abc", null, true)]
    [InlineData("pk_live_abc", null, false)]
    [InlineData(null, "sk_test_abc", true)]
    [InlineData(null, "sk_live_abc", false)]
    [InlineData("pk_live_abc", "sk_test_abc", false)]
    [InlineData("pk_test_abc", "sk_live_abc", false)]
    [InlineData("", "", true)]
    public void DetectIsTestMode_UsesKeyPrefix(string? publishableKey, string? secretKey, bool expected)
    {
        Assert.Equal(expected, StripeKeyHelper.DetectIsTestMode(publishableKey, secretKey));
    }
}
