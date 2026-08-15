using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class NotificationsController : ControllerBase
    {
        private readonly INotificationService _notificationService;

        public NotificationsController(INotificationService notificationService)
        {
            _notificationService = notificationService;
        }


        private Guid GetCurrentLocationId()
        {
            var locationIdClaim = User.FindFirst("DefaultLocationId")?.Value;
            if (string.IsNullOrEmpty(locationIdClaim) || !Guid.TryParse(locationIdClaim, out var locationId))
            {
                throw new UnauthorizedAccessException("Location not defined");
            }
            return locationId;
        }

        [HttpGet]
        public async Task<ActionResult<AllNotificationSettings>> GetSettings()
        {
            try
            {
                var locationId = GetCurrentLocationId();
                var settings = await _notificationService.GetSettingsAsync(locationId);
                return Ok(settings);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<NotificationSetting>> UpdateSetting(string id, [FromBody] NotificationSetting setting)
        {
            var validIds = new[] { "Creation", "Cancellation", "Reminder", "Completion" };
            if (!validIds.Contains(id) || id != setting.Id)
            {
                return BadRequest("Invalid or mismatched ID.");
            }

            try
            {
                var locationId = GetCurrentLocationId();
                var updatedSetting = await _notificationService.UpdateSettingAsync(id, setting, locationId);
                return Ok(updatedSetting);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return NotFound(ex.Message);
            }
        }

        [HttpPost("optout")]
        [AllowAnonymous]
        public async Task<IActionResult> SetEmailOptOut([FromBody] EmailOptOutRequest request)
        {
            try
            {
                var result = await _notificationService.SetClientEmailOptOutAsync(request.ClientId, request.LocationId, request.OptOut);
                if (result)
                {
                    var message = request.OptOut
                        ? "You have successfully unsubscribed from email notifications."
                        : "You are subscribed to email notifications again.";
                    return Ok(new
                    {
                        success = true,
                        message,
                        optOutStatus = request.OptOut
                    });
                }
                return BadRequest(new { message = "Failed to update opt-out status" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = "Internal server error", details = ex.Message });
            }
        }

        [HttpGet("optout/status")]
        [AllowAnonymous]
        public async Task<ActionResult<EmailOptOutStatusResponse>> GetEmailOptOutStatus(int clientId, Guid locationId)
        {
            try
            {
                var status = await _notificationService.GetClientEmailOptOutStatusAsync(clientId, locationId);
                return Ok(status);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = "Internal server error", details = ex.Message });
            }
        }
        [HttpGet("reminder-time/{locationId}")]
        [AllowAnonymous]
        public async Task<ActionResult<NotificationTimeSetting>> GetReminderTime(Guid locationId)
        {
            try
            {
                var sendTime = await _notificationService.GetReminderSendTimeAsync(locationId);
                return Ok(sendTime);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPut("reminder-time/{locationId}")]
        [Authorize]
        public async Task<ActionResult> UpdateReminderTime(Guid locationId, [FromBody] FlexibleTimeSetting request)
        {
            try
            {
                var userLocationId = GetCurrentLocationId();
                if (userLocationId != locationId)
                    return Unauthorized(new { error = "You don't have access to this location" });

                if (request.Value < 1)
                    return BadRequest(new { error = "Value must be at least 1" });

                var isHours = string.Equals(request.Type, "Hours", StringComparison.OrdinalIgnoreCase);
                var isDays = string.Equals(request.Type, "Days", StringComparison.OrdinalIgnoreCase);

                if (!isHours && !isDays)
                    return BadRequest(new { error = "Type must be 'Hours' or 'Days'" });

                if (isHours && request.Value > 168)
                    return BadRequest(new { error = "Hours value cannot exceed 168 (7 days)" });

                if (isDays && request.Value > 30)
                    return BadRequest(new { error = "Days value cannot exceed 30" });

                var unit = isHours
                    ? (request.Value == 1 ? "hour" : "hours")
                    : (request.Value == 1 ? "day" : "days");
                var displayText = $"{request.Value} {unit} before";

                var timeSetting = new NotificationTimeSetting
                {
                    Value = request.Value,
                    Type = isDays ? TimeType.Days : TimeType.Hours,
                    DisplayText = displayText
                };

                await _notificationService.SetReminderSendTimeAsync(locationId, timeSetting);
                return Ok(new { success = true, message = "Reminder time updated successfully", displayText });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPut("google-review-url")]
        public async Task<ActionResult> UpdateGoogleReviewUrl([FromBody] GoogleReviewUrlRequest request)
        {
            try
            {
                var locationId = GetCurrentLocationId();
                await _notificationService.SetGoogleReviewUrlAsync(locationId, request.GoogleReviewUrl);
                return Ok(new { success = true, googleReviewUrl = request.GoogleReviewUrl });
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

        [HttpGet("email-template-defaults")]
        public async Task<ActionResult<EmailTemplateDefaultsResponse>> GetEmailTemplateDefaults()
        {
            var defaults = await _notificationService.GetEmailTemplateDefaultsAsync();
            return Ok(defaults);
        }

        [HttpPut("{id}/email-template")]
        public async Task<ActionResult<NotificationSetting>> UpdateEmailTemplate(
            string id,
            [FromBody] EmailTemplateUpdateRequest request)
        {
            var validIds = new[] { "Creation", "Cancellation", "Reminder", "Completion" };
            if (!validIds.Contains(id))
                return BadRequest("Invalid notification type.");

            try
            {
                var locationId = GetCurrentLocationId();
                var updated = await _notificationService.UpdateEmailTemplateAsync(id, locationId, request);
                return Ok(updated);
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { message = ex.Message });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }
    }
}