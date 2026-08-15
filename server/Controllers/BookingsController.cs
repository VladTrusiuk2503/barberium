using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.Data;
using server.Models;
using server.Services;
using System.ComponentModel.DataAnnotations;
using System.Net;

namespace server.Controllers
{
    [Route("api/bookings")]
    [ApiController]
    [Authorize]
    public class BookingController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<BookingController> _logger;
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly ICurrentUserContext _userContext;
        private readonly IWebSocketService _webSocketService;
        private readonly IBookingNotificationDispatcher _notificationDispatcher;
        private readonly IStripeService _stripeService;
        private readonly IMediaUrlResolver _mediaUrl;
        private readonly IClientService _clientService;

        public BookingController(
            ApplicationDbContext context,
            ILogger<BookingController> logger,
            ITimeZoneHelper timeZoneHelper,
            ICurrentUserContext userContext,
            IWebSocketService webSocketService,
            IBookingNotificationDispatcher notificationDispatcher,
            IStripeService stripeService,
            IMediaUrlResolver mediaUrl,
            IClientService clientService)
        {
            _context = context;
            _logger = logger;
            _timeZoneHelper = timeZoneHelper;
            _userContext = userContext;
            _webSocketService = webSocketService;
            _notificationDispatcher = notificationDispatcher;
            _stripeService = stripeService;
            _mediaUrl = mediaUrl;
            _clientService = clientService;
        }

        private Guid CurrentLocationId => _userContext.LocationId;

        private async Task NotifyBookingChangeAsync(string action, Guid? bookingId, Booking? booking = null)
        {
            try
            {
                var payload = booking;
                if (payload == null && bookingId.HasValue)
                {
                    payload = await _context.Bookings
                        .Include(b => b.Master)
                        .Include(b => b.Client)
                        .Include(b => b.BookingServices)
                            .ThenInclude(bs => bs.Service)
                        .FirstOrDefaultAsync(b => b.Id == bookingId.Value);
                }

                object? bookingPayload = payload != null
                    ? BookingDtoMapper.ToListDto(payload, _timeZoneHelper, _mediaUrl)
                    : null;

                var message = new BookingUpdateMessage
                {
                    Action = action,
                    Booking = bookingPayload,
                    BookingId = bookingId ?? payload?.Id,
                    Timestamp = DateTime.UtcNow
                };

                await _webSocketService.BroadcastBookingUpdateAsync(message);
                if (payload?.MasterId > 0)
                {
                    await _webSocketService.SendBookingToMasterAsync(payload.MasterId, message);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "WebSocket broadcast failed for action {Action}", action);
            }
        }

        [HttpGet]
        public async Task<ActionResult> GetBookings(
     [FromQuery][Required] DateTime startDate,
     [FromQuery][Required] DateTime endDate,
     [FromQuery] int? masterId = null,
     [FromQuery] string? timezone = null)
        {
            try
            {
                var startDateUtc = DateTime.SpecifyKind(startDate, DateTimeKind.Utc);
                var endDateUtc = DateTime.SpecifyKind(endDate, DateTimeKind.Utc);

                var locationId = CurrentLocationId;
                var query = _context.Bookings
                    .Include(b => b.Location)
                    .Include(b => b.Client)
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .Where(b => b.LocationId == locationId)
                    .Where(b => b.StartTime < endDateUtc && b.EndTime > startDateUtc);

                if (masterId.HasValue)
                {
                    query = query.Where(b => b.MasterId == masterId.Value);
                }

                var bookings = await query.ToListAsync();

                var result = bookings.Select(b => BookingDtoMapper.ToListDto(b, _timeZoneHelper, _mediaUrl)).ToList();

                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error fetching bookings");
                return StatusCode(500, "Failed to fetch bookings");
            }
        }

        [HttpGet("{id}")]
        public async Task<ActionResult> GetBookingById(Guid id)
        {
            try
            {
                var booking = await _context.Bookings
                    .Include(b => b.Location)
                    .Include(b => b.Client)
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null)
                {
                    return NotFound($"Booking with ID {id} not found");
                }

                if (booking.LocationId != CurrentLocationId)
                {
                    return Forbid();
                }

                return Ok(BookingDtoMapper.ToListDto(booking, _timeZoneHelper, _mediaUrl));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting booking by ID: {Id}", id);
                return StatusCode((int)HttpStatusCode.InternalServerError, "Failed to get booking");
            }
        }

        [HttpPost]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult> CreateBooking([FromBody] BookingCreateUpdatePayload request)
        {
            if (!ModelState.IsValid)
            {
                _logger.LogError("Model validation failed: {@Errors}",
                    ModelState.Values.SelectMany(v => v.Errors));
                foreach (var key in ModelState.Keys)
                {
                    var state = ModelState[key];
                    if (state.Errors.Any())
                    {
                        _logger.LogError("Error in field '{Key}': {@Errors}",
                            key, state.Errors.Select(e => e.ErrorMessage));
                    }
                }
                return BadRequest(ModelState);
            }

            try
            {
                _logger.LogInformation("Creating booking via BookingController with request: {@Request}", request);

                if (request.LocationId != CurrentLocationId)
                {
                    return Forbid();
                }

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
                    _logger.LogError("Location with ID {LocationId} not found", request.LocationId);
                    return BadRequest(new { error = $"Location with ID {request.LocationId} not found" });
                }

                // FIX: Calculate correct end time based on service durations + buffer
                var calculatedEndTime = request.StartTime.AddMinutes(totalServicesDuration + location.BufferTime);

                _logger.LogInformation("BookingController end time calculation - Original: {OriginalEndTime}, Calculated: {CalculatedEndTime}, " +
                                      "TotalDuration: {TotalDuration}, Buffer: {Buffer}",
                    request.EndTime, calculatedEndTime, totalServicesDuration, location.BufferTime);

                // Override the request end time with calculated value
                request.EndTime = calculatedEndTime;

                // Verify location exists
                var locationExists = await _context.LocationSettings.AnyAsync(l => l.Id == request.LocationId);
                if (!locationExists)
                {
                    _logger.LogError("Location with ID {LocationId} not found", request.LocationId);
                    return BadRequest(new { error = $"Location with ID {request.LocationId} not found" });
                }

                // Handle client creation/retrieval
                int? clientId = request.ClientId;
                Client? client = null;

                if (!clientId.HasValue &&
                    !string.IsNullOrEmpty(request.CustomerName) &&
                    !string.IsNullOrEmpty(request.CustomerPhone))
                {
                    client = await _clientService.GetOrCreateClientByPhoneAsync(
                        request.CustomerName,
                        request.CustomerPhone,
                        request.CustomerEmail,
                        request.LocationId);

                    if (client != null)
                    {
                        clientId = client.Id;
                        _logger.LogInformation("Resolved client for booking: ID={ClientId}, Phone={Phone}",
                            clientId, client.PhoneNumber);
                    }
                }
                else if (clientId.HasValue)
                {
                    client = await _context.Clients.FindAsync(clientId.Value);
                }

                // Use provided total price or calculate from services
                decimal totalPrice = request.TotalPrice;

                // Create booking with calculated end time
                var booking = new Booking
                {
                    StartTime = request.StartTime,
                    EndTime = request.EndTime, // Now contains correct calculated value
                    MasterId = request.MasterId,
                    ClientId = clientId,
                    TotalPrice = totalPrice,
                    LocationId = request.LocationId,
                    Status = Booking.StatusType.Confirmed,
                    PromoCode = request.PromoCode,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow,
                    BookingServices = new List<Models.BookingService>()
                };

                // Add booking services
                foreach (var serviceId in request.ServiceIds)
                {
                    var service = await _context.Services.FindAsync(serviceId);
                    if (service != null)
                    {
                        booking.BookingServices.Add(new Models.BookingService
                        {
                            ServiceId = serviceId,
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }

                _context.Bookings.Add(booking);
                await _context.SaveChangesAsync();

                _logger.LogInformation("Booking created successfully via BookingController with ID: {BookingId}, EndTime: {EndTime}",
                    booking.Id, booking.EndTime);

                await NotifyBookingChangeAsync("created", booking.Id);
                _notificationDispatcher.EnqueueCreationEmail(booking.Id);

                var response = new
                {
                    BookingId = booking.Id,
                    TotalPrice = booking.TotalPrice,
                    Status = booking.Status.ToString().ToLower(),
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
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Booking>> UpdateBooking(Guid id, [FromBody] BookingCreateUpdatePayload payload)
        {
            try
            {
                _logger.LogInformation("Updating booking {BookingId} via BookingController with payload: {@Payload}", id, payload);

                if (!ModelState.IsValid)
                {
                    return BadRequest(ModelState);
                }

                // Get the selected services to calculate total duration
                var selectedServices = await _context.Services
                    .Where(s => payload.ServiceIds.Contains(s.Id))
                    .ToListAsync();

                if (!selectedServices.Any())
                {
                    return BadRequest(new { error = "Selected services not found" });
                }

                // Calculate total duration from services
                int totalServicesDuration = selectedServices.Sum(s => s.DurationMinutes);
                _logger.LogInformation("Total services duration for update: {TotalDuration} minutes", totalServicesDuration);

                // Get location for buffer time
                var location = await _context.LocationSettings.FindAsync(payload.LocationId);
                if (location == null)
                {
                    return BadRequest(new { error = $"Location with ID {payload.LocationId} not found" });
                }

                // Calculate correct end time based on service durations + buffer
                var calculatedEndTime = payload.StartTime.AddMinutes(totalServicesDuration + location.BufferTime);

                _logger.LogInformation("Update end time calculation - Original: {OriginalEndTime}, Calculated: {CalculatedEndTime}, " +
                                      "TotalDuration: {TotalDuration}, Buffer: {Buffer}",
                    payload.EndTime, calculatedEndTime, totalServicesDuration, location.BufferTime);

                // Get existing booking with client
                var booking = await _context.Bookings
                    .Include(b => b.BookingServices)
                    .Include(b => b.Client)  // �������: �������� Client
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null)
                {
                    return NotFound($"Booking with ID {id} not found");
                }

                if (booking.LocationId != CurrentLocationId || payload.LocationId != CurrentLocationId)
                {
                    return Forbid();
                }

                // Resolve client by phone or ID
                if (!string.IsNullOrEmpty(payload.CustomerPhone) &&
                    !string.IsNullOrEmpty(payload.CustomerName))
                {
                    var resolvedClient = await _clientService.GetOrCreateClientByPhoneAsync(
                        payload.CustomerName,
                        payload.CustomerPhone,
                        payload.CustomerEmail,
                        payload.LocationId);

                    if (resolvedClient != null)
                    {
                        booking.ClientId = resolvedClient.Id;
                        _logger.LogInformation("Resolved client for booking update: ID={ClientId}, Name={Name}, Phone={Phone}",
                            resolvedClient.Id, resolvedClient.FullName, resolvedClient.PhoneNumber);
                    }
                }
                else if (payload.ClientId.HasValue)
                {
                    booking.ClientId = payload.ClientId.Value;
                }

                // Validate end time
                if (calculatedEndTime == default || calculatedEndTime <= payload.StartTime)
                {
                    return BadRequest("Invalid end time provided");
                }

                // Check for overlapping bookings if time or master changed
                if (booking.MasterId != payload.MasterId ||
                    booking.StartTime != payload.StartTime ||
                    booking.EndTime != calculatedEndTime)
                {
                    var overlappingBooking = await _context.Bookings
                        .Where(b => b.Id != id)
                        .Where(b => b.MasterId == payload.MasterId)
                        .Where(b => b.Status != Booking.StatusType.Cancelled && b.Status != Booking.StatusType.NoShow)
                        .Where(b => b.StartTime < calculatedEndTime && b.EndTime > payload.StartTime)
                        .FirstOrDefaultAsync();

                    if (overlappingBooking != null)
                    {
                        return BadRequest("Time slot is already booked");
                    }
                }

                // Update booking with calculated end time
                booking.StartTime = payload.StartTime;
                booking.EndTime = calculatedEndTime;
                booking.MasterId = payload.MasterId;
                booking.TotalPrice = payload.TotalPrice;
                booking.PromoCode = payload.PromoCode;
                booking.UpdatedAt = DateTime.UtcNow;

                // Update services
                if (payload.ServiceIds != null)
                {
                    // ��������� ���� ������
                    booking.BookingServices.Clear();

                    // ������ ��� ������
                    foreach (var serviceId in payload.ServiceIds)
                    {
                        booking.BookingServices.Add(new Models.BookingService
                        {
                            BookingId = booking.Id,
                            ServiceId = serviceId,
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }

                _context.Bookings.Update(booking);
                await _context.SaveChangesAsync();

                _logger.LogInformation("Booking {BookingId} updated successfully with ClientId={ClientId}, EndTime={EndTime}",
                    id, booking.ClientId, booking.EndTime);

                // Reload booking with includes for response
                booking = await _context.Bookings
                    .Include(b => b.Location)
                    .Include(b => b.Master)
                    .Include(b => b.Client)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking != null)
                {
                    await NotifyBookingChangeAsync("updated", booking.Id, booking);
                }
                var response = new
                {
                    booking.Id,
                    booking.ClientId,
                    Client = booking.Client != null ? new
                    {
                        booking.Client.Id,
                        booking.Client.FullName,
                        booking.Client.PhoneNumber,
                    } : null,
                    CustomerName = booking.Client?.FullName ?? string.Empty,
                    CustomerPhone = booking.Client?.PhoneNumber ?? string.Empty,
                    booking.StartTime,
                    booking.EndTime,
                    booking.MasterId,
                    Master = booking.Master != null ? new
                    {
                        booking.Master.Id,
                        booking.Master.Name,
                        booking.Master.AvatarUrl
                    } : null,
                    booking.TotalPrice,
                    Status = booking.Status.ToString(),
                    BookingServices = booking.BookingServices.Select(bs => new
                    {
                        bs.Id,
                        bs.ServiceId,
                        bs.Price,
                        ServiceName = bs.Service?.Name ?? "Unknown",
                        DurationMinutes = bs.Service?.DurationMinutes ?? 0
                    }).ToList(),
                    booking.PromoCode,
                    booking.CreatedAt,
                    booking.UpdatedAt
                };

                return Ok(response);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating booking with ID: {Id}", id);
                return StatusCode((int)HttpStatusCode.InternalServerError, new { error = "Failed to update booking", message = ex.Message });
            }
        }
        [HttpPost("{id}/status")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult> UpdateBookingStatus(Guid id, [FromQuery][Required] Booking.StatusType status)
        {
            try
            {
                var booking = await _context.Bookings
                    .Include(b => b.Location)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null) return NotFound();

                if (booking.LocationId != CurrentLocationId)
                {
                    return Forbid();
                }

                if (!IsValidStatusTransition(booking.Status, status))
                    return BadRequest("Invalid transition");

                var previousStatus = booking.Status;

                NoShowCaptureResult? noShowCapture = null;
                if (status == Booking.StatusType.NoShow)
                    noShowCapture = await _stripeService.CaptureNoShowPenaltyAsync(booking.Id);

                booking.Status = status;
                booking.UpdatedAt = DateTime.UtcNow;

                await _context.SaveChangesAsync();

                if (status == Booking.StatusType.Cancelled && previousStatus != Booking.StatusType.Cancelled)
                    _notificationDispatcher.EnqueueCancellationEmail(booking.Id);

                if (status == Booking.StatusType.Completed && previousStatus != Booking.StatusType.Completed)
                    _notificationDispatcher.EnqueueCompletionEmail(booking.Id);

                var updated = await _context.Bookings
                    .Include(b => b.Location)
                    .Include(b => b.Client)
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .FirstOrDefaultAsync(b => b.Id == id);

                var dto = updated != null
                    ? BookingDtoMapper.ToListDto(updated, _timeZoneHelper, _mediaUrl)
                    : BookingDtoMapper.ToListDto(booking, _timeZoneHelper, _mediaUrl);

                await NotifyBookingChangeAsync("status_changed", updated?.Id ?? booking.Id, updated ?? booking);

                if (noShowCapture?.Charged == true)
                {
                    return Ok(new
                    {
                        booking = dto,
                        noShowPenalty = new
                        {
                            charged = true,
                            amount = noShowCapture.Amount,
                            message = noShowCapture.Message
                        }
                    });
                }

                return Ok(dto);
            }
            catch (InvalidOperationException ex)
            {
                _logger.LogWarning(ex, "Stripe no-show capture failed for booking {Id}", id);
                return BadRequest(new { error = "Stripe payment failed", message = ex.Message });
            }
            catch (Stripe.StripeException sEx)
            {
                _logger.LogError(sEx, "Stripe error for booking {Id}", id);
                return BadRequest(new { error = "Stripe payment failed", message = sEx.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating booking status {Id}", id);
                return StatusCode(500, "Internal server error");
            }
        }

        private bool IsValidStatusTransition(Booking.StatusType currentStatus, Booking.StatusType newStatus)
        {
            if (currentStatus == newStatus)
            {
                return true;
            }

            var allowedTransitions = new Dictionary<Booking.StatusType, Booking.StatusType[]>
            {
                [Booking.StatusType.Pending] = new[] { Booking.StatusType.Confirmed, Booking.StatusType.Cancelled },
                [Booking.StatusType.Confirmed] = new[] { Booking.StatusType.Completed, Booking.StatusType.Cancelled, Booking.StatusType.NoShow },
                [Booking.StatusType.Completed] = new Booking.StatusType[] { },
                [Booking.StatusType.Cancelled] = new[] { Booking.StatusType.Confirmed },
                [Booking.StatusType.NoShow] = new[] { Booking.StatusType.Cancelled }
            };

            return allowedTransitions.ContainsKey(currentStatus) &&
                   allowedTransitions[currentStatus].Contains(newStatus);
        }
        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult> DeleteBooking(Guid id)
        {
            try
            {
                _logger.LogInformation("Attempting to delete booking with ID: {BookingId}", id);

                var booking = await _context.Bookings
                    .Include(b => b.BookingServices)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null)
                {
                    _logger.LogWarning("Booking with ID {BookingId} not found for deletion", id);
                    return NotFound($"Booking with ID {id} not found");
                }

                if (booking.LocationId != CurrentLocationId)
                {
                    return Forbid();
                }

                // Optional: Check if booking can be deleted based on status
                // You might want to restrict deletion of completed or past bookings
                if (booking.Status == Booking.StatusType.Completed)
                {
                    return BadRequest("Cannot delete completed bookings");
                }

                // Remove related BookingServices first (though cascade delete should handle this)
                if (booking.BookingServices != null && booking.BookingServices.Any())
                {
                    _context.BookingServices.RemoveRange(booking.BookingServices);
                }

                // Remove the booking
                _context.Bookings.Remove(booking);
                await _context.SaveChangesAsync();

                await NotifyBookingChangeAsync("deleted", id);

                _logger.LogInformation("Successfully deleted booking with ID: {BookingId}", id);

                return Ok(new
                {
                    message = "Booking deleted successfully",
                    bookingId = id
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting booking with ID: {Id}", id);
                return StatusCode((int)HttpStatusCode.InternalServerError, "Failed to delete booking");
            }
        }
        // BookingController.cs

        [HttpGet("check-availability")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult> CheckAvailability(
            [FromQuery] int masterId,
            [FromQuery] DateTime startTime,
            [FromQuery] DateTime endTime,
            [FromQuery] Guid locationId,
            [FromQuery] Guid? excludedBookingId = null)
        {
            try
            {
                if (locationId != CurrentLocationId)
                {
                    return Forbid();
                }

                _logger.LogInformation("Checking availability for master {MasterId} from {StartTime} to {EndTime} at location {LocationId}",
                    masterId, startTime, endTime, locationId);

                // �������� ������� ��� ��������� ����
                var location = await _context.LocationSettings.FindAsync(locationId);
                if (location == null)
                {
                    return BadRequest(new { error = "Location not found", isAvailable = false });
                }

                // ���������� ���� � UTC ���� �������
                var startTimeUtc = startTime.Kind == DateTimeKind.Utc
                    ? startTime
                    : _timeZoneHelper.ConvertToUtc(startTime, location.TimeZone);

                var endTimeUtc = endTime.Kind == DateTimeKind.Utc
                    ? endTime
                    : _timeZoneHelper.ConvertToUtc(endTime, location.TimeZone);

                // ������ ����� ��� �������� ��������
                var query = _context.Bookings
                    .Where(b => b.MasterId == masterId)
                    .Where(b => b.LocationId == locationId)
                    .Where(b => b.Status != Booking.StatusType.Cancelled &&
                               b.Status != Booking.StatusType.NoShow);

                // ��������� �������� ����� ���� �� ���������
                if (excludedBookingId.HasValue)
                {
                    query = query.Where(b => b.Id != excludedBookingId.Value);
                }

                var bookings = await query.ToListAsync();

                // ���������� ���������� � ����������� ��������� ����
                var overlappingBooking = bookings.FirstOrDefault(b =>
                    // ����� ����� ���������� �� ��� ��������� + ����� ����
                    (startTimeUtc < b.EndTime.AddMinutes(location.BufferTime) &&
                     endTimeUtc > b.StartTime) ||
                    // ����� ����� ���������� �� ��� ��������� + ����� �����
                    (startTimeUtc < b.EndTime &&
                     endTimeUtc > b.StartTime.AddMinutes(-location.BufferTime)) ||
                    // ����� ����� �������� ��������� �������� � ��������
                    (startTimeUtc <= b.StartTime.AddMinutes(-location.BufferTime) &&
                     endTimeUtc >= b.EndTime.AddMinutes(location.BufferTime))
                );

                if (overlappingBooking != null)
                {
                    var overlapStart = _timeZoneHelper.ConvertToLocationTime(overlappingBooking.StartTime, location.TimeZone);
                    var overlapEnd = _timeZoneHelper.ConvertToLocationTime(overlappingBooking.EndTime, location.TimeZone);

                    _logger.LogWarning("Time slot not available: overlaps with booking {BookingId} from {Start} to {End}",
                        overlappingBooking.Id, overlapStart, overlapEnd);

                    return Ok(new
                    {
                        isAvailable = false,
                        message = $"Time slot is not available. Overlaps with booking from {overlapStart:HH:mm} to {overlapEnd:HH:mm}",
                        conflictingBooking = new
                        {
                            id = overlappingBooking.Id,
                            startTime = overlapStart,
                            endTime = overlapEnd
                        }
                    });
                }

                _logger.LogInformation("Time slot is available");
                return Ok(new { isAvailable = true, message = "Time slot is available" });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error checking availability");
                return StatusCode(500, new { error = "Failed to check availability", isAvailable = false });
            }
        }

    }
}