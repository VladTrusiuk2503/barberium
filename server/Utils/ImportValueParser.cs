using System.Globalization;

namespace server.Utils;

public static class ImportValueParser
{
    /// <summary>
    /// Cleans phone values that Excel often corrupts (scientific notation, trailing .0, text prefixes).
    /// </summary>
    public static string SanitizePhoneForImport(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return string.Empty;

        var trimmed = raw.Trim().TrimStart('\'', '"');

        if (trimmed.Contains('E', StringComparison.OrdinalIgnoreCase) &&
            double.TryParse(trimmed, NumberStyles.Float, CultureInfo.InvariantCulture, out var scientific))
        {
            return ((long)Math.Round(scientific)).ToString(CultureInfo.InvariantCulture);
        }

        if (trimmed.EndsWith(".0", StringComparison.Ordinal) &&
            long.TryParse(trimmed[..^2], NumberStyles.Integer, CultureInfo.InvariantCulture, out _))
        {
            return trimmed[..^2];
        }

        return trimmed;
    }

    public static string NormalizePhoneForImport(string? raw)
    {
        var sanitized = SanitizePhoneForImport(raw);
        return string.IsNullOrWhiteSpace(sanitized)
            ? string.Empty
            : PhoneNumberHelper.NormalizeForStorage(sanitized);
    }

    public static bool TryParsePrice(string? raw, out decimal price)
    {
        price = 0;
        if (string.IsNullOrWhiteSpace(raw))
            return false;

        var value = raw.Trim()
            .Replace("$", string.Empty, StringComparison.Ordinal)
            .Replace("€", string.Empty, StringComparison.Ordinal)
            .Replace("£", string.Empty, StringComparison.Ordinal)
            .Replace("USD", string.Empty, StringComparison.OrdinalIgnoreCase)
            .Replace(" ", string.Empty, StringComparison.Ordinal)
            .Trim();

        if (value.Contains(',') && !value.Contains('.'))
        {
            value = value.Replace(',', '.');
        }
        else if (value.Contains(',') && value.Contains('.'))
        {
            var lastComma = value.LastIndexOf(',');
            var lastDot = value.LastIndexOf('.');
            value = lastComma > lastDot
                ? value.Replace(".", string.Empty, StringComparison.Ordinal).Replace(',', '.')
                : value.Replace(",", string.Empty, StringComparison.Ordinal);
        }

        return decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out price);
    }
}
