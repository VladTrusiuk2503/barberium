namespace server.Utils;

public static class StripeKeyHelper
{
    public static bool DetectIsTestMode(string? publishableKey, string? secretKey = null)
    {
        if (IsLiveKey(publishableKey) || IsLiveKey(secretKey))
            return false;

        if (IsTestKey(publishableKey) || IsTestKey(secretKey))
            return true;

        return true;
    }

    public static bool IsTestKey(string? key)
    {
        if (string.IsNullOrWhiteSpace(key))
            return false;

        var trimmed = key.Trim();
        return trimmed.StartsWith("pk_test_", StringComparison.OrdinalIgnoreCase)
            || trimmed.StartsWith("sk_test_", StringComparison.OrdinalIgnoreCase);
    }

    public static bool IsLiveKey(string? key)
    {
        if (string.IsNullOrWhiteSpace(key))
            return false;

        var trimmed = key.Trim();
        return trimmed.StartsWith("pk_live_", StringComparison.OrdinalIgnoreCase)
            || trimmed.StartsWith("sk_live_", StringComparison.OrdinalIgnoreCase);
    }
}
