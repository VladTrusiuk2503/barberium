namespace server.Services;

public interface IMediaUrlResolver
{
    bool IsPlaceholder(string? storedUrl);
    string? NormalizeStoredPath(string? storedUrl);
    string? ResolvePublicUrl(string? storedUrl);
}

/// <summary>
/// Normalizes stored media paths (/uploads/...) and builds absolute URLs for the API host.
/// </summary>
public class MediaUrlResolver : IMediaUrlResolver
{
    private const string UploadsMarker = "/uploads/";
    private readonly string? _apiBaseUrl;

    private static readonly HashSet<string> PlaceholderPaths = new(StringComparer.OrdinalIgnoreCase)
    {
        "/default-avatar.svg",
        "/default-logo.svg",
        "default-avatar.svg",
        "default-logo.svg",
    };

    public MediaUrlResolver(IConfiguration configuration)
    {
        _apiBaseUrl = configuration["ApiBaseUrl"]?.Trim().TrimEnd('/');
    }

    public bool IsPlaceholder(string? storedUrl)
    {
        if (string.IsNullOrWhiteSpace(storedUrl))
            return true;

        var trimmed = storedUrl.Trim();
        if (PlaceholderPaths.Contains(trimmed))
            return true;

        return trimmed.Contains("default-avatar", StringComparison.OrdinalIgnoreCase)
               || trimmed.Contains("default-logo", StringComparison.OrdinalIgnoreCase);
    }

    public string? NormalizeStoredPath(string? storedUrl)
    {
        if (IsPlaceholder(storedUrl))
            return null;

        var trimmed = storedUrl!.Trim();
        if (trimmed.StartsWith("blob:", StringComparison.OrdinalIgnoreCase)
            || trimmed.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var uploadsIdx = trimmed.IndexOf(UploadsMarker, StringComparison.OrdinalIgnoreCase);
        if (uploadsIdx >= 0)
        {
            return trimmed[uploadsIdx..];
        }

        if (trimmed.StartsWith("uploads/", StringComparison.OrdinalIgnoreCase))
        {
            return $"/{trimmed}";
        }

        if (trimmed.StartsWith('/'))
        {
            return trimmed;
        }

        return $"/{trimmed}";
    }

    public string? ResolvePublicUrl(string? storedUrl)
    {
        var relative = NormalizeStoredPath(storedUrl);
        if (string.IsNullOrEmpty(relative))
            return null;

        if (!string.IsNullOrEmpty(_apiBaseUrl))
            return $"{_apiBaseUrl}{relative}";

        return relative;
    }
}
