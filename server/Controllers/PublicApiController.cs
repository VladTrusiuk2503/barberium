using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/public")]
    [EnableRateLimiting("public")]
    public class PublicApiController : ControllerBase
    {
        private readonly ILocationService _locationService;
        private readonly IPublicApiService _publicApiService;

        public PublicApiController(
            ILocationService locationService,
            IPublicApiService publicApiService)
        {
            _locationService = locationService;
            _publicApiService = publicApiService;
        }

        private async Task<IActionResult?> RequireApiKeyAsync(Guid locationId)
        {
            if (!TryGetApiKey(out var apiKey))
                return Unauthorized(new { error = "Invalid or missing API key" });

            if (!await _locationService.ValidateApiKeyAsync(apiKey, locationId))
                return Unauthorized(new { error = "Invalid or missing API key" });

            return null;
        }

        private async Task<IActionResult?> RequireLocationAsync(Guid locationId)
        {
            var authError = await RequireApiKeyAsync(locationId);
            if (authError != null)
                return authError;

            if (!await _publicApiService.LocationExistsAsync(locationId))
                return NotFound(new { error = "Location not found" });

            return null;
        }

        private bool TryGetApiKey(out string apiKey)
        {
            apiKey = string.Empty;
            if (Request.Headers.TryGetValue("API-Key", out var apiKeyValues))
                apiKey = apiKeyValues.FirstOrDefault() ?? string.Empty;
            else if (Request.Headers.TryGetValue("X-API-Key", out var xApiKeyValues))
                apiKey = xApiKeyValues.FirstOrDefault() ?? string.Empty;

            return !string.IsNullOrEmpty(apiKey);
        }

        [HttpGet("{locationId:guid}/info")]
        public async Task<IActionResult> GetLocationInfo(Guid locationId)
        {
            var gate = await RequireLocationAsync(locationId);
            if (gate != null) return gate;

            var info = await _publicApiService.GetLocationInfoAsync(locationId);
            return Ok(info);
        }

        [HttpGet("{locationId:guid}/bookings")]
        public async Task<IActionResult> GetBookings(
            Guid locationId,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] string? status,
            [FromQuery] int? masterId,
            [FromQuery] DateTime? updatedSince,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 0)
        {
            var gate = await RequireLocationAsync(locationId);
            if (gate != null) return gate;

            var result = await _publicApiService.GetBookingsAsync(locationId, new PublicBookingsQuery
            {
                StartDate = startDate,
                EndDate = endDate,
                Status = status,
                MasterId = masterId,
                UpdatedSince = updatedSince,
                Page = page,
                PageSize = pageSize,
            });

            return Ok(result);
        }

        [HttpGet("{locationId:guid}/bookings/{bookingId:guid}")]
        public async Task<IActionResult> GetBooking(Guid locationId, Guid bookingId)
        {
            var gate = await RequireLocationAsync(locationId);
            if (gate != null) return gate;

            var booking = await _publicApiService.GetBookingByIdAsync(locationId, bookingId);
            if (booking == null)
                return NotFound(new { error = "Booking not found" });

            return Ok(booking);
        }

        [HttpGet("{locationId:guid}/clients")]
        public async Task<IActionResult> GetClients(
            Guid locationId,
            [FromQuery] string? search,
            [FromQuery] DateTime? updatedSince,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 0)
        {
            var gate = await RequireLocationAsync(locationId);
            if (gate != null) return gate;

            var result = await _publicApiService.GetClientsAsync(locationId, new PublicClientsQuery
            {
                Search = search,
                UpdatedSince = updatedSince,
                Page = page,
                PageSize = pageSize,
            });

            return Ok(result);
        }

        [HttpGet("{locationId:guid}/services")]
        public async Task<IActionResult> GetServices(Guid locationId)
        {
            var gate = await RequireLocationAsync(locationId);
            if (gate != null) return gate;

            var services = await _publicApiService.GetServicesAsync(locationId);
            return Ok(services);
        }

        [HttpGet("{locationId:guid}/masters")]
        public async Task<IActionResult> GetMasters(Guid locationId)
        {
            var gate = await RequireLocationAsync(locationId);
            if (gate != null) return gate;

            var masters = await _publicApiService.GetMastersAsync(locationId);
            return Ok(masters);
        }
    }
}
