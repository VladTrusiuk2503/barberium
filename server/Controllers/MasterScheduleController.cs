using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;
using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace server.Controllers
{
    [Route("api/master/[controller]")]
    [ApiController]
    [Authorize(Roles = "Master")]
    public class MasterScheduleController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly IBookingService _bookingService;
        private readonly ILogger<MasterScheduleController> _logger;
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly IMediaUrlResolver _mediaUrl;
        private readonly IStripeService _stripeService;
        private readonly IServiceService _serviceService;

        public MasterScheduleController(
            ApplicationDbContext context,
            IBookingService bookingService,
            ILogger<MasterScheduleController> logger,
            ITimeZoneHelper timeZoneHelper,
            IMediaUrlResolver mediaUrl,
            IStripeService stripeService,
            IServiceService serviceService)
        {
            _context = context;
            _bookingService = bookingService;
            _logger = logger;
            _timeZoneHelper = timeZoneHelper;
            _mediaUrl = mediaUrl;
            _stripeService = stripeService;
            _serviceService = serviceService;
        }

        private int GetCurrentMasterId()
        {
            var masterIdClaim = User.FindFirst("MasterId")?.Value;
            if (string.IsNullOrEmpty(masterIdClaim) || !int.TryParse(masterIdClaim, out var masterId))
            {
                _logger.LogError("MasterId not found in token. Available claims: {@Claims}",
                    User.Claims.Select(c => new { c.Type, c.Value }));
                throw new UnauthorizedAccessException("Master not defined");
            }
            return masterId;
        }

        private Guid GetCurrentLocationId()
        {
            var locationIdClaim = User.FindFirst("LocationId")?.Value;
            var defaultLocationIdClaim = User.FindFirst("DefaultLocationId")?.Value;
            string locationIdString = locationIdClaim ?? defaultLocationIdClaim;

            if (string.IsNullOrEmpty(locationIdString) || !Guid.TryParse(locationIdString, out var locationId))
            {
                _logger.LogError("LocationId not found in token. Available claims: {@Claims}",
                    User.Claims.Select(c => new { c.Type, c.Value }));
                throw new UnauthorizedAccessException("Location not defined");
            }
            return locationId;
        }

        // ��������� ����� ��� ����������� UTC ���� � ���������
        private string ConvertUtcTimeToLocal(string utcTime, string timeZoneId)
        {
            if (string.IsNullOrEmpty(utcTime)) return utcTime;

            var parts = utcTime.Split(':');
            if (parts.Length != 2) return utcTime;

            if (!int.TryParse(parts[0], out var utcHour) || !int.TryParse(parts[1], out var utcMinute))
                return utcTime;

            try
            {
                // ��������� ����������� ���� � UTC �����
                var utcDate = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, DateTime.UtcNow.Day, utcHour, utcMinute, 0, DateTimeKind.Utc);

                // ���������� � ��������� ���
                var localTime = _timeZoneHelper.ConvertToLocationTime(utcDate, timeZoneId);

                _logger.LogInformation($"Convert time: UTC {utcTime} -> Local {localTime:H:mm} for timezone {timeZoneId}");

                return $"{localTime.Hour:D2}:{localTime.Minute:D2}";
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error converting time {utcTime} for timezone {timeZoneId}");
                return utcTime;
            }
        }

        [HttpGet]
        public async Task<ActionResult> GetMasterSchedule(
            [FromQuery][Required] DateTime startDate,
            [FromQuery][Required] DateTime endDate)
        {
            _logger.LogInformation("=== GET MASTER SCHEDULE CALLED ===");
            _logger.LogInformation($"StartDate: {startDate:yyyy-MM-dd HH:mm:ss}, EndDate: {endDate:yyyy-MM-dd HH:mm:ss}");

            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                var result = await _bookingService.GetBookingsAsync(startDate, endDate, masterId);

                if (!result.IsSuccess)
                {
                    _logger.LogError($"Failed to get bookings from service: {result.ErrorMessage}");
                    return StatusCode((int)result.StatusCode, new { error = result.ErrorMessage });
                }

                var bookings = result.Data ?? new List<Booking>();

                var schedule = bookings.Select(b => new
                {
                    b.Id,
                    b.ClientId,
                    Client = b.Client != null ? new
                    {
                        b.Client.Id,
                        b.Client.FullName,
                        b.Client.PhoneNumber
                    } : null,
                    CustomerName = b.Client?.FullName ?? string.Empty,
                    CustomerPhone = b.Client?.PhoneNumber ?? string.Empty,
                    b.StartTime,
                    b.EndTime,
                    b.MasterId,
                    Master = b.Master != null ? new
                    {
                        b.Master.Id,
                        b.Master.Name,
                        AvatarUrl = _mediaUrl.ResolvePublicUrl(b.Master.AvatarUrl),
                        b.Master.IsActive
                    } : null,
                    b.TotalPrice,
                    Status = b.Status.ToString(),
                    BookingServices = b.BookingServices.Select(bs => new
                    {
                        bs.Id,
                        bs.ServiceId,
                        bs.Price,
                        ServiceName = bs.Service?.Name ?? "Unknown",
                        Duration = bs.Service?.DurationMinutes ?? 0
                    }).ToList(),
                    b.PromoCode,
                    b.CreatedAt,
                    b.UpdatedAt
                }).ToList();

                var response = new
                {
                    masterId,
                    locationId,
                    startDate,
                    endDate,
                    bookings = schedule,
                    totalBookings = schedule.Count
                };

                return Ok(response);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogError($"Unauthorized: {ex.Message}");
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting schedule: {ex.Message}\nStackTrace: {ex.StackTrace}");
                return StatusCode(500, new { error = ex.Message, stackTrace = ex.StackTrace });
            }
        }

        [HttpGet("Today")]
        public async Task<ActionResult> GetTodaySchedule()
        {
            try
            {
                _logger.LogInformation("=== GET TODAY'S SCHEDULE ===");
                var today = DateTime.UtcNow.Date;
                var tomorrow = today.AddDays(1);

                return await GetMasterSchedule(today, tomorrow);
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting today's schedule: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("Upcoming")]
        public async Task<ActionResult> GetUpcomingSchedule([FromQuery] int days = 7)
        {
            try
            {
                _logger.LogInformation($"=== GET UPCOMING SCHEDULE (next {days} days) ===");
                var startDate = DateTime.UtcNow.Date;
                var endDate = startDate.AddDays(days);

                return await GetMasterSchedule(startDate, endDate);
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting upcoming schedule: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("TimeSlots")]
        public async Task<ActionResult> GetAvailableTimeSlots(
            [FromQuery] DateTime date,
            [FromQuery] int durationMinutes = 60)
        {
            try
            {
                _logger.LogInformation($"=== GET AVAILABLE TIME SLOTS ===");
                _logger.LogInformation($"Date: {date:yyyy-MM-dd}, Duration: {durationMinutes} minutes");

                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                // �������� ������� ��� �������� �����
                var location = await _context.LocationSettings
                    .FirstOrDefaultAsync(l => l.Id == locationId);
                var timeZone = location?.TimeZone ?? "America/New_York";

                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .FirstOrDefaultAsync(m => m.Id == masterId && m.LocationId == locationId);

                if (master == null)
                {
                    _logger.LogWarning($"Master not found: ID {masterId}, Location {locationId}");
                    return NotFound(new { error = "Master not found" });
                }

                var workSchedule = master.WorkSchedule ?? new List<WorkingDay>();
                var currentDayOfWeek = (int)date.DayOfWeek;
                var workDay = workSchedule.FirstOrDefault(w => w.Day == currentDayOfWeek && w.IsWorking);

                TimeSpan startTime, endTime;
                List<object> slotsList = new List<object>();

                if (workDay == null || !workDay.IsWorking || workDay.Slots == null || !workDay.Slots.Any())
                {
                    startTime = TimeSpan.Parse("09:00");
                    endTime = TimeSpan.Parse("18:00");
                    _logger.LogInformation($"Using default working hours: 09:00-18:00");
                }
                else
                {
                    var firstSlot = workDay.Slots.First();
                    // ���������� UTC ��� � ��������� ��� �����������
                    var localStartTime = ConvertUtcTimeToLocal(firstSlot.StartTime, timeZone);
                    var localEndTime = ConvertUtcTimeToLocal(firstSlot.EndTime, timeZone);

                    startTime = TimeSpan.Parse(localStartTime);
                    endTime = TimeSpan.Parse(localEndTime);

                    slotsList = workDay.Slots.Select(s => new
                    {
                        start = ConvertUtcTimeToLocal(s.StartTime, timeZone),
                        end = ConvertUtcTimeToLocal(s.EndTime, timeZone)
                    }).ToList<object>();

                    _logger.LogInformation($"Using schedule working hours: {localStartTime}-{localEndTime}");
                }

                var dayStart = date.Date.Add(startTime);
                var dayEnd = date.Date.Add(endTime);

                var existingBookings = await _context.Bookings
                    .Where(b => b.MasterId == masterId &&
                                b.StartTime.Date == date.Date &&
                                b.Status != Booking.StatusType.Cancelled &&
                                b.Status != Booking.StatusType.NoShow)
                    .OrderBy(b => b.StartTime)
                    .ToListAsync();

                var availableSlots = GenerateAvailableSlots(dayStart, dayEnd, durationMinutes, existingBookings);

                return Ok(new
                {
                    date = date.Date,
                    workHours = new
                    {
                        start = startTime.ToString(@"hh\:mm"),
                        end = endTime.ToString(@"hh\:mm"),
                        isWorking = workDay?.IsWorking ?? true,
                        dayName = date.DayOfWeek.ToString(),
                        slots = slotsList
                    },
                    masterId,
                    durationMinutes,
                    availableSlots = availableSlots.Select(s => s.ToString("yyyy-MM-ddTHH:mm:ss")),
                    existingBookings = existingBookings.Select(b => new
                    {
                        b.Id,
                        b.StartTime,
                        b.EndTime,
                        b.Status
                    }).ToList()
                });
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting time slots: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("Statistics")]
        public async Task<ActionResult> GetScheduleStatistics(
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null)
        {
            try
            {
                _logger.LogInformation("=== GET SCHEDULE STATISTICS ===");

                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                if (!startDate.HasValue) startDate = DateTime.UtcNow.Date.AddDays(-30);
                if (!endDate.HasValue) endDate = DateTime.UtcNow.Date.AddDays(1);

                var bookings = await _context.Bookings
                    .Where(b => b.MasterId == masterId &&
                                b.LocationId == locationId &&
                                b.StartTime >= startDate &&
                                b.StartTime <= endDate)
                    .ToListAsync();

                var statistics = new
                {
                    period = $"{startDate:dd.MM.yyyy} - {endDate:dd.MM.yyyy}",
                    totalBookings = bookings.Count,
                    completed = bookings.Count(b => b.Status == Booking.StatusType.Completed),
                    pending = bookings.Count(b => b.Status == Booking.StatusType.Pending),
                    confirmed = bookings.Count(b => b.Status == Booking.StatusType.Confirmed),
                    cancelled = bookings.Count(b => b.Status == Booking.StatusType.Cancelled),
                    noShow = bookings.Count(b => b.Status == Booking.StatusType.NoShow),
                    totalRevenue = bookings
                        .Where(b => b.Status == Booking.StatusType.Completed)
                        .Sum(b => b.TotalPrice),
                    averageBookingValue = bookings
                        .Where(b => b.Status == Booking.StatusType.Completed)
                        .DefaultIfEmpty()
                        .Average(b => b?.TotalPrice ?? 0),
                    byDayOfWeek = bookings
                        .GroupBy(b => b.StartTime.DayOfWeek)
                        .Select(g => new
                        {
                            day = g.Key.ToString(),
                            count = g.Count(),
                            revenue = g.Where(b => b.Status == Booking.StatusType.Completed)
                                     .Sum(b => b.TotalPrice)
                        })
                        .OrderByDescending(x => x.count)
                        .ToList(),
                    byHour = bookings
                        .GroupBy(b => b.StartTime.Hour)
                        .Select(g => new
                        {
                            hour = $"{g.Key}:00",
                            count = g.Count()
                        })
                        .OrderByDescending(x => x.count)
                        .Take(5)
                        .ToList()
                };

                return Ok(statistics);
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting statistics: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("full")]
        public async Task<ActionResult> GetMasterFullSchedule(
            [FromQuery][Required] DateTime startDate,
            [FromQuery][Required] DateTime endDate)
        {
            _logger.LogInformation("=== GET MASTER FULL SCHEDULE CALLED ===");
            _logger.LogInformation($"StartDate: {startDate:yyyy-MM-dd HH:mm:ss}, EndDate: {endDate:yyyy-MM-dd HH:mm:ss}");

            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                // �������� ������� ��� �������� �����
                var location = await _context.LocationSettings
                    .FirstOrDefaultAsync(l => l.Id == locationId);

                var timeZone = location?.TimeZone ?? "America/New_York";
                _logger.LogInformation($"Using timezone: {timeZone} for location {locationId}");

                // ���������� ������ ���� � UTC ��� ������ �� ��
                var startDateUtc = _timeZoneHelper.ConvertToUtc(startDate, timeZone);
                var endDateUtc = _timeZoneHelper.ConvertToUtc(endDate, timeZone);

                // 1. �������� ����������
                var result = await _bookingService.GetBookingsAsync(startDateUtc, endDateUtc, masterId);
                var bookings = result.Data ?? new List<Booking>();

                var formattedBookings = bookings.Select(b => new
                {
                    b.Id,
                    b.ClientId,
                    Client = b.Client != null ? new
                    {
                        b.Client.Id,
                        b.Client.FullName,
                        b.Client.PhoneNumber
                    } : null,
                    CustomerName = b.Client?.FullName ?? string.Empty,
                    CustomerPhone = b.Client?.PhoneNumber ?? string.Empty,
                    StartTime = _timeZoneHelper.ConvertToLocationTime(b.StartTime, timeZone),
                    EndTime = _timeZoneHelper.ConvertToLocationTime(b.EndTime, timeZone),
                    b.MasterId,
                    Master = b.Master != null ? new
                    {
                        b.Master.Id,
                        b.Master.Name,
                        AvatarUrl = _mediaUrl.ResolvePublicUrl(b.Master.AvatarUrl)
                    } : null,
                    b.TotalPrice,
                    Status = b.Status.ToString(),
                    BookingServices = b.BookingServices.Select(bs => new
                    {
                        bs.Id,
                        bs.ServiceId,
                        bs.Price,
                        ServiceName = bs.Service?.Name ?? "Unknown",
                        DurationMinutes = bs.Service?.DurationMinutes ?? 0
                    }).ToList(),
                    b.CreatedAt,
                    b.UpdatedAt
                }).ToList();

                _logger.LogInformation($"Found {formattedBookings.Count} bookings");

                // 2. �������� ������� ������� � ��������?�� ����
                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .FirstOrDefaultAsync(m => m.Id == masterId && m.LocationId == locationId);

                var schedule = new List<object>();

                if (master?.WorkSchedule != null)
                {
                    var dayNames = new[] { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" };

                    foreach (var workDay in master.WorkSchedule.OrderBy(w => w.Day))
                    {
                        var slotsList = new List<object>();

                        // ���������� ��� � UTC � ��������� ��� ������� �����
                        if (workDay.Slots != null && workDay.Slots.Any())
                        {
                            _logger.LogInformation($"Converting slots for day {workDay.Day}:");
                            foreach (var slot in workDay.Slots)
                            {
                                var localStart = ConvertUtcTimeToLocal(slot.StartTime, timeZone);
                                var localEnd = ConvertUtcTimeToLocal(slot.EndTime, timeZone);
                                _logger.LogInformation($"  UTC: {slot.StartTime}-{slot.EndTime} -> Local: {localStart}-{localEnd}");

                                slotsList.Add(new
                                {
                                    id = slot.Id,
                                    startTime = localStart,
                                    endTime = localEnd
                                });
                            }
                        }

                        schedule.Add(new
                        {
                            id = workDay.Id,
                            day = dayNames[workDay.Day - 1],
                            dayOfWeek = workDay.Day,
                            isWorking = workDay.IsWorking,
                            slots = slotsList
                        });
                    }
                }

                _logger.LogInformation($"Schedule has {schedule.Count} days configured with local times");

                // 3. �������� ����� ��� �������
                var holidays = await _context.Holidays
                    .Where(h => h.LocationId == locationId &&
                                h.Date.Date >= startDate.Date &&
                                h.Date.Date <= endDate.Date)
                    .Select(h => new
                    {
                        h.Id,
                        Name = h.Reason ?? "Holiday",
                        h.Date,
                        IsRecurring = false,
                        h.LocationId,
                        IsActive = true
                    })
                    .ToListAsync();

                _logger.LogInformation($"Found {holidays.Count} holidays for location {locationId}");

                var timeBlockEntities = await _context.MasterTimeBlocks
                    .Where(b => b.MasterId == masterId &&
                                b.LocationId == locationId &&
                                b.StartTime < endDateUtc &&
                                b.EndTime > startDateUtc)
                    .OrderBy(b => b.StartTime)
                    .ToListAsync();

                var timeBlocks = timeBlockEntities.Select(b => new
                {
                    b.Id,
                    StartTime = _timeZoneHelper.ConvertToLocationTime(b.StartTime, timeZone),
                    EndTime = _timeZoneHelper.ConvertToLocationTime(b.EndTime, timeZone),
                    b.Reason,
                    b.CreatedAt
                }).ToList();

                var response = new
                {
                    masterId,
                    locationId,
                    timeZone,
                    startDate = startDate.ToString("yyyy-MM-ddTHH:mm:ss"),
                    endDate = endDate.ToString("yyyy-MM-ddTHH:mm:ss"),
                    bookings = formattedBookings,
                    schedule = schedule,
                    holidays = holidays,
                    timeBlocks,
                    totalBookings = formattedBookings.Count
                };

                return Ok(response);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogError($"Unauthorized: {ex.Message}");
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting full schedule: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("Schedule")]
        public async Task<ActionResult> GetMasterWorkSchedule()
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                var location = await _context.LocationSettings
                    .FirstOrDefaultAsync(l => l.Id == locationId);
                var timeZone = location?.TimeZone ?? "America/New_York";

                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .FirstOrDefaultAsync(m => m.Id == masterId && m.LocationId == locationId);

                if (master == null)
                {
                    return NotFound(new { error = "Master not found" });
                }

                var dayNames = new[] { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" };
                var schedule = new List<object>();

                if (master.WorkSchedule != null)
                {
                    foreach (var w in master.WorkSchedule.OrderBy(w => w.Day))
                    {
                        var slotsList = new List<object>();

                        if (w.Slots != null)
                        {
                            slotsList = w.Slots.Select(s => new
                            {
                                s.Id,
                                StartTime = ConvertUtcTimeToLocal(s.StartTime, timeZone),
                                EndTime = ConvertUtcTimeToLocal(s.EndTime, timeZone)
                            }).ToList<object>();
                        }

                        schedule.Add(new
                        {
                            w.Id,
                            w.Day,
                            DayName = w.Day >= 1 && w.Day <= 7 ? dayNames[w.Day - 1] : "Unknown",
                            w.IsWorking,
                            Slots = slotsList
                        });
                    }
                }

                return Ok(schedule);
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting master schedule: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("blocks")]
        public async Task<ActionResult> GetTimeBlocks(
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null)
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();
                var location = await _context.LocationSettings.FirstOrDefaultAsync(l => l.Id == locationId);
                var timeZone = location?.TimeZone ?? "America/New_York";

                var from = startDate ?? DateTime.UtcNow.Date;
                var to = endDate ?? from.AddDays(30);
                var fromUtc = _timeZoneHelper.ConvertToUtc(from, timeZone);
                var toUtc = _timeZoneHelper.ConvertToUtc(to, timeZone);

                var blocks = await _context.MasterTimeBlocks
                    .Where(b => b.MasterId == masterId &&
                                b.LocationId == locationId &&
                                b.StartTime < toUtc &&
                                b.EndTime > fromUtc)
                    .OrderBy(b => b.StartTime)
                    .ToListAsync();

                return Ok(blocks.Select(b => new
                {
                    b.Id,
                    StartTime = _timeZoneHelper.ConvertToLocationTime(b.StartTime, timeZone),
                    EndTime = _timeZoneHelper.ConvertToLocationTime(b.EndTime, timeZone),
                    b.Reason,
                    b.CreatedAt
                }));
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error loading time blocks");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("blocks")]
        public async Task<ActionResult> CreateTimeBlock([FromBody] MasterTimeBlockCreateRequest request)
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                if (request.EndTime <= request.StartTime)
                    return BadRequest(new { error = "End time must be after start time" });

                var location = await _context.LocationSettings.FirstOrDefaultAsync(l => l.Id == locationId);
                var timeZone = location?.TimeZone ?? "America/New_York";

                var startUtc = request.StartTime.Kind == DateTimeKind.Utc
                    ? request.StartTime
                    : _timeZoneHelper.ConvertToUtc(request.StartTime, timeZone);
                var endUtc = request.EndTime.Kind == DateTimeKind.Utc
                    ? request.EndTime
                    : _timeZoneHelper.ConvertToUtc(request.EndTime, timeZone);

                if (endUtc <= startUtc)
                    return BadRequest(new { error = "End time must be after start time" });

                if (endUtc <= DateTime.UtcNow)
                    return BadRequest(new { error = "Cannot block time in the past" });

                // Cap at 24 hours per block to avoid accidental week-long locks
                if ((endUtc - startUtc).TotalHours > 24)
                    return BadRequest(new { error = "A single block cannot exceed 24 hours. Create separate blocks if needed." });

                var overlapping = await _context.MasterTimeBlocks.AnyAsync(b =>
                    b.MasterId == masterId &&
                    b.StartTime < endUtc &&
                    b.EndTime > startUtc);

                if (overlapping)
                    return BadRequest(new { error = "This time overlaps an existing blocked period" });

                var affectedBookings = await _context.Bookings
                    .Where(b => b.MasterId == masterId &&
                                b.Status != Booking.StatusType.Cancelled &&
                                b.Status != Booking.StatusType.NoShow &&
                                b.StartTime < endUtc &&
                                b.EndTime > startUtc)
                    .CountAsync();

                var block = new MasterTimeBlock
                {
                    MasterId = masterId,
                    LocationId = locationId,
                    StartTime = startUtc,
                    EndTime = endUtc,
                    Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
                    CreatedAt = DateTime.UtcNow
                };

                _context.MasterTimeBlocks.Add(block);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    block.Id,
                    StartTime = _timeZoneHelper.ConvertToLocationTime(block.StartTime, timeZone),
                    EndTime = _timeZoneHelper.ConvertToLocationTime(block.EndTime, timeZone),
                    block.Reason,
                    block.CreatedAt,
                    affectedBookings
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating time block");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpDelete("blocks/{id:int}")]
        public async Task<ActionResult> DeleteTimeBlock(int id)
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                var block = await _context.MasterTimeBlocks
                    .FirstOrDefaultAsync(b => b.Id == id && b.MasterId == masterId && b.LocationId == locationId);

                if (block == null)
                    return NotFound(new { message = "Blocked time not found" });

                _context.MasterTimeBlocks.Remove(block);
                await _context.SaveChangesAsync();
                return Ok(new { success = true });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting time block {Id}", id);
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("services")]
        public async Task<ActionResult> GetMasterServices()
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();
                var services = (await _serviceService.GetServicesByMasterIdAsync(masterId, locationId)).ToList();
                if (services.Count == 0)
                {
                    services = (await _serviceService.GetServicesByLocationAsync(locationId)).ToList();
                }
                var payload = services
                    .Where(s => s.IsActive)
                    .Select(s => new
                    {
                        s.Id,
                        s.Name,
                        s.Description,
                        s.Price,
                        s.DurationMinutes
                    })
                    .ToList();
                return Ok(payload);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error loading master services");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("{id:guid}/status")]
        public async Task<ActionResult> UpdateBookingStatus(
            Guid id,
            [FromQuery][Required] Booking.StatusType status)
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                var booking = await _context.Bookings
                    .Include(b => b.Location)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (booking == null) return NotFound(new { message = "Booking not found" });
                if (booking.MasterId != masterId || booking.LocationId != locationId)
                    return Forbid();

                NoShowCaptureResult? noShowCapture = null;
                if (status == Booking.StatusType.NoShow)
                {
                    try
                    {
                        noShowCapture = await _stripeService.CaptureNoShowPenaltyAsync(booking.Id);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "No-show Stripe capture failed for booking {Id}", id);
                    }
                }

                var result = await _bookingService.UpdateBookingStatusAsync(id, status);
                if (!result.IsSuccess)
                {
                    return StatusCode((int)result.StatusCode, new { error = result.ErrorMessage });
                }

                var updated = await _context.Bookings
                    .Include(b => b.Client)
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .FirstOrDefaultAsync(b => b.Id == id);

                var dto = updated != null
                    ? BookingDtoMapper.ToListDto(updated, _timeZoneHelper, _mediaUrl)
                    : null;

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
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating booking status {Id}", id);
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("walk-in")]
        public async Task<ActionResult> CreateWalkInBooking([FromBody] MasterWalkInRequest request)
        {
            try
            {
                var masterId = GetCurrentMasterId();
                var locationId = GetCurrentLocationId();

                if (request.ServiceIds == null || request.ServiceIds.Count == 0)
                    return BadRequest(new { error = "Select at least one service" });
                if (string.IsNullOrWhiteSpace(request.CustomerPhone))
                    return BadRequest(new { error = "Customer phone is required" });

                var services = await _context.Services
                    .Where(s => request.ServiceIds.Contains(s.Id) && s.LocationId == locationId && s.IsActive)
                    .ToListAsync();

                if (services.Count == 0)
                    return BadRequest(new { error = "Selected services not found" });

                var location = await _context.LocationSettings.FindAsync(locationId);
                var timeZone = location?.TimeZone ?? "America/New_York";
                var startLocal = request.StartTime == default
                    ? _timeZoneHelper.ConvertToLocationTime(DateTime.UtcNow, timeZone)
                    : request.StartTime;

                var duration = services.Sum(s => s.DurationMinutes);
                var buffer = location?.BufferTime ?? 0;
                var endLocal = startLocal.AddMinutes(duration + buffer);
                var totalPrice = services.Sum(s => s.Price);

                var payload = new BookingCreateUpdatePayload
                {
                    MasterId = masterId,
                    LocationId = locationId,
                    StartTime = startLocal,
                    EndTime = endLocal,
                    CustomerName = string.IsNullOrWhiteSpace(request.CustomerName) ? "Walk-in" : request.CustomerName.Trim(),
                    CustomerPhone = request.CustomerPhone.Trim(),
                    CustomerEmail = request.CustomerEmail,
                    ServiceIds = request.ServiceIds,
                    TotalPrice = totalPrice
                };

                var result = await _bookingService.CreateBookingAsync(payload);
                if (!result.IsSuccess)
                {
                    return StatusCode((int)result.StatusCode, new { error = result.ErrorMessage });
                }

                var created = result.Data;
                if (created == null)
                    return StatusCode(500, new { error = "Booking created but not returned" });

                var full = await _context.Bookings
                    .Include(b => b.Client)
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .FirstOrDefaultAsync(b => b.Id == created.Id);

                return Ok(full != null
                    ? BookingDtoMapper.ToListDto(full, _timeZoneHelper, _mediaUrl)
                    : new { bookingId = created.Id });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating walk-in booking");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        #region Helper Methods

        private List<DateTime> GenerateAvailableSlots(DateTime dayStart, DateTime dayEnd,
            int durationMinutes, List<Booking> existingBookings)
        {
            var availableSlots = new List<DateTime>();
            var currentSlot = dayStart;

            while (currentSlot.AddMinutes(durationMinutes) <= dayEnd)
            {
                var slotEnd = currentSlot.AddMinutes(durationMinutes);
                var isAvailable = !existingBookings.Any(b =>
                    (b.StartTime < slotEnd && b.EndTime > currentSlot));

                if (isAvailable)
                {
                    availableSlots.Add(currentSlot);
                }

                currentSlot = currentSlot.AddMinutes(30);
            }

            return availableSlots;
        }

        #endregion
    }

    public class MasterWalkInRequest
    {
        public string? CustomerName { get; set; }
        [Required]
        public string CustomerPhone { get; set; } = string.Empty;
        public string? CustomerEmail { get; set; }
        [Required]
        [MinLength(1)]
        public List<int> ServiceIds { get; set; } = new();
        /// <summary>Local location time. When omitted/default, uses now.</summary>
        public DateTime StartTime { get; set; }
    }
}