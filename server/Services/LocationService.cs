using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using server.Data;
using server.Models;
using System.Text.RegularExpressions;

namespace server.Services
{
    public interface ILocationService
    {
        Task<LocationSettings> CreateLocationAsync(CreateLocationRequest request, Guid userId);
        Task<LocationCreationResult> CanCreateNewLocationAsync(Guid userId);
        Task<UserLocationsInfo> GetUserLocationsInfoAsync(Guid userId);
        Task<int> GetUserLocationLimitAsync(Guid userId);
        Task<List<LocationListItem>> GetUserLocationsAsync(Guid userId);
        Task<LocationSettings> GetLocationByIdAsync(Guid locationId, Guid userId);
        Task<LocationSettings> UpdateLocationAsync(Guid locationId, UpdateLocationBasicSettingsRequest settings, Guid userId);
        Task<bool> SetDefaultLocationAsync(Guid locationId, Guid userId);
        Task<List<DaySchedule>> GetLocationScheduleAsync(Guid locationId);
        Task UpdateLocationScheduleAsync(Guid locationId, List<DaySchedule> newSchedule, Guid userId);
        Task<string> UploadLogoAsync(Guid locationId, IFormFile file, Guid userId);
        Task<DeletionRequestResponse> RequestLocationDeletionAsync(Guid locationId, Guid userId);
        Task<bool> SetLocationStatusAsync(Guid locationId, LocationStatus status, Guid userId);
        Task<LocationSettings> GetCurrentLocationAsync(Guid userId);
        Task<bool> UpdateUserPasswordAsync(Guid userId, UpdatePasswordRequest request);
        Task<ApiKeyResponse> GenerateApiKeyAsync(Guid locationId, Guid userId, bool regenerate = false);
        Task<ApiKeyResponse> GetApiKeyAsync(Guid locationId, Guid userId);
        Task<bool> ValidateApiKeyAsync(string apiKey, Guid locationId);
        Task<LocationSettings> UpdateLocationTimeZoneAsync(Guid locationId, string timeZone, Guid userId);
        Task<LocationSettings> UpdateLocationBookingContactAsync(
            Guid locationId,
            UpdateLocationBookingContactRequest request,
            Guid userId);
        Task<List<string>> GetAvailableTimeZonesAsync();
    }

    public class LocationService : ILocationService
    {
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly ApplicationDbContext _context;
        private readonly IWebHostEnvironment _environment;
        private readonly IPasswordHasher<object> _passwordHasher;
        private readonly IPaddleService _paddleService;
        private readonly ILogger<LocationService> _logger;
        private readonly ISlugService _slugService;
        private readonly IUploadsPathProvider _uploads;
        private readonly PaddleSettings _paddleSettings;
        private readonly IEmailService _emailService;
        private readonly IConfiguration _configuration;

        public LocationService(
            ApplicationDbContext context,
            IWebHostEnvironment environment,
            IPasswordHasher<object> passwordHasher,
            IPaddleService paddleService,
            ILogger<LocationService> logger,
            ITimeZoneHelper timeZoneHelper,
            ISlugService slugService,
            IUploadsPathProvider uploads,
            IOptions<PaddleSettings> paddleSettings,
            IEmailService emailService,
            IConfiguration configuration)
        {
            _context = context;
            _environment = environment;
            _passwordHasher = passwordHasher;
            _paddleService = paddleService;
            _uploads = uploads;
            _logger = logger;
            _timeZoneHelper = timeZoneHelper;
            _slugService = slugService;
            _paddleSettings = paddleSettings.Value;
            _emailService = emailService;
            _configuration = configuration;
        }

        public async Task<LocationSettings> CreateLocationAsync(CreateLocationRequest request, Guid userId)
        {
            var user = await _context.Users
                .Include(u => u.UserLocations)
                .FirstOrDefaultAsync(u => u.Id == userId);

            if (user == null)
                throw new UnauthorizedAccessException("User not found");

            var canCreateResult = await CanCreateNewLocationAsync(userId);
            if (!canCreateResult.CanCreate)
            {
                throw new InvalidOperationException(canCreateResult.Message);
            }

            var slug = await _slugService.GenerateUniqueSlugAsync(request.Name);
            var apiKey = await GenerateUniqueApiKeyAsync();

            var timeZone = string.IsNullOrEmpty(request.TimeZone) ? "America/New_York" : request.TimeZone;
            if (!_timeZoneHelper.IsValidTimeZone(timeZone))
            {
                throw new ArgumentException($"Invalid timezone: {timeZone}");
            }

    var baseUrl = "https://barberium.app"; // або беремо з конфігурації
    var privacyPolicyUrl = $"{baseUrl}/legal/privacy/{slug}";
    var termsUrl = $"{baseUrl}/legal/terms/{slug}";

    var newLocation = new LocationSettings
    {
        Name = request.Name,
        Address = request.Address,
        OwnerId = userId,
        Status = LocationStatus.Active,
        Slug = slug,
        ApiKey = apiKey,
        ApiKeyGeneratedAt = DateTime.UtcNow,
        TimeZone = timeZone,
        BufferTime = 10,
        Phone = request.Phone,
        Email = request.Email
    };

    _logger.LogInformation("Creating location with slug: {Slug} for location: {LocationName}", slug, request.Name);
    _logger.LogInformation("Legal URLs - Privacy: {PrivacyUrl}, Terms: {TermsUrl}", privacyPolicyUrl, termsUrl);

            _context.LocationSettings.Add(newLocation);
            await _context.SaveChangesAsync();

            _logger.LogInformation("Location saved with ID: {LocationId}, Slug: {Slug}, BufferTime: {BufferTime}",
                newLocation.Id, newLocation.Slug, newLocation.BufferTime);

            var userLocation = new UserLocation
            {
                UserId = userId,
                LocationId = newLocation.Id,
                IsDefault = false
            };

            _context.UserLocations.Add(userLocation);
            await _context.SaveChangesAsync();

            await CreateDefaultScheduleAsync(newLocation.Id);

            return newLocation;
        }

        private async Task<string> GenerateUniqueSlug(string locationName)
        {
            var baseSlug = GenerateSlug(locationName);

            if (string.IsNullOrWhiteSpace(baseSlug) || baseSlug == "location")
            {
                baseSlug = $"location-{Guid.NewGuid():N}".Substring(0, 20);
            }

            var slug = baseSlug;
            var counter = 1;

            while (await _context.LocationSettings.AnyAsync(l => l.Slug == slug))
            {
                if (counter <= 10)
                {
                    slug = $"{baseSlug}-{counter}";
                }
                else
                {
                    slug = $"{baseSlug}-{Guid.NewGuid():N}".Substring(0, 30);
                }
                counter++;

                if (counter > 1000)
                {
                    slug = $"{baseSlug}-{DateTime.UtcNow.Ticks}";
                    break;
                }
            }

            return slug;
        }

        private string GenerateSlug(string name)
        {
            if (string.IsNullOrWhiteSpace(name))
                return "location";

            name = name.ToLowerInvariant().Trim();
            name = Regex.Replace(name, @"\s+", "-");
            name = Regex.Replace(name, @"[^a-z0-9�-�����\s\-_]", "", RegexOptions.IgnoreCase);
            name = Regex.Replace(name, @"-+", "-");
            name = name.Trim('-', '_');

            if (string.IsNullOrWhiteSpace(name))
            {
                return $"location-{DateTime.UtcNow.Ticks}";
            }

            if (name.Length > 100)
                name = name.Substring(0, 100).Trim('-');

            return name;
        }

        public async Task<LocationCreationResult> CanCreateNewLocationAsync(Guid userId)
        {
            var user = await _context.Users
                .Include(u => u.UserLocations)
                .FirstOrDefaultAsync(u => u.Id == userId);
            if (user == null)
            {
                return new LocationCreationResult
                {
                    CanCreate = false,
                    Message = "User not found"
                };
            }
            var currentLocationsCount = user.UserLocations?.Count ?? 0;
            var locationLimit = await GetUserLocationLimitAsync(userId);
            if (locationLimit == 0)
            {
                return new LocationCreationResult
                {
                    CanCreate = false,
                    Message = "An active subscription is required to create locations",
                    NeedsSubscription = true,
                    CurrentCount = currentLocationsCount,
                    Limit = 0
                };
            }
            if (currentLocationsCount >= locationLimit)
            {
                return new LocationCreationResult
                {
                    CanCreate = false,
                    Message = $"Location limit reached ({locationLimit}). To create a new location, you need to upgrade your subscription.",
                    NeedsUpgrade = true,
                    CurrentCount = currentLocationsCount,
                    Limit = locationLimit
                };
            }
            return new LocationCreationResult
            {
                CanCreate = true,
                Message = "You can create a new location",
                CurrentCount = currentLocationsCount,
                Limit = locationLimit,
                Remaining = locationLimit - currentLocationsCount
            };
        }

        public async Task<int> GetUserLocationLimitAsync(Guid userId)
        {
            var user = await _context.Users.FindAsync(userId);
            if (user == null) return 0;
            if (!user.HasActiveSubscription()) return 0;

            const int baseLimit = 1;
            var extraSlots = user.PurchasedLocationSlots + user.TestLocationSlots;

            if (!string.IsNullOrEmpty(user.PaddleSubscriptionId))
            {
                try
                {
                    var subscription = await _paddleService.GetSubscriptionAsync(user.PaddleSubscriptionId);
                    if (subscription != null)
                    {
                        var extraLocations = 0;
                        var addonPriceId = _paddleSettings.LocationAddonPriceId;
                        foreach (var item in subscription.Items)
                        {
                            var priceId = item.ResolvedPriceId;
                            if (string.IsNullOrWhiteSpace(priceId))
                                continue;

                            if (!string.IsNullOrEmpty(addonPriceId) && priceId == addonPriceId)
                            {
                                extraLocations += item.Quantity;
                                continue;
                            }

                            try
                            {
                                var price = await _paddleService.GetPriceAsync(priceId);
                                if (price != null && IsLocationAddonPrice(price.Name, price.Description))
                                {
                                    extraLocations += item.Quantity;
                                }
                            }
                            catch (Exception ex)
                            {
                                _logger.LogWarning(ex, "Failed to get price for subscription item");
                            }
                        }
                        return baseLimit + Math.Max(extraLocations, extraSlots);
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to retrieve subscription information from Paddle");
                }
            }

            return baseLimit + Math.Max(0, extraSlots);
        }

        private static bool IsLocationAddonPrice(string? name, string? description)
        {
            var combined = $"{name} {description}".ToLowerInvariant();
            return combined.Contains("addon location")
                || combined.Contains("additional location")
                || combined.Contains("extra location");
        }

        public async Task<List<LocationListItem>> GetUserLocationsAsync(Guid userId)
        {
            var userLocations = await _context.UserLocations
                .Where(ul => ul.UserId == userId)
                .Include(ul => ul.Location)
                .Select(ul => new LocationListItem
                {
                    Id = ul.Location.Id,
                    Name = ul.Location.Name,
                    Address = ul.Location.Address,
                    Status = ul.Location.Status,
                    LogoUrl = ul.Location.LogoUrl,
                    IsDefault = ul.IsDefault,
                })
                .OrderByDescending(l => l.IsDefault)
                .ThenByDescending(l => l.Id)
                .ToListAsync();
            return userLocations;
        }

        public async Task<LocationSettings> GetLocationByIdAsync(Guid locationId, Guid userId)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }

            var location = await _context.LocationSettings
                .FirstOrDefaultAsync(l => l.Id == locationId);

            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }

            // �������� ������� �� ����� �������
            var generatedSchedule = await GenerateScheduleFromBarbersAsync(locationId);

            // ������ ������������ ������� �� ��'���� location
            location.Schedule = generatedSchedule;

            return location;
        }
        public async Task<LocationSettings> UpdateLocationAsync(Guid locationId, UpdateLocationBasicSettingsRequest settings, Guid userId)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }
            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }
            var nameChanged = location.Name != settings.Name;
            location.Name = settings.Name;
            location.Address = settings.Address;
            location.BufferTime = settings.BufferTime;
            if (nameChanged && !string.IsNullOrEmpty(settings.Name))
            {
                location.Slug = await _slugService.GenerateUniqueSlugAsync(settings.Name, location.Id);
            }
            await _context.SaveChangesAsync();
            return location;
        }

        public async Task<LocationSettings> UpdateLocationTimeZoneAsync(Guid locationId, string timeZone, Guid userId)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }
            if (!_timeZoneHelper.IsValidTimeZone(timeZone))
            {
                throw new ArgumentException($"Invalid timezone: {timeZone}");
            }
            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }
            location.TimeZone = timeZone;
            await _context.SaveChangesAsync();
            _logger.LogInformation("Updated timezone for location {LocationId} to {TimeZone}", locationId, timeZone);
            return location;
        }

        public async Task<LocationSettings> UpdateLocationBookingContactAsync(
            Guid locationId,
            UpdateLocationBookingContactRequest request,
            Guid userId)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }

            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }

            location.Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();
            location.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
            await _context.SaveChangesAsync();
            return location;
        }

        public async Task<List<string>> GetAvailableTimeZonesAsync()
        {
            return _timeZoneHelper.GetAvailableTimeZones();
        }

        public async Task<bool> SetDefaultLocationAsync(Guid locationId, Guid userId)
        {
            var hasAccess = await _context.UserLocations
                .AnyAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (!hasAccess)
                return false;
            var userLocations = await _context.UserLocations
                .Where(ul => ul.UserId == userId)
                .ToListAsync();
            foreach (var ul in userLocations)
            {
                ul.IsDefault = (ul.LocationId == locationId);
            }
            await _context.SaveChangesAsync();
            return true;
        }

        public async Task CreateDefaultScheduleAsync(Guid locationId)
        {
            _logger.LogInformation("CreateDefaultScheduleAsync is deprecated. Schedule is now generated from barbers' schedules.");
            await Task.CompletedTask;
        }

        public async Task<List<DaySchedule>> GetLocationScheduleAsync(Guid locationId)
        {
            return await GenerateScheduleFromBarbersAsync(locationId);
        }
        private async Task<List<DaySchedule>> GenerateScheduleFromBarbersAsync(Guid locationId, int? masterId = null)
        {
            var days = new[] { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" };
            var result = new List<DaySchedule>();

            // �������� ������� ���� �������
            var location = await _context.LocationSettings.FindAsync(locationId);
            var locationTimeZone = location?.TimeZone ?? "America/New_York";

            var mastersQuery = _context.Masters
                .Where(m => m.LocationId == locationId && m.IsActive);

            if (masterId.HasValue)
            {
                mastersQuery = mastersQuery.Where(m => m.Id == masterId.Value);
            }

            var masters = await mastersQuery
                .Include(m => m.WorkSchedule)
                .ToListAsync();

            if (!masters.Any())
            {
                return days.Select(day => new DaySchedule
                {
                    Day = day,
                    IsWorking = false,
                    Slots = new List<TimeSlot>(),
                    LocationSettingsId = locationId
                }).ToList();
            }

            foreach (var day in days)
            {
                var allSlots = new List<TimeSlot>();

                foreach (var master in masters)
                {
                    int dayOfWeek = Array.IndexOf(days, day) + 1;

                    var masterSchedule = master.WorkSchedule?
                        .FirstOrDefault(ws => ws.Day == dayOfWeek);

                    if (masterSchedule?.IsWorking == true && masterSchedule.Slots != null)
                    {
                        var slots = masterSchedule.Slots;
                        if (slots.Any())
                        {
                            foreach (var slot in slots)
                            {
                                if (!string.IsNullOrEmpty(slot.StartTime) && !string.IsNullOrEmpty(slot.EndTime))
                                {
                                    // �������Ӫ�� ��� � UTC � ��������� ���
                                    var startTimeUtc = TimeSpan.Parse(slot.StartTime);
                                    var endTimeUtc = TimeSpan.Parse(slot.EndTime);

                                    var startTimeLocal = ConvertUtcTimeToLocationTime(startTimeUtc, locationTimeZone);
                                    var endTimeLocal = ConvertUtcTimeToLocationTime(endTimeUtc, locationTimeZone);

                                    allSlots.Add(new TimeSlot
                                    {
                                        StartTime = startTimeLocal.ToString(@"hh\:mm"),
                                        EndTime = endTimeLocal.ToString(@"hh\:mm")
                                    });
                                }
                            }
                        }
                    }
                }

                if (allSlots.Any())
                {
                    var mergedSlots = MergeTimeSlots(allSlots);
                    result.Add(new DaySchedule
                    {
                        Day = day,
                        IsWorking = true,
                        Slots = mergedSlots,
                        LocationSettingsId = locationId
                    });
                }
                else
                {
                    result.Add(new DaySchedule
                    {
                        Day = day,
                        IsWorking = false,
                        Slots = new List<TimeSlot>(),
                        LocationSettingsId = locationId
                    });
                }
            }

            return result;
        }

        private TimeSpan ConvertUtcTimeToLocationTime(TimeSpan utcTime, string locationTimeZone)
        {
            try
            {
                // ��������� ���� � ������������ ���� + UTC ���
                var today = DateTime.UtcNow.Date;
                var utcDateTime = today.Add(utcTime);

                // ���������� � ��������� ���
                var timeZoneInfo = _timeZoneHelper.GetTimeZoneInfo(locationTimeZone);
                var localDateTime = TimeZoneInfo.ConvertTimeFromUtc(utcDateTime, timeZoneInfo);

                // ��������� ����� ���
                return localDateTime.TimeOfDay;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error converting time from UTC to {TimeZone}", locationTimeZone);
                return utcTime;
            }
        }
        private List<TimeSlot> MergeTimeSlots(List<TimeSlot> slots)
        {
            if (!slots.Any()) return new List<TimeSlot>();

            var timeRanges = slots.Select(s => new
            {
                Start = TimeSpan.Parse(s.StartTime),
                End = TimeSpan.Parse(s.EndTime)
            }).OrderBy(t => t.Start).ToList();

            var merged = new List<TimeSlot>();
            var current = timeRanges[0];

            for (int i = 1; i < timeRanges.Count; i++)
            {
                var next = timeRanges[i];

                if (current.End >= next.Start)
                {
                    current = new
                    {
                        Start = current.Start,
                        End = current.End > next.End ? current.End : next.End
                    };
                }
                else
                {
                    merged.Add(new TimeSlot
                    {
                        StartTime = current.Start.ToString(@"hh\:mm"),
                        EndTime = current.End.ToString(@"hh\:mm")
                    });
                    current = next;
                }
            }

            merged.Add(new TimeSlot
            {
                StartTime = current.Start.ToString(@"hh\:mm"),
                EndTime = current.End.ToString(@"hh\:mm")
            });

            return merged;
        }

        public async Task UpdateLocationScheduleAsync(Guid locationId, List<DaySchedule> newSchedule, Guid userId)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);

            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }

            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }

            var oldSchedules = await _context.DaySchedules
                .Where(ds => ds.LocationSettingsId == locationId)
                .Include(ds => ds.Slots)
                .ToListAsync();

            foreach (var schedule in oldSchedules)
            {
                if (schedule.Slots != null && schedule.Slots.Any())
                {
                    _context.TimeSlots.RemoveRange(schedule.Slots);
                }
                _context.DaySchedules.Remove(schedule);
            }

            foreach (var daySchedule in newSchedule)
            {
                daySchedule.LocationSettingsId = locationId;
                daySchedule.LocationSettings = location;

                if (daySchedule.Slots != null)
                {
                    foreach (var slot in daySchedule.Slots)
                    {
                        slot.DaySchedule = daySchedule;
                        slot.DayScheduleId = 0;
                    }
                }

                _context.DaySchedules.Add(daySchedule);
            }

            await _context.SaveChangesAsync();
        }

        public async Task<string> UploadLogoAsync(Guid locationId, IFormFile file, Guid userId)
        {
            var hasAccess = await _context.UserLocations
                .AnyAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (!hasAccess)
                throw new UnauthorizedAccessException("No access to this location");
            if (file == null || file.Length == 0)
                throw new ArgumentException("File is empty");
            var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
            var extension = Path.GetExtension(file.FileName).ToLower();
            if (!allowedExtensions.Contains(extension))
                throw new ArgumentException("Allowed formats: JPG, JPEG, PNG, GIF, WebP");
            if (file.Length > 5 * 1024 * 1024)
                throw new ArgumentException("File size must not exceed 5MB");
            var fileName = $"logo_{locationId}_{Guid.NewGuid()}{extension}";
            var uploadsFolder = _uploads.GetFolderPath("logos");
            var filePath = Path.Combine(uploadsFolder, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }
            var logoUrl = _uploads.BuildPublicUrl("logos", fileName);
            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location != null)
            {
                if (!string.IsNullOrEmpty(location.LogoUrl))
                {
                    var oldLogoPath = _uploads.TryResolvePhysicalPath(location.LogoUrl);
                    if (oldLogoPath != null)
                    {
                        System.IO.File.Delete(oldLogoPath);
                    }
                }
                location.LogoUrl = logoUrl;
                await _context.SaveChangesAsync();
            }
            return logoUrl;
        }

        public async Task<ApiKeyResponse> GenerateApiKeyAsync(Guid locationId, Guid userId, bool regenerate = false)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }
            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }
            if (!string.IsNullOrEmpty(location.ApiKey) && !regenerate)
            {
                return new ApiKeyResponse
                {
                    LocationId = locationId,
                    ApiKey = location.ApiKey,
                    GeneratedAt = location.ApiKeyGeneratedAt ?? DateTime.UtcNow,
                    Message = "API key already exists"
                };
            }
            var newApiKey = await GenerateUniqueApiKeyAsync();
            location.ApiKey = newApiKey;
            location.ApiKeyGeneratedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            _logger.LogInformation("Generated new API key for location {LocationId} by user {UserId}", locationId, userId);
            return new ApiKeyResponse
            {
                LocationId = locationId,
                ApiKey = newApiKey,
                GeneratedAt = location.ApiKeyGeneratedAt.Value,
                Message = regenerate ? "API key successfully regenerated" : "API key successfully generated"
            };
        }

        public async Task<ApiKeyResponse> GetApiKeyAsync(Guid locationId, Guid userId)
        {
            var userLocation = await _context.UserLocations
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }
            var location = await _context.LocationSettings.FindAsync(locationId);
            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }
            if (string.IsNullOrEmpty(location.ApiKey))
            {
                return new ApiKeyResponse
                {
                    LocationId = locationId,
                    ApiKey = string.Empty,
                    Message = "API key not generated yet"
                };
            }
            return new ApiKeyResponse
            {
                LocationId = locationId,
                ApiKey = location.ApiKey,
                GeneratedAt = location.ApiKeyGeneratedAt ?? DateTime.UtcNow,
                Message = "API key retrieved"
            };
        }

        public async Task<bool> ValidateApiKeyAsync(string apiKey, Guid locationId)
        {
            if (string.IsNullOrEmpty(apiKey))
                return false;
            var location = await _context.LocationSettings
                .FirstOrDefaultAsync(l => l.Id == locationId && l.ApiKey == apiKey);
            return location != null;
        }

        private async Task<string> GenerateUniqueApiKeyAsync()
        {
            const string prefix = "loc_";
            const int keyLength = 32;
            bool isUnique = false;
            string apiKey = string.Empty;
            while (!isUnique)
            {
                var randomBytes = new byte[keyLength];
                using (var rng = System.Security.Cryptography.RandomNumberGenerator.Create())
                {
                    rng.GetBytes(randomBytes);
                    apiKey = prefix + Convert.ToBase64String(randomBytes)
                        .Replace("/", "_")
                        .Replace("+", "-")
                        .Replace("=", "");
                }
                isUnique = !await _context.LocationSettings.AnyAsync(l => l.ApiKey == apiKey);
            }
            return apiKey;
        }

        public async Task<DeletionRequestResponse> RequestLocationDeletionAsync(Guid locationId, Guid userId)
        {
            var userLocation = await _context.UserLocations
                .Include(ul => ul.User)
                .FirstOrDefaultAsync(ul => ul.UserId == userId && ul.LocationId == locationId);

            if (userLocation == null)
            {
                throw new UnauthorizedAccessException("You do not have access to this location");
            }

            var location = await _context.LocationSettings
                .FirstOrDefaultAsync(l => l.Id == locationId);

            if (location == null)
            {
                throw new KeyNotFoundException("Location not found");
            }

            _logger.LogInformation(
                "Deletion request for location {LocationId} ({LocationName}) from user {UserId}",
                locationId,
                location.Name,
                userId);

            var deletionRequest = new DeletionRequest
            {
                LocationId = locationId,
                LocationName = location.Name,
                UserEmail = userLocation.User?.Email ?? "unknown",
                RequestedAt = DateTime.UtcNow
            };

            var supportEmail = (_configuration["SupportEmail"]
                ?? _configuration["DeveloperEmail"]
                ?? "support@barberium.app").Trim();

            var subject = $"Location Deletion Request: {location.Name}";
            var htmlBody = $"""
                <h2>Location Deletion Request</h2>
                <p><strong>Location:</strong> {location.Name}</p>
                <p><strong>Location ID:</strong> {locationId}</p>
                <p><strong>Requested by:</strong> {deletionRequest.UserEmail}</p>
                <p><strong>Requested at (UTC):</strong> {deletionRequest.RequestedAt:yyyy-MM-dd HH:mm:ss}</p>
                <hr/>
                <p>Please contact the user and process the deletion manually.</p>
                """;
            var textBody = $"""
                Location Deletion Request

                Location: {location.Name}
                Location ID: {locationId}
                Requested by: {deletionRequest.UserEmail}
                Requested at (UTC): {deletionRequest.RequestedAt:yyyy-MM-dd HH:mm:ss}

                Please contact the user and process the deletion manually.
                """;

            var replyToEmail = deletionRequest.UserEmail.Contains('@') ? deletionRequest.UserEmail : null;
            var emailSent = await _emailService.SendSupportNotificationAsync(subject, htmlBody, textBody, replyToEmail);
            if (!emailSent)
            {
                throw new InvalidOperationException(
                    "Failed to send deletion request to support. Please try again or email support@barberium.app directly.");
            }

            return new DeletionRequestResponse
            {
                Message = "Deletion request has been sent to support team. They will process your request shortly.",
                RequestSent = true,
                SupportEmail = supportEmail
            };
        }

        public async Task<bool> SetLocationStatusAsync(Guid locationId, LocationStatus status, Guid userId)
        {
            var location = await _context.LocationSettings
                .FirstOrDefaultAsync(l => l.Id == locationId && l.OwnerId == userId);
            if (location == null)
                return false;
            location.Status = status;
            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<UserLocationsInfo> GetUserLocationsInfoAsync(Guid userId)
        {
            var user = await _context.Users
                .Include(u => u.UserLocations)
                .FirstOrDefaultAsync(u => u.Id == userId);
            if (user == null)
            {
                throw new UnauthorizedAccessException("User not found");
            }
            var currentCount = user.UserLocations?.Count ?? 0;
            var limit = await GetUserLocationLimitAsync(userId);
            var canCreateResult = await CanCreateNewLocationAsync(userId);
            return new UserLocationsInfo
            {
                UserId = userId,
                CurrentLocationsCount = currentCount,
                LocationLimit = limit,
                CanCreateNewLocation = canCreateResult.CanCreate,
                RemainingLocations = Math.Max(0, limit - currentCount),
                SubscriptionStatus = user.SubscriptionStatus ?? "inactive",
                Message = canCreateResult.Message
            };
        }

        public async Task<bool> UpdateUserPasswordAsync(Guid userId, UpdatePasswordRequest request)
        {
            var user = await _context.Users.FindAsync(userId);
            if (user == null)
                return false;
            if (!PasswordHasher.VerifyPassword(request.CurrentPassword, user.Password))
                return false;
            if (PasswordHasher.VerifyPassword(request.NewPassword, user.Password))
                return false;
            user.Password = PasswordHasher.HashPassword(request.NewPassword);
            user.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return true;
        }
        public async Task<LocationSettings> GetCurrentLocationAsync(Guid userId)
        {
            var defaultLocation = await _context.UserLocations
                .Where(ul => ul.UserId == userId && ul.IsDefault)
                .Include(ul => ul.Location)
                .Select(ul => ul.Location)
                .FirstOrDefaultAsync();

            if (defaultLocation == null)
            {
                defaultLocation = await _context.UserLocations
                    .Where(ul => ul.UserId == userId)
                    .Select(ul => ul.Location)
                    .FirstOrDefaultAsync();
            }

            if (defaultLocation == null)
                throw new KeyNotFoundException("User has no locations");

            // �������� ������� �� ����� �������
            var generatedSchedule = await GenerateScheduleFromBarbersAsync(defaultLocation.Id);
            defaultLocation.Schedule = generatedSchedule;

            return defaultLocation;
        }
    }
}