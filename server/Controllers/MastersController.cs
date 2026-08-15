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
    public class MastersController : ControllerBase
    {
        private readonly IMasterService _masterService;
        private readonly ILogger<MastersController> _logger;
        private readonly ApplicationDbContext _context;
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly IMediaUrlResolver _mediaUrl;
        private readonly ICurrentUserContext _userContext;

        public MastersController(
            IMasterService masterService,
            ILogger<MastersController> logger,
            ApplicationDbContext context,
            ITimeZoneHelper timeZoneHelper,
            IMediaUrlResolver mediaUrl,
            ICurrentUserContext userContext)
        {
            _masterService = masterService;
            _logger = logger;
            _context = context;
            _timeZoneHelper = timeZoneHelper;
            _mediaUrl = mediaUrl;
            _userContext = userContext;
        }

        private Guid CurrentLocationId => _userContext.LocationId;

        [HttpPost("{id}/avatar")]
        public async Task<ActionResult> UploadAvatar(int id, IFormFile file)
        {
            if (file == null || file.Length == 0)
            {
                return BadRequest("No file uploaded");
            }

            var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
            var fileExtension = Path.GetExtension(file.FileName).ToLower();
            if (!allowedExtensions.Contains(fileExtension))
            {
                return BadRequest("Invalid file type. Allowed: .jpg, .jpeg, .png, .gif, .webp");
            }

            if (file.Length > 5 * 1024 * 1024)
            {
                return BadRequest("File size exceeds 5MB limit");
            }

            try
            {
                var master = await GetMasterInCurrentLocationAsync(id);
                if (master == null)
                {
                    return NotFound($"Master with id {id} not found");
                }

                var avatarUrl = await _masterService.UploadAvatarAsync(id, file);
                return Ok(new { avatarUrl = _mediaUrl.ResolvePublicUrl(avatarUrl) ?? avatarUrl });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error uploading avatar for master {Id}", id);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet("{id}/qrcode")]
        public async Task<IActionResult> GetQrCode(int id)
        {
            try
            {
                var master = await GetMasterInCurrentLocationAsync(id);
                if (master == null)
                {
                    return NotFound("Master not found");
                }

                var qrCodeBytes = await _masterService.GetQrCodeBytesAsync(id);
                if (qrCodeBytes == null)
                {
                    return NotFound("QR code not found");
                }
                return File(qrCodeBytes, "image/png", $"master_{id}_qrcode.png");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting QR code for master {Id}", id);
                return StatusCode(500, "Internal server error");
            }
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<object>>> GetMasters()
        {
            var locationId = CurrentLocationId;
            var masters = await _masterService.GetMastersByLocationIdsAsync(new List<Guid> { locationId });

            return Ok(masters.Select(m => new
            {
                m.Id,
                m.Name,
                avatarUrl = _mediaUrl.ResolvePublicUrl(m.AvatarUrl) ?? string.Empty,
                m.IsActive,
                m.LocationId,
                m.QrCodeUrl,
                m.QrIdentifier
            }));
        }

        [HttpGet("details/{id}")]
        public async Task<ActionResult<Master>> GetMasterDetails(int id)
        {
            var master = await GetMasterInCurrentLocationAsync(id);
            if (master == null) return NotFound();
            master.AvatarUrl = _mediaUrl.ResolvePublicUrl(master.AvatarUrl) ?? string.Empty;
            return Ok(master);
        }

        [HttpPost]
        public async Task<ActionResult<Master>> CreateMaster([FromBody] MasterCreateUpdateModel masterModel)
        {
            // �������� ������� ���� ������� ���, �� ��������
            var location = await _context.LocationSettings.FindAsync(masterModel.LocationId);
            var timeZone = location?.TimeZone ?? "America/New_York";

            // �������?�� ������� � ���������� ���� � UTC
            if (masterModel.WorkSchedule != null && masterModel.WorkSchedule.Any())
            {
                masterModel.WorkSchedule = ConvertScheduleToUTC(masterModel.WorkSchedule, timeZone);
            }

            const string methodName = nameof(CreateMaster);
            var startTime = DateTime.UtcNow;
            var correlationId = Guid.NewGuid().ToString();

            try
            {
                _logger.LogInformation(
                    "[{MethodName}] [CorrelationId: {CorrelationId}] Starting master creation request",
                    methodName,
                    correlationId
                );

                if (!ModelState.IsValid)
                {
                    var errors = ModelState
                        .Where(x => x.Value.Errors.Count > 0)
                        .Select(x => new {
                            Field = x.Key,
                            Errors = x.Value.Errors.Select(e => e.ErrorMessage)
                        })
                        .ToList();

                    _logger.LogWarning(
                        "[{MethodName}] [CorrelationId: {CorrelationId}] Validation failed. Errors: {@Errors}",
                        methodName,
                        correlationId,
                        errors
                    );

                    return BadRequest(new
                    {
                        message = "Validation failed",
                        errors = errors,
                        correlationId
                    });
                }

                if (masterModel.LocationId != CurrentLocationId)
                {
                    _logger.LogWarning(
                        "[{MethodName}] [CorrelationId: {CorrelationId}] LocationId mismatch: token={TokenLocationId}, request={RequestLocationId}",
                        methodName, correlationId, CurrentLocationId, masterModel.LocationId
                    );

                    return BadRequest(new { message = "LocationId does not match user's current location" });
                }

                var master = await _masterService.CreateMasterAsync(masterModel);

                var totalDuration = DateTime.UtcNow - startTime;
                _logger.LogInformation(
                    "[{MethodName}] [CorrelationId: {CorrelationId}] Master creation completed in {TotalDurationMs}ms. Master ID: {MasterId}",
                    methodName,
                    correlationId,
                    totalDuration.TotalMilliseconds,
                    master.Id
                );

                return CreatedAtAction(nameof(GetMasterDetails), new { id = master.Id }, new
                {
                    master,
                    correlationId
                });
            }
            catch (Exception ex)
            {
                var errorDuration = DateTime.UtcNow - startTime;
                _logger.LogError(
                    ex,
                    "[{MethodName}] [CorrelationId: {CorrelationId}] Error creating master after {ErrorDurationMs}ms",
                    methodName,
                    correlationId,
                    errorDuration.TotalMilliseconds
                );

                return StatusCode(500, new
                {
                    message = "Internal server error",
                    correlationId,
                    details = ex.Message
                });
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Master>> UpdateMaster(int id, [FromBody] MasterCreateUpdateModel model)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // �������� ������� ���� �������
            var location = await _context.LocationSettings.FindAsync(model.LocationId);
            var timeZone = location?.TimeZone ?? "America/New_York";

            // �������?�� ������� � ���������� ���� � UTC
            if (model.WorkSchedule != null && model.WorkSchedule.Any())
            {
                model.WorkSchedule = ConvertScheduleToUTC(model.WorkSchedule, timeZone);
            }

            if (model.LocationId != CurrentLocationId)
            {
                return BadRequest(new { message = "LocationId does not match user's current location" });
            }

            var existingMaster = await GetMasterInCurrentLocationAsync(id);
            if (existingMaster == null)
                return NotFound();

            var master = await _masterService.UpdateMasterAsync(id, model);
            if (master == null) return NotFound();

            return Ok(master);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteMaster(int id)
        {
            var existingMaster = await GetMasterInCurrentLocationAsync(id);
            if (existingMaster == null)
                return NotFound();

            var result = await _masterService.DeleteMasterAsync(id);
            if (!result) return NotFound();
            return NoContent();
        }

        private async Task<Master?> GetMasterInCurrentLocationAsync(int id)
        {
            var master = await _masterService.GetMasterByIdAsync(id);
            if (master == null || master.LocationId != CurrentLocationId)
                return null;

            return master;
        }

        private List<WorkingDay> ConvertScheduleToUTC(List<WorkingDay> schedule, string locationTimeZone)
        {
            var convertedSchedule = new List<WorkingDay>();

            foreach (var day in schedule)
            {
                var newDay = new WorkingDay
                {
                    Day = day.Day,
                    DayName = day.DayName,
                    IsWorking = day.IsWorking,
                    Slots = new List<WorkingTimeSlot>()
                };

                if (day.Slots != null && day.IsWorking)
                {
                    foreach (var slot in day.Slots)
                    {
                        if (!string.IsNullOrEmpty(slot.StartTime) && !string.IsNullOrEmpty(slot.EndTime))
                        {
                            var startTime = TimeSpan.Parse(slot.StartTime);
                            var endTime = TimeSpan.Parse(slot.EndTime);

                            // ���������� � ���������� � UTC
                            var utcStartTime = ConvertLocalToUTC(startTime, locationTimeZone);
                            var utcEndTime = ConvertLocalToUTC(endTime, locationTimeZone);

                            newDay.Slots.Add(new WorkingTimeSlot
                            {
                                StartTime = utcStartTime.ToString(@"hh\:mm"),
                                EndTime = utcEndTime.ToString(@"hh\:mm")
                            });
                        }
                    }
                }

                convertedSchedule.Add(newDay);
            }

            return convertedSchedule;
        }

        private TimeSpan ConvertLocalToUTC(TimeSpan localTime, string locationTimeZone)
        {
            try
            {
                var today = DateTime.UtcNow.Date;
                var timeZoneInfo = TimeZoneInfo.FindSystemTimeZoneById(locationTimeZone);

                // ��������� ���� � ���������� ���
                var localDateTime = today.Add(localTime);
                var unspecifiedDateTime = DateTime.SpecifyKind(localDateTime, DateTimeKind.Unspecified);

                // ���������� � UTC
                var utcDateTime = TimeZoneInfo.ConvertTimeToUtc(unspecifiedDateTime, timeZoneInfo);

                _logger.LogDebug("Time conversion: Local={LocalTime}, TimeZone={TimeZone}, UTC={UtcTime}",
                    localTime, locationTimeZone, utcDateTime.TimeOfDay);

                return utcDateTime.TimeOfDay;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error converting local time {LocalTime} to UTC for timezone {TimeZone}", localTime, locationTimeZone);
                return localTime;
            }
        }
    }
}
