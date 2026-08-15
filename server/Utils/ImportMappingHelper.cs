namespace server.Utils;

public static class ImportMappingHelper
{
    public static Dictionary<string, string?> MergeMapping(
        IEnumerable<(string Key, string? Value)> targetFields,
        IReadOnlyDictionary<string, string[]> fieldAliases,
        List<string> columns,
        Dictionary<string, string?>? columnMapping)
    {
        var suggested = SuggestMapping(targetFields, fieldAliases, columns);
        if (columnMapping == null || columnMapping.Count == 0)
            return suggested;

        var merged = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
        foreach (var field in targetFields)
        {
            if (columnMapping.TryGetValue(field.Key, out var mapped) && !string.IsNullOrWhiteSpace(mapped))
                merged[field.Key] = mapped;
            else if (suggested.TryGetValue(field.Key, out var fallback))
                merged[field.Key] = fallback;
            else
                merged[field.Key] = null;
        }

        return merged;
    }

    public static Dictionary<string, string?> SuggestMapping(
        IEnumerable<(string Key, string? Value)> targetFields,
        IReadOnlyDictionary<string, string[]> fieldAliases,
        List<string> columns)
    {
        var mapping = new Dictionary<string, string?>();
        var usedColumns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var field in targetFields)
        {
            mapping[field.Key] = null;
            if (!fieldAliases.TryGetValue(field.Key, out var aliases))
                continue;

            var sortedAliases = aliases.OrderByDescending(a => a.Length).ToList();
            string? match = null;
            foreach (var alias in sortedAliases)
            {
                match = columns.FirstOrDefault(col =>
                    !usedColumns.Contains(col) &&
                    string.Equals(col.Trim(), alias, StringComparison.OrdinalIgnoreCase));
                if (match != null)
                    break;
            }

            if (match != null)
            {
                mapping[field.Key] = match;
                usedColumns.Add(match);
            }
        }

        return mapping;
    }
}
