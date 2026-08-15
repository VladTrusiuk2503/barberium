using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/locations")]
    [Authorize]
    public class LocationsController : ControllerBase
    {
        private readonly ILocationService _locationService;
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly ICurrentUserContext _userContext;
        private readonly IAuthService _authService;

        public LocationsController(
            ILocationService locationService,
            ITimeZoneHelper timeZoneHelper,
            ICurrentUserContext userContext,
            IAuthService authService)
        {
            _locationService = locationService;
            _timeZoneHelper = timeZoneHelper;
            _userContext = userContext;
            _authService = authService;
        }

        [HttpGet]
        public async Task<ActionResult<List<LocationListItem>>> GetUserLocations()
        {
            try
            {
                var userId = _userContext.UserId;
                var locations = await _locationService.GetUserLocationsAsync(userId);
                return Ok(locations);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<LocationSettings>> GetLocation(Guid id)
        {
            try
            {
                var userId = _userContext.UserId;
                var location = await _locationService.GetLocationByIdAsync(id, userId);
                return Ok(location);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
        }

        [HttpPost]
        public async Task<ActionResult<LocationSettings>> CreateLocation(CreateLocationRequest request)
        {
            try
            {
                var userId = _userContext.UserId;
                var canCreateResult = await _locationService.CanCreateNewLocationAsync(userId);
                if (!canCreateResult.CanCreate)
                {
                    return BadRequest(new
                    {
                        message = canCreateResult.Message,
                        needsSubscription = canCreateResult.NeedsSubscription,
                        needsUpgrade = canCreateResult.NeedsUpgrade,
                        currentCount = canCreateResult.CurrentCount,
                        limit = canCreateResult.Limit
                    });
                }

                var location = await _locationService.CreateLocationAsync(request, userId);
                return CreatedAtAction(nameof(GetLocation), new { id = location.Id }, location);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<LocationSettings>> UpdateLocation(Guid id, UpdateLocationBasicSettingsRequest settings)
        {
            try
            {
                var userId = _userContext.UserId;
                var updatedLocation = await _locationService.UpdateLocationAsync(id, settings, userId);
                return Ok(updatedLocation);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }
        [HttpPost("{id}/upload-logo")]
        public async Task<ActionResult> UploadLogo(Guid id, IFormFile file)
        {
            try
            {
                var userId = _userContext.UserId;
                var logoUrl = await _locationService.UploadLogoAsync(id, file, userId);
                return Ok(new { logoUrl, message = "Logo uploaded" });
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
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id}/status")]
        public async Task<ActionResult> UpdateStatus(Guid id, [FromBody] LocationStatus status)
        {
            try
            {
                var userId = _userContext.UserId;
                var result = await _locationService.SetLocationStatusAsync(id, status, userId);
                if (!result)
                    return NotFound(new { message = "Location not found or insufficient permissions" });

                return Ok(new { message = "Status updated" });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("can-create")]
        public async Task<ActionResult<LocationCreationResult>> CanCreateLocation()
        {
            try
            {
                var userId = _userContext.UserId;
                var result = await _locationService.CanCreateNewLocationAsync(userId);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("info")]
        public async Task<ActionResult<UserLocationsInfo>> GetLocationsInfo()
        {
            try
            {
                var userId = _userContext.UserId;
                var info = await _locationService.GetUserLocationsInfoAsync(userId);
                return Ok(info);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("current")]
        public async Task<ActionResult<LocationSettings>> GetCurrentLocation()
        {
            try
            {
                var userId = _userContext.UserId;
                var location = await _locationService.GetCurrentLocationAsync(userId);
                return Ok(location);
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPut("{id}/set-default")]
        public async Task<ActionResult> SetDefaultLocation(Guid id)
        {
            try
            {
                var userId = _userContext.UserId;
                var result = await _locationService.SetDefaultLocationAsync(id, userId);
                if (!result)
                    return BadRequest(new { message = "Failed to set default location" });

                Guid? impersonatedBy = null;
                var impersonatorClaim = User.FindFirst("ImpersonatedBy")?.Value;
                if (Guid.TryParse(impersonatorClaim, out var impersonatorId))
                {
                    impersonatedBy = impersonatorId;
                }

                // Return a fresh access token so the client does not depend on the
                // refresh-cookie flow (often 401 cross-origin / missing cookie).
                var token = await _authService.IssueAccessTokenAsync(userId, id, impersonatedBy);

                return Ok(new { message = "Location set as default", token });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("{id}/schedule")]
        public async Task<ActionResult<List<DaySchedule>>> GetSchedule(Guid id)
        {
            try
            {
                var userId = _userContext.UserId;
                await _locationService.GetLocationByIdAsync(id, userId);
                // This will now return generated schedule from barbers
                var schedule = await _locationService.GetLocationScheduleAsync(id);
                return Ok(schedule);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
        }


        [HttpGet("active")]
        public async Task<ActionResult<List<LocationListItem>>> GetActiveLocations()
        {
            try
            {
                var userId = _userContext.UserId;
                var locations = await _locationService.GetUserLocationsAsync(userId);
                var activeLocations = locations
                    .Where(l => l.Status == LocationStatus.Active)
                    .ToList();
                return Ok(activeLocations);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }
        [HttpGet("subscription-status")]
        public async Task<ActionResult<object>> GetSubscriptionStatus()
        {
            try
            {
                var userId = _userContext.UserId;
                var info = await _locationService.GetUserLocationsInfoAsync(userId);
                return Ok(new
                {
                    status = info.SubscriptionStatus,
                    canCreate = info.CanCreateNewLocation,
                    currentCount = info.CurrentLocationsCount,
                    limit = info.LocationLimit,
                    remaining = info.RemainingLocations
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("can-create-simple")]
        public async Task<ActionResult<object>> CanCreateSimple()
        {
            try
            {
                var userId = _userContext.UserId;
                var info = await _locationService.GetUserLocationsInfoAsync(userId);
                return Ok(new
                {
                    canCreate = info.CanCreateNewLocation,
                    message = info.Message
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPost("change-password")]
        public async Task<ActionResult> ChangePassword(UpdatePasswordRequest request)
        {
            try
            {
                var userId = _userContext.UserId;
                var result = await _locationService.UpdateUserPasswordAsync(userId, request);
                if (!result)
                    return BadRequest(new { message = "Invalid current password" });

                return Ok(new { message = "Password changed successfully" });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Forbid(ex.Message);
            }
        }

        [HttpGet("limit")]
        public async Task<ActionResult<object>> GetLocationLimit()
        {
            try
            {
                var userId = _userContext.UserId;
                var limit = await _locationService.GetUserLocationLimitAsync(userId);
                var info = await _locationService.GetUserLocationsInfoAsync(userId);
                return Ok(new
                {
                    limit = limit,
                    current = info.CurrentLocationsCount,
                    remaining = info.RemainingLocations
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("{id}/api-key")]
        public async Task<ActionResult<ApiKeyResponse>> GetApiKey(Guid id)
        {
            try
            {
                var userId = _userContext.UserId;
                var result = await _locationService.GetApiKeyAsync(id, userId);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// Generate a new API key for the location
        /// </summary>
        [HttpPost("{id}/generate-api-key")]
        public async Task<ActionResult<ApiKeyResponse>> GenerateApiKey(Guid id, [FromBody] GenerateApiKeyRequest? request = null)
        {
            try
            {
                var userId = _userContext.UserId;
                var regenerate = request?.Regenerate ?? false;
                var result = await _locationService.GenerateApiKeyAsync(id, userId, regenerate);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// Validate API key (public endpoint)
        /// </summary>
        [HttpPost("validate-api-key")]
        [AllowAnonymous]
        public async Task<ActionResult<bool>> ValidateApiKey([FromBody] ValidateApiKeyRequest request)
        {
            try
            {
                if (request == null || request.LocationId == Guid.Empty || string.IsNullOrEmpty(request.ApiKey))
                {
                    return BadRequest(new { message = "Invalid request parameters" });
                }

                var isValid = await _locationService.ValidateApiKeyAsync(request.ApiKey, request.LocationId);
                return Ok(new { isValid, locationId = request.LocationId });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpGet("timezones")]
        [AllowAnonymous]
        public ActionResult<List<string>> GetAvailableTimeZones()
        {
            try
            {
                var timeZones = _timeZoneHelper.GetAvailableTimeZones();
                return Ok(timeZones);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id}/timezone")]
        public async Task<ActionResult<LocationSettings>> UpdateTimeZone(Guid id, [FromBody] UpdateTimeZoneRequest request)
        {
            try
            {
                var userId = _userContext.UserId;
                var updatedLocation = await _locationService.UpdateLocationTimeZoneAsync(id, request.TimeZone, userId);
                return Ok(updatedLocation);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id}/booking-contact")]
        public async Task<ActionResult<LocationSettings>> UpdateBookingContact(
            Guid id,
            [FromBody] UpdateLocationBookingContactRequest request)
        {
            try
            {
                var userId = _userContext.UserId;
                var updatedLocation = await _locationService.UpdateLocationBookingContactAsync(id, request, userId);
                return Ok(updatedLocation);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("{id}/request-deletion")]
        public async Task<ActionResult<DeletionRequestResponse>> RequestLocationDeletion(Guid id)
        {
            try
            {
                var userId = _userContext.UserId;
                var result = await _locationService.RequestLocationDeletionAsync(id, userId);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }
    }

    public class UpdateTimeZoneRequest
    {
        public string TimeZone { get; set; } = string.Empty;
    }

    public class ValidateApiKeyRequest
    {
        public string ApiKey { get; set; } = string.Empty;
        public Guid LocationId { get; set; }
    }
}