namespace server.Utils;

public static class PhoneNumberHelper
{
    public const string ImportNoPhonePrefix = "NP:";

    public static string GetDigitsOnly(string? phone) =>
        string.IsNullOrWhiteSpace(phone)
            ? string.Empty
            : new string(phone.Where(char.IsDigit).ToArray());

    /// <summary>Last 10 digits for US numbers; full digit string otherwise.</summary>
    public static string GetComparableKey(string? phone)
    {
        var digits = GetDigitsOnly(phone);
        if (digits.Length >= 10)
            return digits[^10..];
        return digits;
    }

    public static bool AreEquivalent(string? a, string? b)
    {
        var keyA = GetComparableKey(a);
        var keyB = GetComparableKey(b);
        return !string.IsNullOrEmpty(keyA) && keyA == keyB;
    }

    public static string NormalizeForStorage(string? phone)
    {
        if (IsImportNoPhonePlaceholder(phone))
            return phone!.Trim();

        var digits = GetDigitsOnly(phone);
        if (digits.Length == 10)
            return $"({digits[..3]}) {digits[3..6]}-{digits[6..10]}";
        if (digits.Length == 11 && digits[0] == '1')
            return $"+1 ({digits[1..4]}) {digits[4..7]}-{digits[7..11]}";
        return phone?.Trim() ?? string.Empty;
    }

    public static bool IsImportNoPhonePlaceholder(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone))
            return false;

        if (phone.StartsWith(ImportNoPhonePrefix, StringComparison.Ordinal))
            return true;

        var digits = GetDigitsOnly(phone);
        return digits.Length == 10 && digits.StartsWith("000000", StringComparison.Ordinal);
    }

    public static string CreateImportNoPhonePlaceholder() =>
        $"{ImportNoPhonePrefix}{Guid.NewGuid():N}"[..15];
}
