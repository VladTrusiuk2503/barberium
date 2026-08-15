using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ExportController : ControllerBase
    {
        private readonly IExportService _service;
        private readonly ILogger<ExportController> _logger;
        private readonly ApplicationDbContext _context;
        private readonly ICurrentUserContext _userContext;

        public ExportController(
            IExportService service,
            ILogger<ExportController> logger,
            ApplicationDbContext context,
            ICurrentUserContext userContext)
        {
            _service = service;
            _logger = logger;
            _context = context;
            _userContext = userContext;
        }

        [HttpGet("export/{dataType}")]
        public async Task<IActionResult> ExportData(string dataType)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;

                _logger.LogInformation($"User {userId} exporting {dataType} from location {locationId}");

                var dataTypes = new[] { "clients", "services", "masters", "bookings" };
                var dataTypeLower = dataType?.ToLower();

                if (!dataTypes.Contains(dataTypeLower))
                {
                    return NotFound(new { message = "Invalid data type." });
                }

                var fileBytes = await _service.ExportDataAsync(dataTypeLower, locationId);
                var fileName = $"{dataTypeLower}-location{locationId}-{DateTime.Now:yyyyMMdd}.csv";

                return File(fileBytes, "text/csv", fileName);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogWarning(ex, "Unauthorized access in ExportData");
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                _logger.LogWarning(ex, "Argument error in ExportData");
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in ExportData");
                return StatusCode(500, new { message = $"Error exporting data: {ex.Message}" });
            }
        }

        [HttpPost("export")]
        public async Task<IActionResult> ExportDataWithFilters([FromBody] ExportRequest request)
        {
            try
            {
                var currentLocationId = _userContext.LocationId;
                var userId = _userContext.UserId;

                _logger.LogInformation($"User {userId} exporting {request.DataType} with filters from location {request.LocationId}");

                if (request.LocationId != currentLocationId)
                {
                    var hasAccess = await _service.ValidateLocationAccessAsync(userId, request.LocationId);
                    if (!hasAccess)
                    {
                        _logger.LogWarning($"User {userId} doesn't have access to location {request.LocationId}");
                        return Forbid("No access to this location");
                    }
                }

                var dataTypes = new[] { "clients", "services", "masters", "bookings" };
                var dataTypeLower = request.DataType?.ToLower();

                if (!dataTypes.Contains(dataTypeLower))
                {
                    return NotFound(new { message = "Invalid data type." });
                }

                var fileBytes = await _service.ExportDataWithFiltersAsync(request);
                var fileName = $"{dataTypeLower}-location{request.LocationId}-{DateTime.Now:yyyyMMdd_HHmmss}.csv";

                return File(fileBytes, "text/csv", fileName);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in ExportDataWithFilters");
                return StatusCode(500, new { message = $"Error exporting data: {ex.Message}" });
            }
        }

        [HttpGet("locations")]
        public async Task<ActionResult<List<LocationListItem>>> GetExportLocations()
        {
            try
            {
                var userId = _userContext.UserId;
                var currentLocationId = _userContext.LocationId;

                _logger.LogInformation($"User {userId} getting export locations");

                var currentLocation = await _context.LocationSettings
                    .Where(l => l.Id == currentLocationId)
                    .Select(l => new LocationListItem
                    {
                        Id = l.Id,
                        Name = l.Name,
                        Address = l.Address ?? "",
                        Status = l.Status
                    })
                    .FirstOrDefaultAsync();

                var locations = new List<LocationListItem>();
                if (currentLocation != null)
                {
                    locations.Add(currentLocation);
                }

                return Ok(locations);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogWarning(ex, "Unauthorized access in GetExportLocations");
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in GetExportLocations");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }
    }
}