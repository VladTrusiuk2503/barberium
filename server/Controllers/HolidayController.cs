using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Logging;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class HolidayController : ControllerBase
    {
        private readonly IHolidayService _service;
        private readonly ILogger<HolidayController> _logger;
        private readonly ICurrentUserContext _userContext;

        public HolidayController(IHolidayService service, ILogger<HolidayController> logger, ICurrentUserContext userContext)
        {
            _service = service;
            _logger = logger;
            _userContext = userContext;
        }

        [HttpGet("masters")]
        public async Task<ActionResult<List<Master>>> GetAvailableMasters()
        {
            try
            {
                var locationId = _userContext.LocationId;
                _logger.LogInformation($"User {_userContext.UserId} getting masters for location {locationId}");
                var masters = await _service.GetAvailableMastersAsync(locationId);
                return Ok(masters);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogWarning(ex, "Unauthorized access in GetAvailableMasters");
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                _logger.LogWarning(ex, "Argument error in GetAvailableMasters");
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in GetAvailableMasters");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        [HttpGet]
        public async Task<ActionResult<List<Holiday>>> GetHolidays(
            [FromQuery] int? masterId,
            [FromQuery] DateTime startDate,
            [FromQuery] DateTime endDate)
        {
            if (startDate == default || endDate == default)
            {
                return BadRequest(new { message = "Start date and end date are required." });
            }

            try
            {
                var locationId = _userContext.LocationId;
                _logger.LogInformation($"User {_userContext.UserId} getting holidays for location {locationId}");
                var holidays = await _service.GetHolidaysAsync(masterId, startDate, endDate, locationId);
                return Ok(holidays);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in GetHolidays");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        [HttpGet("all")]
        public async Task<ActionResult<List<Holiday>>> GetAllHolidays(
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null)
        {
            try
            {
                var locationId = _userContext.LocationId;
                _logger.LogInformation($"User {_userContext.UserId} getting all holidays for location {locationId}");
                var holidays = await _service.GetLocationHolidaysAsync(locationId, startDate, endDate);
                return Ok(holidays);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in GetAllHolidays");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Holiday>> GetHoliday(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                _logger.LogInformation($"User {_userContext.UserId} getting holiday {id} for location {locationId}");
                var holiday = await _service.GetHolidayByIdAsync(id, locationId);
                if (holiday == null)
                {
                    return NotFound(new { message = "Holiday not found." });
                }
                return Ok(holiday);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error getting holiday {id}");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        [HttpPut]
        public async Task<ActionResult<List<Holiday>>> UpdateHolidays([FromBody] UpdateHolidaysRequest request)
        {
            if (request?.DatesToSetAsHoliday == null)
            {
                return BadRequest(new { message = "List of dates is required." });
            }

            try
            {
                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;
                _logger.LogInformation($"User {userId} updating holidays for location {locationId}");
                request.LocationId = locationId;
                var updated = await _service.UpdateHolidaysAsync(request, locationId);
                return Ok(updated);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (FormatException ex)
            {
                return BadRequest(new { message = $"Invalid date format: {ex.Message}" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in UpdateHolidays");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        [HttpPost("copy/{targetLocationId}")]
        public async Task<IActionResult> CopyHolidaysToLocation(
            Guid targetLocationId,
            [FromQuery] int? masterId = null)
        {
            try
            {
                var sourceLocationId = _userContext.LocationId;
                var userId = _userContext.UserId;
                _logger.LogInformation($"User {userId} copying holidays from location {sourceLocationId} to {targetLocationId}");

                var hasAccess = await HasAccessToLocation(userId, targetLocationId);
                if (!hasAccess)
                {
                    _logger.LogWarning($"User {userId} doesn't have access to location {targetLocationId}");
                    return Forbid("No access to target location");
                }

                var success = await _service.CopyHolidaysToLocationAsync(sourceLocationId, targetLocationId, masterId);
                if (success)
                {
                    _logger.LogInformation($"User {userId} successfully copied holidays to location {targetLocationId}");
                    return Ok(new { message = "Holidays successfully copied to another location." });
                }

                return StatusCode(500, new { message = "Error copying holidays." });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in CopyHolidaysToLocation");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteHoliday(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;
                _logger.LogInformation($"User {userId} deleting holiday {id} from location {locationId}");

                var success = await _service.DeleteHolidayAsync(id, locationId);
                if (!success)
                {
                    _logger.LogWarning($"Holiday {id} not found for location {locationId}");
                    return NotFound(new { message = "Holiday not found." });
                }

                _logger.LogInformation($"User {userId} successfully deleted holiday {id}");
                return NoContent();
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error deleting holiday {id}");
                return StatusCode(500, new { message = $"Server error: {ex.Message}" });
            }
        }

        private async Task<bool> HasAccessToLocation(Guid userId, Guid locationId)
        {
            try
            {
                _logger.LogInformation($"Checking access for user {userId} to location {locationId}");
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error checking access for user {userId} to location {locationId}");
                return false;
            }
        }
    }
}