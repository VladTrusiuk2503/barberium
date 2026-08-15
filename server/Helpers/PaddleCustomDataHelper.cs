using System.Text.Json;

namespace server.Helpers
{
    public static class PaddleCustomDataHelper
    {
        public static string? GetString(Dictionary<string, object>? customData, string key)
        {
            if (customData == null)
                return null;

            if (!customData.TryGetValue(key, out var raw) || raw is null)
            {
                var altKey = customData.Keys.FirstOrDefault(k =>
                    string.Equals(k, key, StringComparison.OrdinalIgnoreCase));
                if (altKey == null || !customData.TryGetValue(altKey, out raw) || raw is null)
                    return null;
            }

            if (raw is JsonElement element)
            {
                return element.ValueKind switch
                {
                    JsonValueKind.String => element.GetString(),
                    JsonValueKind.Number => element.GetRawText(),
                    JsonValueKind.True => "true",
                    JsonValueKind.False => "false",
                    JsonValueKind.Null => null,
                    _ => element.ToString()
                };
            }

            return raw.ToString();
        }

        public static int GetInt(Dictionary<string, object>? customData, string key, int defaultValue = 0)
        {
            var value = GetString(customData, key);
            return int.TryParse(value, out var parsed) ? parsed : defaultValue;
        }

        public static Guid? GetGuid(Dictionary<string, object>? customData, string key)
        {
            var value = GetString(customData, key);
            return Guid.TryParse(value, out var guid) ? guid : null;
        }

        public static Dictionary<string, object>? FromJsonElement(JsonElement element)
        {
            if (element.ValueKind != JsonValueKind.Object)
                return null;

            var dict = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            foreach (var prop in element.EnumerateObject())
                dict[prop.Name] = prop.Value;

            return dict;
        }
    }
}
