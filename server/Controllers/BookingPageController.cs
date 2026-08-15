using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.Data;
using server.Extensions;
using server.Models;
using server.Services;
using server.Utils;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [EnableRateLimiting("booking")]
    public class BookingPageController : ControllerBase
    {
        private readonly IBookingPageService _service;
        private readonly ApplicationDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly ILogger<BookingPageController> _logger;
        private readonly IBookingNotificationDispatcher _notificationDispatcher;
        private readonly IBookingService _bookingService;
        private readonly IStripeService _stripeService;

        public BookingPageController(
            IBookingPageService service,
            ApplicationDbContext context,
            IConfiguration configuration,
            ILogger<BookingPageController> logger,
            IBookingNotificationDispatcher notificationDispatcher,
            IBookingService bookingService,
            IStripeService stripeService)
        {
            _service = service;
            _context = context;
            _configuration = configuration;
            _logger = logger;
            _notificationDispatcher = notificationDispatcher;
            _bookingService = bookingService;
            _stripeService = stripeService;
        }

        [HttpGet("services/{locationId}")]
        public async Task<ActionResult<List<Models.Service>>> GetServices(Guid locationId)
        {
            var services = await _service.GetServicesAsync(locationId);
            return Ok(services);
        }

        [HttpPost("masters")]
        public async Task<ActionResult<List<MasterWithPrices>>> GetAvailableMasters([FromBody] MasterRequest request)
        {
            if (request?.ServiceIds == null || !request.ServiceIds.Any())
                return BadRequest("Select at least one service");

            if (request.LocationId == Guid.Empty)
                return BadRequest("Select a location");

            try
            {
                var masters = await _service.GetAvailableMastersWithPricesAsync(
                    request.ServiceIds,
                    request.PromoCode,
                    request.LocationId);

                return Ok(masters);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting available masters");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("slots")]
        public async Task<ActionResult<List<AvailableSlot>>> GetAvailableSlots([FromBody] SlotRequest request)
        {
            if (request == null)
                return BadRequest("Invalid request");

            if (request.ServiceIds == null || !request.ServiceIds.Any())
                return BadRequest("ServiceIds are required");

            if (request.LocationId == Guid.Empty)
                return BadRequest("LocationId is required");

            try
            {
                var slots = await _service.GetAvailableSlotsAsync(
                    request.MasterId,
                    request.ServiceIds,
                    request.SelectedDate,
                    request.SlotIntervalMinutes,
                    request.LocationId);

                return Ok(slots);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting available slots");
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpPost("total")]
        public async Task<ActionResult<BookingPriceCalculation>> CalculateTotal([FromBody] TotalCalculationRequest request)
        {
            if (request?.ServiceIds == null || !request.ServiceIds.Any())
                return BadRequest("Select at least one service");

            var calculation = await _service.CalculateTotalWithPrepaymentAsync(request.ServiceIds, request.PromoCode);
            return Ok(calculation);
        }
[HttpPost("create")]
public async Task<ActionResult> CreateBooking([FromBody] BookingCreateUpdatePayload request)
{
    if (!ModelState.IsValid)
    {
        _logger.LogError("Model validation failed: {@Errors}",
            ModelState.Values.SelectMany(v => v.Errors));
        return BadRequest(ModelState);
    }

    try
    {
        _logger.LogInformation("Creating booking via BookingPage with request: {@Request}", request);

        // Get the selected services to calculate total duration
        var selectedServices = await _context.Services
            .Where(s => request.ServiceIds.Contains(s.Id))
            .ToListAsync();

        if (!selectedServices.Any())
        {
            return BadRequest(new { error = "Selected services not found" });
        }

        // Calculate total duration from services
        int totalServicesDuration = selectedServices.Sum(s => s.DurationMinutes);
        _logger.LogInformation("Total services duration: {TotalDuration} minutes", totalServicesDuration);

        // Get location for buffer time
        var location = await _context.LocationSettings.FindAsync(request.LocationId);
        if (location == null)
        {
            return BadRequest(new { error = $"Location with ID {request.LocationId} not found" });
        }

        // Calculate correct end time based on service durations + buffer
        var calculatedEndTime = request.StartTime.AddMinutes(totalServicesDuration + location.BufferTime);

        _logger.LogInformation("BookingPage end time calculation - Original: {OriginalEndTime}, Calculated: {CalculatedEndTime}, " +
                              "TotalDuration: {TotalDuration}, Buffer: {Buffer}",
            request.EndTime, calculatedEndTime, totalServicesDuration, location.BufferTime);

        // Override the request end time with calculated value
        request.EndTime = calculatedEndTime;

        // Handle client creation/retrieval
        Client? client = null;
        int? clientId = request.ClientId;

        if (!clientId.HasValue && !string.IsNullOrEmpty(request.CustomerName) && !string.IsNullOrEmpty(request.CustomerPhone))
        {
            if (request.LocationId == Guid.Empty)
            {
                return BadRequest(new { error = "LocationId is required for client creation" });
            }

            var normalizedPhone = PhoneNumberHelper.NormalizeForStorage(request.CustomerPhone);
            request.CustomerPhone = normalizedPhone;

            client = await _context.Clients.FindByPhoneAsync(request.CustomerPhone, request.LocationId);
            if (client == null)
            {
                client = await _context.Clients.FindByPhoneAsync(request.CustomerPhone);
            }

            if (client == null)
            {
                var locationExists = await _context.LocationSettings.AnyAsync(l => l.Id == request.LocationId);
                if (!locationExists)
                {
                    return BadRequest(new { error = $"Location with ID {request.LocationId} not found" });
                }

                client = new Client
                {
                    FullName = request.CustomerName,
                    PhoneNumber = normalizedPhone,
                    Email = request.CustomerEmail,
                    LocationId = request.LocationId
                };
                _context.Clients.Add(client);
                await _context.SaveChangesAsync();
                _logger.LogInformation("Created new client: ID={ClientId}, Email={Email}, Phone={Phone}", 
                    client.Id, client.Email, client.PhoneNumber);
            }
            else
            {
                client.FullName = request.CustomerName;
                if (!string.IsNullOrEmpty(request.CustomerEmail))
                {
                    client.Email = request.CustomerEmail;
                }
                if (!PhoneNumberHelper.AreEquivalent(client.PhoneNumber, normalizedPhone))
                {
                    client.PhoneNumber = normalizedPhone;
                }
                _context.Clients.Update(client);
                await _context.SaveChangesAsync();
                _logger.LogInformation("Updated existing client: ID={ClientId}, Email={Email}, Phone={Phone}", 
                    client.Id, client.Email, client.PhoneNumber);
            }

            clientId = client.Id;
        }
        else if (clientId.HasValue)
        {
            client = await _context.Clients.FindAsync(clientId.Value);
            if (client == null)
            {
                return BadRequest(new { error = "Client not found" });
            }
        }

        // Calculate price with best discounts
        decimal calculatedPrice;
        if (clientId.HasValue)
        {
            calculatedPrice = await _service.CalculatePriceWithBestDiscountAsync(
                request.ServiceIds,
                clientId,
                request.PromoCode,
                request.LocationId);
        }
        else
        {
            calculatedPrice = await _service.CalculateTotalAsync(request.ServiceIds, request.PromoCode);
        }

        request.ClientId = clientId;
        request.TotalPrice = calculatedPrice;

        var createResult = await _bookingService.CreateBookingAsync(request);
        if (!createResult.IsSuccess || createResult.Data == null)
        {
            return StatusCode((int)createResult.StatusCode, new { error = createResult.ErrorMessage });
        }

        var booking = createResult.Data;
        _logger.LogInformation("Booking created successfully via BookingPage with ID: {BookingId}, EndTime: {EndTime}",
            booking.Id, booking.EndTime);

        var response = new
        {
            BookingId = booking.Id,
            TotalPrice = booking.TotalPrice,
            Status = booking.Status.ToString().ToLower(),
            CustomerName = client?.FullName ?? request.CustomerName,
            CustomerPhone = client?.PhoneNumber ?? request.CustomerPhone,
            CustomerEmail = client?.Email ?? request.CustomerEmail,
            StartTime = booking.StartTime,
            EndTime = booking.EndTime
        };

        return Ok(response);
    }
    catch (DbUpdateException dbEx)
    {
        _logger.LogError(dbEx, "Database update error while creating booking");
        if (dbEx.InnerException is PostgresException pgEx)
        {
            _logger.LogError("Postgres Error: SqlState={SqlState}, Message={Message}",
                pgEx.SqlState, pgEx.MessageText);
            return BadRequest(new
            {
                error = "Database error",
                details = pgEx.MessageText,
                sqlState = pgEx.SqlState
            });
        }
        return BadRequest(new
        {
            error = "Error saving to database",
            details = dbEx.InnerException?.Message ?? dbEx.Message
        });
    }
    catch (Exception ex)
    {
        _logger.LogError(ex, "Error creating booking");
        return StatusCode(500, new { error = "Internal server error", details = ex.Message });
    }
}

        [HttpPost("calculate-final-price")]
        public async Task<ActionResult<object>> CalculateFinalPrice([FromBody] FinalPriceCalculationRequest request)
        {
            try
            {
                if (!ModelState.IsValid)
                    return BadRequest(ModelState);

                var mastersWithPrices = await _service.GetAvailableMastersWithPricesAsync(
                    request.ServiceIds,
                    request.PromoCode,
                    request.LocationId);

                var master = mastersWithPrices.FirstOrDefault(m => m.Id == request.MasterId);

                if (master == null)
                {
                    return NotFound(new { message = "Master not found or not available for selected services" });
                }

                var response = new
                {
                    master.TotalPrice,
                    master.BasePrice,
                    master.DiscountAmount,
                    master.HasPromoCode,
                    master.PromoCode,
                    master.PriceBreakdown
                };

                return Ok(response);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error calculating final price");
                return StatusCode(500, new { message = "Error calculating price" });
            }
        }

        [HttpGet("booking/{id}")]
        public async Task<ActionResult<Booking>> GetBooking(Guid id)
        {
            var booking = await _context.Bookings
                .Include(b => b.Client)
                .Include(b => b.BookingServices)
                    .ThenInclude(bs => bs.Service)
                .Include(b => b.Master)
                .FirstOrDefaultAsync(b => b.Id == id);

            if (booking == null)
                return NotFound();

            return Ok(booking);
        }

        [HttpPost("no-show/{id}")]
        public async Task<IActionResult> MarkAsNoShow(Guid id)
        {
            var booking = await _context.Bookings
                .Include(b => b.Location)
                .FirstOrDefaultAsync(b => b.Id == id);

            if (booking == null)
                return NotFound();

            if (booking.StartTime > DateTime.UtcNow)
            {
                return BadRequest(new { error = "Appointment has not occurred yet" });
            }

            NoShowCaptureResult captureResult;
            try
            {
                captureResult = await _stripeService.CaptureNoShowPenaltyAsync(booking.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to charge penalty for booking {BookingId}", booking.Id);
                booking.Status = Booking.StatusType.NoShow;
                booking.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();
                return Ok(new
                {
                    message = "Booking marked as No-Show, but failed to charge penalty",
                    error = ex.Message
                });
            }

            booking.Status = Booking.StatusType.NoShow;
            booking.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            if (captureResult.Charged)
            {
                return Ok(new
                {
                    message = "Booking marked as No-Show, penalty charged",
                    penaltyAmount = captureResult.Amount
                });
            }

            return Ok(new
            {
                message = "Booking marked as No-Show",
                penaltySkipped = captureResult.Skipped,
                penaltyNote = captureResult.Message
            });
        }
        [HttpPost("cancel/{id}")]
        public async Task<IActionResult> CancelBooking(Guid id)
        {
            try
            {
                var booking = await _context.Bookings
                    .Include(b => b.Location)
                    .Include(b => b.Client)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null)
                    return NotFound();

                // �������� ���� ��� ������� �����
                var bookingId = booking.Id;

                var stripeSettings = await _context.StripeSettings
                    .FirstOrDefaultAsync(s => s.LocationId == booking.LocationId && s.IsEnabled);

                if (stripeSettings != null && !string.IsNullOrEmpty(booking.StripePaymentIntentId))
                {
                    try
                    {
                        await _stripeService.CancelAuthorizationAsync(booking.Id);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Failed to cancel payment authorization for booking {BookingId}", booking.Id);
                    }
                }

                booking.Status = Booking.StatusType.Cancelled;
                booking.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                _notificationDispatcher.EnqueueCancellationEmail(bookingId);

                return Ok(new
                {
                    message = "Booking cancelled",
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error cancelling booking");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        /// <summary>
        /// Public Stripe config for online booking (publishable key only, no secrets).
        /// </summary>
        [HttpGet("stripe-public/{locationId}")]
        public async Task<ActionResult<object>> GetPublicStripeSettings(Guid locationId)
        {
            var location = await _context.LocationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == locationId && l.Status == LocationStatus.Active);

            if (location == null)
                return NotFound();

            var settings = await _context.StripeSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.LocationId == locationId);

            if (settings == null || !settings.IsEnabled)
            {
                return Ok(new
                {
                    id = 0,
                    locationId,
                    publishableKey = string.Empty,
                    isEnabled = false,
                    isTestMode = true,
                    depositAmount = 0m,
                });
            }

            return Ok(new
            {
                settings.Id,
                settings.LocationId,
                settings.PublishableKey,
                settings.IsEnabled,
                settings.IsTestMode,
                settings.DepositAmount,
                settings.LastTestedAt,
                settings.LastTestSuccessful,
            });
        }

        [HttpGet("location-by-slug/{slug}")]
        public async Task<ActionResult<object>> GetLocationBySlug(string slug)
        {
            var location = await _context.LocationSettings
                .AsNoTracking()
                .Include(l => l.Owner)
                .FirstOrDefaultAsync(l => l.Slug == slug);

            if (location == null)
                return NotFound();

            return Ok(new
            {
                location.Id,
                location.Name,
                location.Address,
                location.LogoUrl,
                location.Status,
                location.OwnerId,
                location.Slug,
                location.TimeZone,
                location.BufferTime,
                location.Phone,
                location.Email,
                location.GoogleReviewUrl,
                bookingButtonColor = location.Owner?.BookingButtonColor,
                bookingFont = location.Owner?.BookingFont,
            });
        }

        [HttpGet("business-by-slug/{businessSlug}")]
        public async Task<ActionResult<object>> GetBusinessBySlug(string businessSlug)
        {
            var owner = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.BookingSlug == businessSlug);

            if (owner == null)
                return NotFound();

            var locations = await _context.LocationSettings
                .AsNoTracking()
                .Where(l => l.OwnerId == owner.Id && l.Status == LocationStatus.Active)
                .OrderBy(l => l.Name)
                .Select(l => new
                {
                    l.Id,
                    l.Name,
                    l.Address,
                    l.LogoUrl,
                    l.Slug,
                    l.Status,
                    l.Phone,
                    l.Email,
                })
                .ToListAsync();

            if (!locations.Any())
                return NotFound();

            return Ok(new
            {
                bookingSlug = owner.BookingSlug,
                bookingButtonColor = owner.BookingButtonColor,
                bookingFont = owner.BookingFont,
                locations,
            });
        }

        [HttpGet("business-by-slug/{businessSlug}/location/{locationSlug}")]
        public async Task<ActionResult<object>> GetBusinessLocationBySlug(
            string businessSlug,
            string locationSlug)
        {
            var owner = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.BookingSlug == businessSlug);

            if (owner == null)
                return NotFound();

            var location = await _context.LocationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(l =>
                    l.OwnerId == owner.Id &&
                    l.Slug == locationSlug &&
                    l.Status == LocationStatus.Active);

            if (location == null)
                return NotFound();

            return Ok(new
            {
                location.Id,
                location.Name,
                location.Address,
                location.LogoUrl,
                location.Status,
                location.OwnerId,
                location.Slug,
                location.TimeZone,
                location.BufferTime,
                location.Phone,
                location.Email,
                location.GoogleReviewUrl,
                bookingButtonColor = owner.BookingButtonColor,
                bookingFont = owner.BookingFont,
            });
        }

        [HttpGet("location-metadata/{slug}")]
        public async Task<ActionResult<object>> GetLocationMetadata(string slug)
        {
            var location = await _context.LocationSettings
                .FirstOrDefaultAsync(l => l.Slug == slug && l.Status == LocationStatus.Active);

            if (location == null)
                return NotFound();

            return Ok(new
            {
                title = $"{location.Name} - Online booking",
                description = string.IsNullOrEmpty(location.Address)
                    ? $"Book a time at {location.Name}"
                    : $"{location.Name} at {location.Address}",
                imageUrl = location.LogoUrl ?? "",
                locationName = location.Name,
                locationAddress = location.Address
            });
        }

        /// <summary>
        /// Public path segments used to pre-render SPA shells for static hosting.
        /// </summary>
        [HttpGet("static-spa-paths")]
        public async Task<ActionResult<object>> GetStaticSpaPaths()
        {
            var businessSlugs = await _context.Users
                .AsNoTracking()
                .Where(u => u.BookingSlug != null && u.BookingSlug != "")
                .Select(u => u.BookingSlug!)
                .Distinct()
                .ToListAsync();

            var bookingPaths = await (
                from l in _context.LocationSettings.AsNoTracking()
                join u in _context.Users.AsNoTracking() on l.OwnerId equals u.Id
                where l.Status == LocationStatus.Active
                      && l.Slug != null
                      && l.Slug != ""
                      && u.BookingSlug != null
                      && u.BookingSlug != ""
                select new { businessSlug = u.BookingSlug!, locationSlug = l.Slug! }
            ).Distinct().ToListAsync();

            var bookingSlugs = await _context.LocationSettings
                .AsNoTracking()
                .Where(l => l.Status == LocationStatus.Active && l.Slug != null && l.Slug != "")
                .Select(l => l.Slug!)
                .Distinct()
                .ToListAsync();

            var qrIdentifiers = await _context.Masters
                .AsNoTracking()
                .Where(m => m.IsActive && m.QrIdentifier != null && m.QrIdentifier != "")
                .Select(m => m.QrIdentifier)
                .Distinct()
                .ToListAsync();

            return Ok(new { businessSlugs, bookingPaths, bookingSlugs, qrIdentifiers });
        }
    }

    public class TotalCalculationRequest
    {
        public List<int> ServiceIds { get; set; } = new();
        public string? PromoCode { get; set; }
        public Guid LocationId { get; set; }
    }
}
