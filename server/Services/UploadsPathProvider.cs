namespace server.Services;

/// <summary>
/// Resolves where uploaded files are stored on disk (wwwroot or Render persistent disk).
/// Public URLs stay as /uploads/{subfolder}/{fileName}.
/// </summary>
public interface IUploadsPathProvider
{
    /// <summary>Physical directory containing avatars, logos, clients, qrcodes subfolders.</summary>
    string UploadsRoot { get; }

    string GetFolderPath(string subfolder);

    string BuildPublicUrl(string subfolder, string fileName);

    string? TryResolvePhysicalPath(string publicUrl);
}

public class UploadsPathProvider : IUploadsPathProvider
{
    private readonly string _uploadsRoot;

    public UploadsPathProvider(IWebHostEnvironment environment, IConfiguration configuration)
    {
        var configured = configuration["Uploads:Root"]?.Trim();
        if (!string.IsNullOrEmpty(configured))
        {
            _uploadsRoot = Path.GetFullPath(configured);
        }
        else
        {
            var webRoot = environment.WebRootPath;
            if (string.IsNullOrEmpty(webRoot))
            {
                webRoot = Path.Combine(environment.ContentRootPath, "wwwroot");
            }
            _uploadsRoot = Path.Combine(webRoot, "uploads");
        }

        Directory.CreateDirectory(_uploadsRoot);
        foreach (var sub in new[] { "avatars", "logos", "clients", "qrcodes" })
        {
            Directory.CreateDirectory(GetFolderPath(sub));
        }

        Console.WriteLine($"Uploads root: {_uploadsRoot}");
    }

    public string UploadsRoot => _uploadsRoot;

    public string GetFolderPath(string subfolder) =>
        Path.Combine(_uploadsRoot, subfolder);

    public string BuildPublicUrl(string subfolder, string fileName) =>
        $"/uploads/{subfolder}/{fileName}";

    public string? TryResolvePhysicalPath(string publicUrl)
    {
        if (string.IsNullOrWhiteSpace(publicUrl))
            return null;

        var path = publicUrl.Trim();
        if (path.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            var uploadsIdx = path.IndexOf("/uploads/", StringComparison.OrdinalIgnoreCase);
            if (uploadsIdx < 0)
                return null;
            path = path[uploadsIdx..];
        }

        if (!path.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
            return null;

        var relative = path["/uploads/".Length..].Replace('/', Path.DirectorySeparatorChar);
        var full = Path.GetFullPath(Path.Combine(_uploadsRoot, relative));

        if (!full.StartsWith(_uploadsRoot, StringComparison.OrdinalIgnoreCase))
            return null;

        return File.Exists(full) ? full : null;
    }
}
