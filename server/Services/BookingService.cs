using Microsoft.EntityFrameworkCore;
using System.Net;
using server.Models;
using server.Data;
namespace server.Services
{
    public interface IBookingService
    {
        Task<Result<IEnumerable<Booking>>> GetBookingsAsync(DateTime startDate, DateTime endDate, int? masterId = null);
        Task<Result<Booking>> GetBookingByIdAsync(Guid id);
        Task<Result<bool>> DeleteBookingAsync(Guid id);
        Task<Result<Booking>> CreateBookingAsync(BookingCreateUpdatePayload payload);
        Task<Result<Booking>> UpdateBookingAsync(Guid id, BookingCreateUpdatePayload payload);
        Task<Result<Booking>> UpdateBookingStatusAsync(Guid id, Booking.StatusType status);
        Task<Result<bool>> CheckAvailabilityAsync(
            int masterId,
            DateTime startTime,
            DateTime endTime,
            Guid locationId,
            Guid? excludedBookingId = null);
        Task<Result<bool>> CheckTimeSlotAvailabilityInTimeZoneAsync(
    int masterId,
    DateTime startTimeUtc,
    DateTime endTimeUtc,
    Guid locationId,
    Guid? excludedBookingId = null);
        Task<Result<bool>> CheckTimeSlotAvailabilityAsync(int masterId, DateTime startTime, DateTime endTime, Guid? excludedBookingId = null);
    }
    public class BookingService : IBookingService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<BookingService> _logger;
        private readonly IWebSocketService _webSocketService; 
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly IClientService _clientService;
        private readonly IBookingNotificationDispatcher _notificationDispatcher;
        private readonly IMediaUrlResolver _mediaUrl;
        private readonly IWebPushService _webPushService;

        public BookingService(
            ApplicationDbContext context,
            ILogger<BookingService> logger,
            IWebSocketService webSocketService,
            ITimeZoneHelper timeZoneHelper,
            IClientService clientService,
            IBookingNotificationDispatcher notificationDispatcher,
            IMediaUrlResolver mediaUrl,
            IWebPushService webPushService)
        {
            _context = context;
            _logger = logger;
            _webSocketService = webSocketService;
            _timeZoneHelper = timeZoneHelper;
            _clientService = clientService;
            _notificationDispatcher = notificationDispatcher;
            _mediaUrl = mediaUrl;
            _webPushService = webPushService;
        }
        public async Task<Result<IEnumerable<Booking>>> GetBookingsAsync(
            DateTime startDate, DateTime endDate, int? masterId = null)
        {
            try
            {
                var query = _context.Bookings
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .Where(b => b.StartTime < endDate && b.EndTime > startDate);
                if (masterId.HasValue)
                {
                    query = query.Where(b => b.MasterId == masterId.Value);
                }
                var bookings = await query.ToListAsync();
                return Result<IEnumerable<Booking>>.Success(bookings);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error fetching bookings");
                return Result<IEnumerable<Booking>>.Failure("Failed to fetch bookings", HttpStatusCode.InternalServerError);
            }
        }
        public async Task<Result<Booking>> GetBookingByIdAsync(Guid id)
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
                    return Result<Booking>.Failure($"Booking with ID {id} not found", HttpStatusCode.NotFound);
                }
                return Result<Booking>.Success(booking);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting booking by ID: {Id}", id);
                return Result<Booking>.Failure("Failed to get booking", HttpStatusCode.InternalServerError);
            }
        }

        public async Task<Result<Booking>> CreateBookingAsync(BookingCreateUpdatePayload payload)
        {
            try
            {
                _logger.LogInformation("Creating booking with payload: {@Payload}", payload);

                // Validate master exists
                var masterExists = await _context.Masters.AnyAsync(m => m.Id == payload.MasterId);
                if (!masterExists)
                {
                    return Result<Booking>.Failure($"Master with ID {payload.MasterId} not found", HttpStatusCode.BadRequest);
                }

                // Validate and get services
                List<Service> selectedServices = new List<Service>();
                if (payload.ServiceIds != null && payload.ServiceIds.Any())
                {
                    selectedServices = await _context.Services
                        .Where(s => payload.ServiceIds.Contains(s.Id))
                        .ToListAsync();

                    if (!selectedServices.Any())
                    {
                        return Result<Booking>.Failure("Selected services not found", HttpStatusCode.BadRequest);
                    }
                }
                else
                {
                    return Result<Booking>.Failure("At least one service must be selected", HttpStatusCode.BadRequest);
                }

                // Calculate total duration from services
                int totalServicesDuration = selectedServices.Sum(s => s.DurationMinutes);
                _logger.LogInformation("Total services duration: {TotalDuration} minutes", totalServicesDuration);

                // Validate end time
                if (payload.EndTime == default || payload.EndTime <= payload.StartTime)
                {
                    return Result<Booking>.Failure("Invalid end time provided", HttpStatusCode.BadRequest);
                }

                // Get location for timezone and buffer time
                var location = await _context.LocationSettings.FindAsync(payload.LocationId);
                if (location == null)
                {
                    return Result<Booking>.Failure($"Location with ID {payload.LocationId} not found", HttpStatusCode.BadRequest);
                }

                // Convert times to UTC
                var startTimeUtc = payload.StartTime.Kind == DateTimeKind.Utc
                    ? payload.StartTime
                    : _timeZoneHelper.ConvertToUtc(payload.StartTime, location.TimeZone);

                var endTimeUtc = payload.EndTime.Kind == DateTimeKind.Utc
                    ? payload.EndTime
                    : _timeZoneHelper.ConvertToUtc(payload.EndTime, location.TimeZone);

                // FIX: Calculate correct end time based on service durations + buffer
                var calculatedEndTimeUtc = startTimeUtc.AddMinutes(totalServicesDuration + location.BufferTime);

                _logger.LogInformation("End time calculation - Original: {OriginalEndTime}, Calculated: {CalculatedEndTime}, " +
                                      "TotalDuration: {TotalDuration}, Buffer: {Buffer}",
                    endTimeUtc, calculatedEndTimeUtc, totalServicesDuration, location.BufferTime);

                // Use calculated end time instead of provided one
                endTimeUtc = calculatedEndTimeUtc;

                // Check availability with calculated end time
                var availabilityResult = await CheckTimeSlotAvailabilityInTimeZoneAsync(
                    payload.MasterId,
                    startTimeUtc,
                    endTimeUtc,
                    payload.LocationId);

                if (!availabilityResult.IsSuccess)
                {
                    return Result<Booking>.Failure(availabilityResult.ErrorMessage, availabilityResult.StatusCode);
                }

                // Calculate final price with promo code if applicable
                decimal finalPrice = payload.TotalPrice;
                if (!string.IsNullOrEmpty(payload.PromoCode))
                {
                    var promoResult = await ApplyPromoCodeAsync(payload.PromoCode, payload.TotalPrice);
                    if (promoResult.IsSuccess)
                    {
                        finalPrice = promoResult.Data;
                    }
                }

                // Check against location schedule
                var scheduleResult = await CheckAgainstLocationScheduleAsync(
                    payload.MasterId,
                    startTimeUtc,
                    endTimeUtc,
                    payload.LocationId);

                if (!scheduleResult.IsSuccess)
                {
                    return Result<Booking>.Failure(scheduleResult.ErrorMessage, scheduleResult.StatusCode);
                }

                // Create booking entity
                var booking = new Booking
                {
                    StartTime = startTimeUtc,
                    EndTime = endTimeUtc, // Using calculated end time
                    MasterId = payload.MasterId,
                    ClientId = payload.ClientId,
                    LocationId = payload.LocationId,
                    TotalPrice = finalPrice,
                    Status = Booking.StatusType.Confirmed,
                    PromoCode = payload.PromoCode,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow,
                    BookingServices = new List<Models.BookingService>()
                };

                // Add booking services
                booking.BookingServices = selectedServices.Select(service => new Models.BookingService
                {
                    ServiceId = service.Id,
                    Booking = booking,
                    CreatedAt = DateTime.UtcNow
                }).ToList();

                _context.Bookings.Add(booking);
                _logger.LogInformation("Booking state before save: Id={Id}, State={State}",
                    booking.Id, _context.Entry(booking).State);

                await _context.SaveChangesAsync();

                // Update client statistics if client exists
                if (payload.ClientId.HasValue)
                {
                    await _clientService.UpdateClientStatistics(payload.ClientId.Value);
                }

                try
                {
                    var fullBooking = await GetBookingByIdAsync(booking.Id);
                    if (fullBooking.IsSuccess && fullBooking.Data != null)
                    {
                        await NotifyBookingChangeAsync("created", fullBooking.Data);
                    }
                }
                catch (Exception broadcastEx)
                {
                    _logger.LogError(broadcastEx, "Error broadcasting booking creation");
                }

                _logger.LogInformation("Booking created successfully with ID: {BookingId}, EndTime: {EndTime}",
                    booking.Id, booking.EndTime);

                _notificationDispatcher.EnqueueCreationEmail(booking.Id);

                return Result<Booking>.Success(booking);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating booking");
                return Result<Booking>.Failure("Failed to create booking", HttpStatusCode.InternalServerError);
            }
        }



        public async Task<Result<bool>> CheckTimeSlotAvailabilityInTimeZoneAsync(
            int masterId,
            DateTime startTimeUtc,
            DateTime endTimeUtc,
            Guid locationId,
            Guid? excludedBookingId = null)
        {
            try
            {
                var location = await _context.LocationSettings.FindAsync(locationId);
                if (location == null)
                {
                    return Result<bool>.Failure($"Location with ID {locationId} not found", HttpStatusCode.BadRequest);
                }

                var startTimeLocation = _timeZoneHelper.ConvertToLocationTime(startTimeUtc, location.TimeZone);
                var endTimeLocation = _timeZoneHelper.ConvertToLocationTime(endTimeUtc, location.TimeZone);

                _logger.LogInformation("Checking availability for master {MasterId} at location {LocationId} ({TimeZone}) with buffer time {BufferTime} minutes",
                    masterId, locationId, location.TimeZone, location.BufferTime);
                _logger.LogInformation("UTC time: {StartUtc} - {EndUtc}", startTimeUtc, endTimeUtc);
                _logger.LogInformation("Location time: {StartLocation} - {EndLocation}", startTimeLocation, endTimeLocation);

                var currentLocationTime = _timeZoneHelper.GetCurrentLocationTime(location.TimeZone);
                if (startTimeLocation < currentLocationTime)
                {
                    return Result<bool>.Failure(
                        "Cannot book in the past",
                        HttpStatusCode.BadRequest);
                }

                var query = _context.Bookings
                    .Where(b => b.MasterId == masterId)
                    .Where(b => b.LocationId == locationId)
                    .Where(b => b.Status != Booking.StatusType.Cancelled && b.Status != Booking.StatusType.NoShow);

                if (excludedBookingId.HasValue)
                {
                    query = query.Where(b => b.Id != excludedBookingId.Value);
                }

                // Apply buffer time to existing bookings when checking for overlaps
                // We need to consider that each existing booking has a buffer period after it ends
                // and before it starts (for the next booking)
                var allBookings = await query.ToListAsync();

                var overlappingBooking = allBookings.FirstOrDefault(b =>
                    // Check if new booking starts during an existing booking's buffer period after it ends
                    (startTimeUtc < b.EndTime.AddMinutes(location.BufferTime) && endTimeUtc > b.StartTime) ||
                    // Check if new booking ends during an existing booking's buffer period before it starts
                    (startTimeUtc < b.EndTime && endTimeUtc > b.StartTime.AddMinutes(-location.BufferTime)) ||
                    // Check if new booking completely contains an existing booking with its buffers
                    (startTimeUtc <= b.StartTime.AddMinutes(-location.BufferTime) && endTimeUtc >= b.EndTime.AddMinutes(location.BufferTime))
                );

                if (overlappingBooking != null)
                {
                    var overlapStart = _timeZoneHelper.ConvertToLocationTime(overlappingBooking.StartTime, location.TimeZone);
                    var overlapEnd = _timeZoneHelper.ConvertToLocationTime(overlappingBooking.EndTime, location.TimeZone);

                    return Result<bool>.Failure(
                        $"Time slot is not available. Need {location.BufferTime} minutes buffer between bookings. " +
                        $"Overlaps with booking from {overlapStart:HH:mm} to {overlapEnd:HH:mm} (location time)",
                        HttpStatusCode.BadRequest);
                }

                var blocked = await _context.MasterTimeBlocks
                    .Where(b => b.MasterId == masterId &&
                                b.LocationId == locationId &&
                                b.StartTime < endTimeUtc &&
                                b.EndTime > startTimeUtc)
                    .FirstOrDefaultAsync();

                if (blocked != null)
                {
                    var blockStart = _timeZoneHelper.ConvertToLocationTime(blocked.StartTime, location.TimeZone);
                    var blockEnd = _timeZoneHelper.ConvertToLocationTime(blocked.EndTime, location.TimeZone);
                    return Result<bool>.Failure(
                        $"Barber is unavailable from {blockStart:HH:mm} to {blockEnd:HH:mm}" +
                        (string.IsNullOrWhiteSpace(blocked.Reason) ? "" : $" ({blocked.Reason})"),
                        HttpStatusCode.BadRequest);
                }

                return Result<bool>.Success(true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error checking time slot availability");
                return Result<bool>.Failure("Failed to check time slot availability", HttpStatusCode.InternalServerError);
            }
        }
        private async Task<Result<bool>> CheckAgainstLocationScheduleAsync(
            int masterId,
            DateTime startTimeUtc,
            DateTime endTimeUtc,
            Guid locationId)
        {
            try
            {
                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .FirstOrDefaultAsync(m => m.Id == masterId);

                if (master == null)
                {
                    return Result<bool>.Failure("Master not found", HttpStatusCode.NotFound);
                }

                var location = await _context.LocationSettings.FindAsync(locationId);
                if (location == null)
                {
                    return Result<bool>.Failure("Location not found", HttpStatusCode.NotFound);
                }

                var startTimeLocation = _timeZoneHelper.ConvertToLocationTime(startTimeUtc, location.TimeZone);
                // endTimeUtc includes buffer between bookings; validate appointment end without buffer
                var appointmentEndUtc = endTimeUtc.AddMinutes(-location.BufferTime);
                var appointmentEndLocation = _timeZoneHelper.ConvertToLocationTime(appointmentEndUtc, location.TimeZone);

                int dayOfWeek = startTimeLocation.DayOfWeek switch
                {
                    DayOfWeek.Monday => 1,
                    DayOfWeek.Tuesday => 2,
                    DayOfWeek.Wednesday => 3,
                    DayOfWeek.Thursday => 4,
                    DayOfWeek.Friday => 5,
                    DayOfWeek.Saturday => 6,
                    DayOfWeek.Sunday => 7,
                    _ => 0
                };

                var masterSchedule = master.WorkSchedule?
                    .FirstOrDefault(s => s.Day == dayOfWeek);

                if (masterSchedule == null || !masterSchedule.IsWorking ||
                    masterSchedule.Slots == null || !masterSchedule.Slots.Any())
                {
                    return Result<bool>.Failure(
                        $"Master is not working on {startTimeLocation.DayOfWeek}",
                        HttpStatusCode.BadRequest);
                }

                var localSlots = new List<(TimeSpan start, TimeSpan end)>();
                foreach (var slot in masterSchedule.Slots)
                {
                    if (!TimeSpan.TryParse(slot.StartTime, out var startTimeSpanUtc) ||
                        !TimeSpan.TryParse(slot.EndTime, out var endTimeSpanUtc))
                    {
                        _logger.LogWarning(
                            "Invalid time format in master schedule slot: StartTime={StartTime}, EndTime={EndTime}",
                            slot.StartTime, slot.EndTime);
                        continue;
                    }

                    localSlots.Add((
                        ConvertUtcTimeSpanToLocationTime(startTimeSpanUtc, location.TimeZone),
                        ConvertUtcTimeSpanToLocationTime(endTimeSpanUtc, location.TimeZone)));
                }

                if (!localSlots.Any())
                {
                    return Result<bool>.Failure(
                        "Master has no valid working hours configured for this day",
                        HttpStatusCode.BadRequest);
                }

                var isWithinWorkingHours = localSlots.Any(period =>
                    period.start <= startTimeLocation.TimeOfDay &&
                    period.end >= appointmentEndLocation.TimeOfDay);

                if (!isWithinWorkingHours)
                {
                    var hoursDisplay = string.Join(", ", localSlots.Select(s =>
                        $"{s.start:hh\\:mm}-{s.end:hh\\:mm}"));
                    return Result<bool>.Failure(
                        $"Booking time must be within master's working hours. Working hours: {hoursDisplay}",
                        HttpStatusCode.BadRequest);
                }

                return Result<bool>.Success(true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error checking against master schedule");
                return Result<bool>.Failure("Failed to validate against master schedule", HttpStatusCode.InternalServerError);
            }
        }

        private TimeSpan ConvertUtcTimeSpanToLocationTime(TimeSpan utcTime, string timeZoneId)
        {
            try
            {
                var timeZone = TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
                var utcDateTime = DateTime.UtcNow.Date.Add(utcTime);
                var localDateTime = TimeZoneInfo.ConvertTimeFromUtc(utcDateTime, timeZone);
                return localDateTime.TimeOfDay;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error converting UTC time {UtcTime} to local for timezone {TimeZone}", utcTime, timeZoneId);
                return utcTime;
            }
        }



        public async Task<Result<Booking>> UpdateBookingAsync(Guid id, BookingCreateUpdatePayload payload)
        {
            try
            {
                _logger.LogInformation("Updating booking {BookingId} with payload: {@Payload}", id, payload);

                // Get existing booking
                var booking = await _context.Bookings
                    .Include(b => b.BookingServices)
                    .Include(b => b.Client)  // ������� ��
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null)
                {
                    return Result<Booking>.Failure($"Booking with ID {id} not found", HttpStatusCode.NotFound);
                }

                // Validate master exists
                var masterExists = await _context.Masters.AnyAsync(m => m.Id == payload.MasterId);
                if (!masterExists)
                {
                    return Result<Booking>.Failure($"Master with ID {payload.MasterId} not found", HttpStatusCode.BadRequest);
                }

                // Validate and get services
                List<Service> selectedServices = new List<Service>();
                if (payload.ServiceIds != null && payload.ServiceIds.Any())
                {
                    selectedServices = await _context.Services
                        .Where(s => payload.ServiceIds.Contains(s.Id))
                        .ToListAsync();

                    if (!selectedServices.Any())
                    {
                        return Result<Booking>.Failure("Selected services not found", HttpStatusCode.BadRequest);
                    }
                }
                else
                {
                    return Result<Booking>.Failure("At least one service must be selected", HttpStatusCode.BadRequest);
                }

                // Calculate total duration from services
                int totalServicesDuration = selectedServices.Sum(s => s.DurationMinutes);
                _logger.LogInformation("Total services duration for update: {TotalDuration} minutes", totalServicesDuration);

                // Validate end time
                if (payload.EndTime == default || payload.EndTime <= payload.StartTime)
                {
                    return Result<Booking>.Failure("Invalid end time provided", HttpStatusCode.BadRequest);
                }

                // Get location for timezone and buffer time
                var location = await _context.LocationSettings.FindAsync(payload.LocationId);
                if (location == null)
                {
                    return Result<Booking>.Failure($"Location with ID {payload.LocationId} not found", HttpStatusCode.BadRequest);
                }

                // Convert times to UTC
                var startTimeUtc = payload.StartTime.Kind == DateTimeKind.Utc
                    ? payload.StartTime
                    : _timeZoneHelper.ConvertToUtc(payload.StartTime, location.TimeZone);

                var endTimeUtc = payload.EndTime.Kind == DateTimeKind.Utc
                    ? payload.EndTime
                    : _timeZoneHelper.ConvertToUtc(payload.EndTime, location.TimeZone);

                // Calculate correct end time based on service durations + buffer
                var calculatedEndTimeUtc = startTimeUtc.AddMinutes(totalServicesDuration + location.BufferTime);

                _logger.LogInformation("Update end time calculation - Original: {OriginalEndTime}, Calculated: {CalculatedEndTime}, " +
                                      "TotalDuration: {TotalDuration}, Buffer: {Buffer}",
                    endTimeUtc, calculatedEndTimeUtc, totalServicesDuration, location.BufferTime);

                endTimeUtc = calculatedEndTimeUtc;

                // Check availability with calculated end time
                var availabilityResult = await CheckTimeSlotAvailabilityAsync(
                    payload.MasterId,
                    startTimeUtc,
                    endTimeUtc,
                    booking.Id);

                if (!availabilityResult.IsSuccess)
                {
                    return Result<Booking>.Failure(availabilityResult.ErrorMessage, availabilityResult.StatusCode);
                }

                // Store original client ID
                int? originalClientId = booking.ClientId;

                // Resolve client by phone or ID
                if (!string.IsNullOrEmpty(payload.CustomerName) && !string.IsNullOrEmpty(payload.CustomerPhone))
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
                            resolvedClient.Id, payload.CustomerName, resolvedClient.PhoneNumber);
                    }
                }
                else if (payload.ClientId.HasValue)
                {
                    booking.ClientId = payload.ClientId;
                }

                // Update booking with calculated end time
                booking.StartTime = startTimeUtc;
                booking.EndTime = endTimeUtc;
                booking.MasterId = payload.MasterId;
                booking.TotalPrice = payload.TotalPrice;
                booking.PromoCode = payload.PromoCode;
                booking.UpdatedAt = DateTime.UtcNow;

                // Update services
                booking.BookingServices.Clear();
                booking.BookingServices = selectedServices.Select(service => new Models.BookingService
                {
                    ServiceId = service.Id,
                    Booking = booking,
                    CreatedAt = DateTime.UtcNow
                }).ToList();

                _context.Bookings.Update(booking);
                await _context.SaveChangesAsync();

                _logger.LogInformation("Booking {BookingId} updated successfully with end time: {EndTime}", id, booking.EndTime);

                // Update statistics for original client
                if (originalClientId.HasValue)
                {
                    await _clientService.UpdateClientStatistics(originalClientId.Value);
                }

                // Update statistics for new client if different
                if (booking.ClientId.HasValue && (!originalClientId.HasValue || booking.ClientId.Value != originalClientId.Value))
                {
                    await _clientService.UpdateClientStatistics(booking.ClientId.Value);
                }

                try
                {
                    var fullBooking = await GetBookingByIdAsync(booking.Id);
                    if (fullBooking.IsSuccess && fullBooking.Data != null)
                    {
                        await NotifyBookingChangeAsync("updated", fullBooking.Data);
                    }
                }
                catch (Exception broadcastEx)
                {
                    _logger.LogError(broadcastEx, "Error broadcasting booking update");
                }

                return Result<Booking>.Success(booking);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating booking with ID: {Id}", id);
                return Result<Booking>.Failure("Failed to update booking", HttpStatusCode.InternalServerError);
            }
        }
        public async Task<Result<Booking>> UpdateBookingStatusAsync(Guid id, Booking.StatusType status)
        {
            try
            {
                var booking = await _context.Bookings
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .FirstOrDefaultAsync(b => b.Id == id);
                if (booking == null)
                {
                    return Result<Booking>.Failure($"Booking with ID {id} not found", HttpStatusCode.NotFound);
                }
                if (!IsValidStatusTransition(booking.Status, status))
                {
                    return Result<Booking>.Failure(
                        $"Invalid status transition from {booking.Status} to {status}",
                        HttpStatusCode.BadRequest);
                }
                var previousStatus = booking.Status;
                booking.Status = status;
                booking.UpdatedAt = DateTime.UtcNow;
                _context.Bookings.Update(booking);
                await _context.SaveChangesAsync();

                if (status == Booking.StatusType.Cancelled && previousStatus != Booking.StatusType.Cancelled)
                    _notificationDispatcher.EnqueueCancellationEmail(booking.Id);

                if (status == Booking.StatusType.Completed && previousStatus != Booking.StatusType.Completed)
                    _notificationDispatcher.EnqueueCompletionEmail(booking.Id);

                // Fix: Update client statistics if ClientId has a value
                if (booking.ClientId.HasValue)
                {
                    await _clientService.UpdateClientStatistics(booking.ClientId.Value);
                }

                try
                {
                    var fullBooking = await GetBookingByIdAsync(booking.Id);
                    if (fullBooking.IsSuccess && fullBooking.Data != null)
                    {
                        await NotifyBookingChangeAsync("status_changed", fullBooking.Data);
                    }
                }
                catch (Exception broadcastEx)
                {
                    _logger.LogError(broadcastEx, "Error broadcasting booking status change");
                }
                return Result<Booking>.Success(booking);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating booking status for ID: {Id}", id);
                return Result<Booking>.Failure("Failed to update booking status", HttpStatusCode.InternalServerError);
            }
        }
        public async Task<Result<bool>> DeleteBookingAsync(Guid id)
        {
            try
            {
                _logger.LogInformation("Attempting to delete booking with ID: {BookingId} via service", id);

                var booking = await _context.Bookings
                    .Include(b => b.BookingServices)
                    .Include(b => b.Client)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null)
                {
                    _logger.LogWarning("Booking with ID {BookingId} not found for deletion", id);
                    return Result<bool>.Failure($"Booking with ID {id} not found", HttpStatusCode.NotFound);
                }

                // Optional: Check if booking can be deleted based on status
                if (booking.Status == Booking.StatusType.Completed)
                {
                    return Result<bool>.Failure("Cannot delete completed bookings", HttpStatusCode.BadRequest);
                }

                // Store client ID for statistics update before deletion
                int? clientId = booking.ClientId;

                // Remove related BookingServices
                if (booking.BookingServices != null && booking.BookingServices.Any())
                {
                    _context.BookingServices.RemoveRange(booking.BookingServices);
                }

                // Remove the booking
                _context.Bookings.Remove(booking);
                await _context.SaveChangesAsync();

                // Update client statistics if client exists
                if (clientId.HasValue)
                {
                    await _clientService.UpdateClientStatistics(clientId.Value);
                }

                try
                {
                    await NotifyBookingChangeAsync("deleted", booking, id);
                }
                catch (Exception broadcastEx)
                {
                    _logger.LogError(broadcastEx, "Error broadcasting booking deletion");
                }

                _logger.LogInformation("Successfully deleted booking with ID: {BookingId}", id);
                return Result<bool>.Success(true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting booking with ID: {Id}", id);
                return Result<bool>.Failure("Failed to delete booking", HttpStatusCode.InternalServerError);
            }
        }

        public async Task<Result<bool>> CheckAvailabilityAsync(
            int masterId,
            DateTime startTime,
            DateTime endTime,
            Guid locationId,
            Guid? excludedBookingId = null)
        {
            try
            {
                return await CheckTimeSlotAvailabilityInTimeZoneAsync(
                    masterId,
                    startTime,
                    endTime,
                    locationId,
                    excludedBookingId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in CheckAvailabilityAsync");
                return Result<bool>.Failure("Failed to check availability", HttpStatusCode.InternalServerError);
            }
        }
        public async Task<Result<bool>> CheckTimeSlotAvailabilityAsync(int masterId, DateTime startTime, DateTime endTime, Guid? excludedBookingId = null)
        {
            try
            {
                // This method doesn't have location context, so we need to get the master's location
                var master = await _context.Masters
                    .Include(m => m.Location)
                    .FirstOrDefaultAsync(m => m.Id == masterId);

                if (master?.Location == null)
                {
                    return Result<bool>.Failure("Master location not found", HttpStatusCode.BadRequest);
                }

                var location = master.Location;
                var query = _context.Bookings
                    .Where(b => b.MasterId == masterId)
                    .Where(b => b.Status != Booking.StatusType.Cancelled && b.Status != Booking.StatusType.NoShow);

                if (excludedBookingId.HasValue)
                {
                    query = query.Where(b => b.Id != excludedBookingId.Value);
                }

                var allBookings = await query.ToListAsync();

                var overlappingBooking = allBookings.FirstOrDefault(b =>
                    // Check if new booking starts during an existing booking's buffer period after it ends
                    (startTime < b.EndTime.AddMinutes(location.BufferTime) && endTime > b.StartTime) ||
                    // Check if new booking ends during an existing booking's buffer period before it starts
                    (startTime < b.EndTime && endTime > b.StartTime.AddMinutes(-location.BufferTime)) ||
                    // Check if new booking completely contains an existing booking with its buffers
                    (startTime <= b.StartTime.AddMinutes(-location.BufferTime) && endTime >= b.EndTime.AddMinutes(location.BufferTime))
                );

                if (overlappingBooking != null)
                {
                    return Result<bool>.Failure(
                        $"Time slot is not available. Need {location.BufferTime} minutes buffer between bookings. " +
                        $"Overlaps with booking from {overlappingBooking.StartTime:HH:mm} to {overlappingBooking.EndTime:HH:mm}",
                        HttpStatusCode.BadRequest);
                }

                return Result<bool>.Success(true);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error checking time slot availability");
                return Result<bool>.Failure("Failed to check time slot availability", HttpStatusCode.InternalServerError);
            }
        }
        private async Task<Result<decimal>> ApplyPromoCodeAsync(string promoCode, decimal originalPrice)
        {
            var promo = await _context.PromoCodes.FirstOrDefaultAsync(p =>
                p.Code == promoCode &&
                p.IsActive &&
                p.ValidFrom <= DateTime.UtcNow &&
                p.ValidUntil >= DateTime.UtcNow);
            if (promo == null)
            {
                return Result<decimal>.Failure("Invalid or expired promo code", HttpStatusCode.BadRequest);
            }
            if (promo.MaxUses.HasValue && promo.UsedCount >= promo.MaxUses.Value)
            {
                return Result<decimal>.Failure("Promo code usage limit reached", HttpStatusCode.BadRequest);
            }
            decimal discountedPrice;
            if (promo.DiscountType == PromoCode.DiscountTypeEnum.Percentage)
            {
                discountedPrice = originalPrice * (1 - promo.DiscountValue / 100);
            }
            else
            {
                discountedPrice = originalPrice - promo.DiscountValue;
            }
            promo.UsedCount++;
            _context.PromoCodes.Update(promo);
            await _context.SaveChangesAsync();
            return Result<decimal>.Success(discountedPrice > 0 ? discountedPrice : 0);
        }
        private async Task NotifyBookingChangeAsync(string action, Booking? booking, Guid? bookingId = null)
        {
            object? bookingPayload = null;
            if (booking != null)
            {
                if (booking.Location == null && booking.LocationId != Guid.Empty)
                {
                    booking.Location = await _context.LocationSettings.FindAsync(booking.LocationId);
                }
                bookingPayload = BookingDtoMapper.ToListDto(booking, _timeZoneHelper, _mediaUrl);
            }

            var message = new BookingUpdateMessage
            {
                Action = action,
                Booking = bookingPayload,
                BookingId = bookingId ?? booking?.Id,
                Timestamp = DateTime.UtcNow
            };

            await _webSocketService.BroadcastBookingUpdateAsync(message);

            if (booking?.MasterId > 0)
            {
                await _webSocketService.SendBookingToMasterAsync(booking.MasterId, message);

                try
                {
                    var clientName = booking.Client?.FullName;
                    if (string.IsNullOrWhiteSpace(clientName) && booking.ClientId.HasValue)
                    {
                        var client = await _context.Clients.FindAsync(booking.ClientId.Value);
                        clientName = client?.FullName;
                    }
                    clientName = string.IsNullOrWhiteSpace(clientName) ? "Client" : clientName;

                    var (title, body) = (action, booking.Status) switch
                    {
                        ("created", _) => ("New booking", $"{clientName} booked with you"),
                        ("status_changed", Booking.StatusType.Cancelled) or ("cancelled", _)
                            => ("Booking cancelled", $"{clientName}'s booking was cancelled"),
                        ("status_changed", _) => ("Booking updated", $"{clientName}: {booking.Status}"),
                        ("updated", _) => ("Booking changed", $"{clientName}'s time was updated"),
                        ("deleted", _) => ("Booking removed", $"{clientName}'s booking was removed"),
                        _ => ("Schedule update", $"{clientName} — {action}")
                    };

                    await _webPushService.NotifyMasterAsync(
                        booking.MasterId,
                        title,
                        body,
                        "/master/schedule");
                }
                catch (Exception pushEx)
                {
                    _logger.LogWarning(pushEx, "Web push notify failed for master {MasterId}", booking.MasterId);
                }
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
    }
    public class Result<T>
    {
        public bool IsSuccess { get; }
        public T Data { get; }
        public string ErrorMessage { get; }
        public HttpStatusCode StatusCode { get; }
        private Result(bool isSuccess, T data, string errorMessage, HttpStatusCode statusCode)
        {
            IsSuccess = isSuccess;
            Data = data;
            ErrorMessage = errorMessage;
            StatusCode = statusCode;
        }
        public static Result<T> Success(T data) => new Result<T>(true, data, null, HttpStatusCode.OK);
        public static Result<T> Failure(string errorMessage, HttpStatusCode statusCode) =>
            new Result<T>(false, default, errorMessage, statusCode);
    }
}