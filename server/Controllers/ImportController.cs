using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ImportController : ControllerBase
    {
        private readonly IImportService _importService;
        private readonly ILogger<ImportController> _logger;
        private readonly ICurrentUserContext _userContext;

        public ImportController(
            IImportService importService,
            ILogger<ImportController> logger,
            ICurrentUserContext userContext)
        {
            _importService = importService;
            _logger = logger;
            _userContext = userContext;
        }

        [HttpPost("preview")]
        [RequestSizeLimit(5 * 1024 * 1024)]
        public async Task<ActionResult<ImportPreviewResponse>> Preview(
            IFormFile file,
            [FromForm] string? columnMapping)
        {
            try
            {
                if (file == null || file.Length == 0)
                    return BadRequest(new { message = "CSV file is required." });

                var locationId = _userContext.LocationId;
                var mapping = ParseMapping(columnMapping);
                await using var stream = file.OpenReadStream();
                var result = await _importService.PreviewAsync(stream, locationId, mapping);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Import preview failed");
                return StatusCode(500, new { message = "Failed to preview import file." });
            }
        }

        [HttpPost("confirm")]
        [RequestSizeLimit(5 * 1024 * 1024)]
        public async Task<ActionResult<ImportConfirmResponse>> Confirm(
            IFormFile file,
            [FromForm] string? columnMapping)
        {
            try
            {
                if (file == null || file.Length == 0)
                    return BadRequest(new { message = "CSV file is required." });

                var locationId = _userContext.LocationId;
                var mapping = ParseMapping(columnMapping);

                _logger.LogInformation("User {UserId} importing bookings into location {LocationId}",
                    _userContext.UserId, locationId);

                await using var stream = file.OpenReadStream();
                var result = await _importService.ImportAsync(stream, locationId, mapping);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Import confirm failed");
                return StatusCode(500, new { message = "Failed to import appointments." });
            }
        }

        private static Dictionary<string, string?>? ParseMapping(string? json)
        {
            if (string.IsNullOrWhiteSpace(json))
                return null;

            return JsonSerializer.Deserialize<Dictionary<string, string?>>(json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
        }
    }
}
