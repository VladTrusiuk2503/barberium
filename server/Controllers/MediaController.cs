using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.Services;

namespace server.Controllers;

/// <summary>
/// Serves uploaded files when static file middleware cannot find them (e.g. custom Uploads:Root on Render).
/// </summary>
[ApiController]
[AllowAnonymous]
public class MediaController : ControllerBase
{
    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".gif"] = "image/gif",
        [".webp"] = "image/webp",
    };

    private readonly IUploadsPathProvider _uploads;

    public MediaController(IUploadsPathProvider uploads)
    {
        _uploads = uploads;
    }

    [HttpGet("/uploads/{**filePath}")]
    public IActionResult GetUpload(string filePath)
    {
        if (string.IsNullOrWhiteSpace(filePath))
            return NotFound();

        var publicUrl = $"/uploads/{filePath.Replace('\\', '/')}";
        var physical = _uploads.TryResolvePhysicalPath(publicUrl);
        if (physical == null)
            return NotFound();

        var ext = Path.GetExtension(physical);
        var contentType = ContentTypes.TryGetValue(ext, out var ct) ? ct : "application/octet-stream";

        return PhysicalFile(physical, contentType, enableRangeProcessing: true);
    }
}
