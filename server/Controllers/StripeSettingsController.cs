using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class StripeSettingsController : ControllerBase
    {
        private readonly IStripeService _stripeService;
        private readonly ApplicationDbContext _context;
        private readonly ILogger<StripeSettingsController> _logger;
        private readonly ICurrentUserContext _userContext;

        public StripeSettingsController(
            IStripeService stripeService,
            ApplicationDbContext context,
            ILogger<StripeSettingsController> logger,
            ICurrentUserContext userContext)
        {
            _stripeService = stripeService;
            _context = context;
            _logger = logger;
            _userContext = userContext;
        }

        private Guid CurrentLocationId => _userContext.LocationId;

        private ActionResult? ValidateLocationAccess(Guid locationId)
        {
            if (locationId != CurrentLocationId)
            {
                return Forbid();
            }
            return null;
        }

        [HttpGet("{locationId}")]
        public async Task<ActionResult<StripeSettings>> GetSettings(Guid locationId)
        {
            var access = ValidateLocationAccess(locationId);
            if (access != null) return access;

            try
            {
                var settings = await _stripeService.GetStripeSettingsAsync(locationId);
                settings.SecretKey = string.Empty;
                return Ok(settings);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting Stripe settings");
                return StatusCode(500, new { error = "Internal server error" });
            }
        }

        [HttpPost("save")]
        public async Task<ActionResult<StripeSettings>> SaveSettings([FromBody] PaymentSettingsViewModel model)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var access = ValidateLocationAccess(model.LocationId);
            if (access != null) return access;

            try
            {
                var settings = await _stripeService.SaveStripeSettingsAsync(model);
                settings.SecretKey = string.Empty;
                return Ok(settings);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error saving Stripe settings");
                return StatusCode(500, new { error = "Internal server error" });
            }
        }

        [HttpPost("test-connection")]
        public async Task<ActionResult<TestConnectionResponse>> TestConnection([FromBody] TestConnectionRequest request)
        {
            if (string.IsNullOrEmpty(request.SecretKey) || string.IsNullOrEmpty(request.PublishableKey))
            {
                return BadRequest(new { error = "Secret Key and Publishable Key are required" });
            }

            var access = ValidateLocationAccess(request.LocationId);
            if (access != null) return access;

            try
            {
                var result = await _stripeService.TestConnectionAsync(request);
                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error testing Stripe connection");
                return StatusCode(500, new { error = "Internal server error" });
            }
        }

        [HttpDelete("{locationId}")]
        public async Task<IActionResult> DisableStripe(Guid locationId)
        {
            var access = ValidateLocationAccess(locationId);
            if (access != null) return access;

            try
            {
                var settings = await _context.StripeSettings
                    .FirstOrDefaultAsync(s => s.LocationId == locationId);

                if (settings != null)
                {
                    settings.IsEnabled = false;
                    await _context.SaveChangesAsync();
                }

                return Ok(new { message = "Stripe payments disabled" });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error disabling Stripe");
                return StatusCode(500, new { error = "Internal server error" });
            }
        }
    }
}
