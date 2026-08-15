using Microsoft.EntityFrameworkCore;
using server.Constants;
using server.Data;
using server.Models;

namespace server.Services;

/// <summary>
/// Seeds a demo barbershop owner account with three fully populated locations for production demos.
/// Configure via Demo__Login / Demo__Password on Render, or Demo:Login / Demo:Password locally.
/// Set Demo__SeedEnabled=false to disable.
/// </summary>
public static class DemoBarbershopSeeder
{
    private const string DefaultLogin = "demo@classiccuts.app";
    private const string DefaultPassword = "ClassicCuts2026!";
    private const string BusinessName = "Classic Cuts Barbershop";

    private static readonly string[] DayNames =
        ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    public static async Task SeedAsync(IServiceProvider services, IConfiguration configuration)
    {
        var enabled = configuration.GetValue("Demo:SeedEnabled", true);
        if (!enabled)
        {
            Console.WriteLine("Demo barbershop seed skipped (Demo:SeedEnabled=false).");
            return;
        }

        var login = configuration["Demo:Login"];
        if (string.IsNullOrWhiteSpace(login)) login = DefaultLogin;
        var password = configuration["Demo:Password"];
        if (string.IsNullOrWhiteSpace(password)) password = DefaultPassword;

        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var slugService = scope.ServiceProvider.GetRequiredService<ISlugService>();
        var masterService = scope.ServiceProvider.GetRequiredService<IMasterService>();

        var normalizedLogin = login.Trim().ToLowerInvariant();

        var existingUser = await context.Users
            .Include(u => u.UserLocations)
            .FirstOrDefaultAsync(u => u.Email == normalizedLogin || u.Username == normalizedLogin);

        if (existingUser != null && await IsFullySeededAsync(context, existingUser.Id))
        {
            existingUser.Password = PasswordHasher.HashPassword(password);
            existingUser.UpdatedAt = DateTime.UtcNow;
            await context.SaveChangesAsync();
            Console.WriteLine($"Demo barbershop already seeded; password refreshed for {normalizedLogin}.");
            return;
        }

        try
        {
            var user = existingUser ?? await CreateUserAsync(context, normalizedLogin, password);
            await EnsureUserSubscriptionAsync(context, user, password);

            var locationDefs = GetLocationDefinitions();
            var locationIds = new List<Guid>();

            foreach (var (index, def) in locationDefs.Select((d, i) => (i, d)))
            {
                var location = await GetOrCreateLocationAsync(context, slugService, user, def, index == 0);
                locationIds.Add(location.Id);
                await SeedLocationDataAsync(context, masterService, location, def, index + 1);
            }

            Console.WriteLine(
                $"Demo barbershop seeded: {normalizedLogin} with {locationIds.Count} locations " +
                $"(IDs: {string.Join(", ", locationIds)}).");
        }
        catch (Exception ex)
        {
            Console.WriteLine($"Demo barbershop seed failed: {ex.Message}");
        }
    }

    private static async Task<bool> IsFullySeededAsync(ApplicationDbContext context, Guid userId)
    {
        var locationCount = await context.UserLocations.CountAsync(ul => ul.UserId == userId);
        if (locationCount < 3) return false;

        var locationIds = await context.UserLocations
            .Where(ul => ul.UserId == userId)
            .Select(ul => ul.LocationId)
            .ToListAsync();

        foreach (var locationId in locationIds)
        {
            var hasMasters = await context.Masters.AnyAsync(m => m.LocationId == locationId);
            var hasServices = await context.Services.AnyAsync(s => s.LocationId == locationId);
            var hasClients = await context.Clients.AnyAsync(c => c.LocationId == locationId);
            if (!hasMasters || !hasServices || !hasClients) return false;
        }

        return true;
    }

    private static async Task<User> CreateUserAsync(ApplicationDbContext context, string login, string password)
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            Username = login,
            Email = login,
            Role = UserRoles.Admin,
            Password = PasswordHasher.HashPassword(password),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
            SubscriptionStatus = "active",
            TrialStartedAt = DateTime.UtcNow,
            TrialEndDate = DateTime.UtcNow.AddYears(10),
            SubscriptionStartedAt = DateTime.UtcNow,
            SubscriptionEndsAt = DateTime.UtcNow.AddYears(10),
            BookingSlug = await slugServiceGenerateBusinessSlug(context, BusinessName),
            BookingButtonColor = "#1a1a2e",
            TestLocationSlots = 2
        };

        context.Users.Add(user);
        await context.SaveChangesAsync();
        return user;
    }

    private static async Task<string> slugServiceGenerateBusinessSlug(ApplicationDbContext context, string name)
    {
        var baseSlug = Slugify(name);
        var slug = baseSlug;
        var counter = 1;
        while (await context.Users.AnyAsync(u => u.BookingSlug == slug))
        {
            slug = $"{baseSlug}-{counter++}";
        }

        return slug;
    }

    private static string Slugify(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return "location";
        var slug = input.ToLowerInvariant().Trim();
        slug = System.Text.RegularExpressions.Regex.Replace(slug, @"[^a-z0-9\s-]", "");
        slug = System.Text.RegularExpressions.Regex.Replace(slug, @"\s+", "-");
        slug = System.Text.RegularExpressions.Regex.Replace(slug, @"-+", "-").Trim('-');
        return string.IsNullOrEmpty(slug) ? "location" : slug;
    }

    private static async Task EnsureUserSubscriptionAsync(ApplicationDbContext context, User user, string password)
    {
        user.SubscriptionStatus = "active";
        user.TrialStartedAt ??= DateTime.UtcNow;
        user.TrialEndDate = DateTime.UtcNow.AddYears(10);
        user.SubscriptionStartedAt ??= DateTime.UtcNow;
        user.SubscriptionEndsAt = DateTime.UtcNow.AddYears(10);
        user.TestLocationSlots = Math.Max(user.TestLocationSlots, 2);
        user.BookingSlug ??= await slugServiceGenerateBusinessSlug(context, BusinessName);
        user.BookingButtonColor ??= "#1a1a2e";
        user.Password = PasswordHasher.HashPassword(password);
        user.UpdatedAt = DateTime.UtcNow;
        await context.SaveChangesAsync();
    }

    private static async Task<LocationSettings> GetOrCreateLocationAsync(
        ApplicationDbContext context,
        ISlugService slugService,
        User user,
        LocationSeedDefinition def,
        bool isDefault)
    {
        var existingLink = await context.UserLocations
            .Include(ul => ul.Location)
            .FirstOrDefaultAsync(ul =>
                ul.UserId == user.Id && ul.Location != null && ul.Location.Name == def.Name);

        if (existingLink?.Location != null)
        {
            var loc = existingLink.Location;
            loc.Address = def.Address;
            loc.Phone = def.Phone;
            loc.Email = def.Email;
            loc.TimeZone = def.TimeZone;
            loc.BufferTime = def.BufferTime;
            loc.GoogleReviewUrl = def.GoogleReviewUrl;
            loc.Status = LocationStatus.Active;
            if (string.IsNullOrEmpty(loc.ApiKey))
            {
                loc.ApiKey = await GenerateUniqueApiKeyAsync(context);
                loc.ApiKeyGeneratedAt = DateTime.UtcNow;
            }

            existingLink.IsDefault = isDefault;
            await context.SaveChangesAsync();
            return loc;
        }

        var slug = await slugService.GenerateUniqueSlugAsync(def.Name);
        var location = new LocationSettings
        {
            Name = def.Name,
            Address = def.Address,
            OwnerId = user.Id,
            Status = LocationStatus.Active,
            Slug = slug,
            TimeZone = def.TimeZone,
            BufferTime = def.BufferTime,
            Phone = def.Phone,
            Email = def.Email,
            GoogleReviewUrl = def.GoogleReviewUrl,
            ApiKey = await GenerateUniqueApiKeyAsync(context),
            ApiKeyGeneratedAt = DateTime.UtcNow
        };

        context.LocationSettings.Add(location);
        await context.SaveChangesAsync();

        context.UserLocations.Add(new UserLocation
        {
            UserId = user.Id,
            LocationId = location.Id,
            IsDefault = isDefault
        });
        await context.SaveChangesAsync();

        return location;
    }

    private static async Task SeedLocationDataAsync(
        ApplicationDbContext context,
        IMasterService masterService,
        LocationSettings location,
        LocationSeedDefinition def,
        int locationIndex)
    {
        if (await IsLocationFullySeededAsync(context, location.Id))
        {
            Console.WriteLine($"Location '{location.Name}' already fully seeded, skipping.");
            return;
        }

        var hasMasters = await context.Masters.AnyAsync(m => m.LocationId == location.Id);
        List<Service> services;
        List<Master> masters;

        if (hasMasters)
        {
            services = await context.Services.Where(s => s.LocationId == location.Id).ToListAsync();
            masters = await context.Masters.Where(m => m.LocationId == location.Id).ToListAsync();

            if (!services.Any())
            {
                services = await CreateServicesAsync(context, location.Id, def.Services);
                await LinkServicesToMastersAsync(context, services, masters);
            }
        }
        else
        {
            services = await CreateServicesAsync(context, location.Id, def.Services);
            masters = new List<Master>();

            foreach (var masterDef in def.Masters)
            {
                var schedule = BuildWorkSchedule(masterDef, location.TimeZone);
                var master = await masterService.CreateMasterAsync(new MasterCreateUpdateModel
                {
                    Name = masterDef.Name,
                    IsActive = true,
                    LocationId = location.Id,
                    WorkSchedule = schedule
                });
                masters.Add(master);
            }

            await LinkServicesToMastersAsync(context, services, masters);
        }

        await CreateNotificationSettingsAsync(context, location.Id);
        await CreateReminderSettingAsync(context, location.Id);
        await CreateDiscountsAsync(context, location.Id);

        if (!await context.Clients.AnyAsync(c => c.LocationId == location.Id))
        {
            await CreateClientsAndBookingsAsync(context, location, masters, services, locationIndex);
        }

        if (masters.Count > 0)
        {
            await CreateHolidayAsync(context, location.Id, masters[0].Id);
        }
    }

    private static async Task LinkServicesToMastersAsync(
        ApplicationDbContext context,
        List<Service> services,
        List<Master> masters)
    {
        foreach (var service in services)
        {
            foreach (var master in masters)
            {
                var exists = await context.ServiceMasters.AnyAsync(sm =>
                    sm.ServiceId == service.Id && sm.MasterId == master.Id);
                if (exists) continue;

                context.ServiceMasters.Add(new ServiceMaster
                {
                    ServiceId = service.Id,
                    MasterId = master.Id
                });
            }
        }

        await context.SaveChangesAsync();
    }

    private static async Task<bool> IsLocationFullySeededAsync(ApplicationDbContext context, Guid locationId) =>
        await context.Masters.AnyAsync(m => m.LocationId == locationId) &&
        await context.Services.AnyAsync(s => s.LocationId == locationId) &&
        await context.Clients.AnyAsync(c => c.LocationId == locationId) &&
        await context.Discounts.AnyAsync(d => d.LocationId == locationId);

    private static async Task<List<Service>> CreateServicesAsync(
        ApplicationDbContext context,
        Guid locationId,
        IReadOnlyList<ServiceSeedDefinition> definitions)
    {
        var services = new List<Service>();
        foreach (var def in definitions)
        {
            var service = new Service
            {
                Name = def.Name,
                Description = def.Description,
                Price = def.Price,
                DurationMinutes = def.DurationMinutes,
                IsActive = true,
                LocationId = locationId,
                CreatedAt = DateTime.UtcNow
            };
            context.Services.Add(service);
            services.Add(service);
        }

        await context.SaveChangesAsync();
        return services;
    }

    private static List<WorkingDay> BuildWorkSchedule(MasterSeedDefinition masterDef, string timeZone)
    {
        var schedule = new List<WorkingDay>();
        for (var day = 1; day <= 7; day++)
        {
            var isSaturday = day == 6;
            var isSunday = day == 7;
            var isWorking = !isSunday && (!isSaturday || masterDef.WorksSaturday);

            var daySchedule = new WorkingDay
            {
                Day = day,
                DayName = DayNames[day - 1],
                IsWorking = isWorking,
                Slots = new List<WorkingTimeSlot>()
            };

            if (isWorking)
            {
                var (start, end) = isSaturday ? ("10:00", "16:00") : ("09:00", "18:00");
                daySchedule.Slots.Add(new WorkingTimeSlot
                {
                    StartTime = ConvertLocalTimeToUtcString(start, timeZone),
                    EndTime = ConvertLocalTimeToUtcString(end, timeZone)
                });
            }

            schedule.Add(daySchedule);
        }

        return schedule;
    }

    private static string ConvertLocalTimeToUtcString(string localTime, string timeZoneId)
    {
        try
        {
            var time = TimeSpan.Parse(localTime);
            var timeZone = TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
            var localDateTime = DateTime.SpecifyKind(DateTime.UtcNow.Date.Add(time), DateTimeKind.Unspecified);
            var utc = TimeZoneInfo.ConvertTimeToUtc(localDateTime, timeZone);
            return utc.ToString(@"HH\:mm");
        }
        catch
        {
            return localTime;
        }
    }

    private static async Task CreateNotificationSettingsAsync(ApplicationDbContext context, Guid locationId)
    {
        var types = new Dictionary<string, (string Title, string Description, bool IsActive)>
        {
            ["Creation"] = ("Appointment created", "Email when a new appointment is booked", true),
            ["Cancellation"] = ("Appointment cancelled", "Email when an appointment is cancelled", true),
            ["Reminder"] = ("Appointment reminder", "Reminder before the visit", true),
            ["Completion"] = ("Thank you after visit", "Follow-up with Google review link", true)
        };

        foreach (var (id, meta) in types)
        {
            var exists = await context.NotificationSettings
                .AnyAsync(ns => ns.Id == id && ns.LocationId == locationId);
            if (exists) continue;

            context.NotificationSettings.Add(new NotificationSetting
            {
                Id = id,
                Title = meta.Title,
                Description = meta.Description,
                IsActive = meta.IsActive,
                IsEmailEnabled = true,
                LocationId = locationId
            });
        }

        await context.SaveChangesAsync();
    }

    private static async Task CreateReminderSettingAsync(ApplicationDbContext context, Guid locationId)
    {
        if (await context.ReminderTimeSettings.AnyAsync(r => r.LocationId == locationId)) return;

        context.ReminderTimeSettings.Add(new ReminderTimeSetting
        {
            LocationId = locationId,
            Value = 1,
            Type = "Hours",
            DisplayText = "1 hour before",
            UpdatedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();
    }

    private static async Task CreateDiscountsAsync(ApplicationDbContext context, Guid locationId)
    {
        if (await context.Discounts.AnyAsync(d => d.LocationId == locationId)) return;

        var now = DateTime.UtcNow;

        var generalDiscount = new Discount
        {
            Name = "Happy Hour — 10% off weekdays",
            Type = DiscountType.GeneralDiscount,
            IsActive = true,
            StartDate = now.AddMonths(-1),
            EndDate = now.AddMonths(6),
            LocationId = locationId
        };
        context.Discounts.Add(generalDiscount);
        await context.SaveChangesAsync();

        context.PromotionDetails.Add(new PromotionDetails
        {
            DiscountId = generalDiscount.Id,
            Type = DiscountType.GeneralDiscount,
            Name = generalDiscount.Name,
            ValueType = DiscountValueType.Percentage,
            Value = 10,
            AppliesToAllServices = true,
            StartDate = generalDiscount.StartDate,
            EndDate = generalDiscount.EndDate,
            LocationId = locationId
        });

        var promoDiscount = new Discount
        {
            Name = "Welcome discount",
            Type = DiscountType.PromoCode,
            PromoCode = "WELCOME15",
            IsActive = true,
            StartDate = now.AddMonths(-1),
            EndDate = now.AddYears(1),
            LocationId = locationId
        };
        context.Discounts.Add(promoDiscount);
        await context.SaveChangesAsync();

        context.PromotionDetails.Add(new PromotionDetails
        {
            DiscountId = promoDiscount.Id,
            Type = DiscountType.PromoCode,
            Name = promoDiscount.Name,
            PromoCode = "WELCOME15",
            ValueType = DiscountValueType.Percentage,
            Value = 15,
            AppliesToAllServices = true,
            StartDate = promoDiscount.StartDate,
            EndDate = promoDiscount.EndDate,
            LocationId = locationId
        });

        await context.SaveChangesAsync();
    }

    private static async Task CreateClientsAndBookingsAsync(
        ApplicationDbContext context,
        LocationSettings location,
        List<Master> masters,
        List<Service> services,
        int locationIndex)
    {
        var timeZone = TimeZoneInfo.FindSystemTimeZoneById(location.TimeZone);
        var clients = new List<Client>();

        var clientDefs = GetClientDefinitions(locationIndex);
        foreach (var def in clientDefs)
        {
            var client = new Client
            {
                FullName = def.Name,
                PhoneNumber = def.Phone,
                Email = def.Email,
                LocationId = location.Id,
                BookingsCount = 0
            };
            context.Clients.Add(client);
            clients.Add(client);
        }

        await context.SaveChangesAsync();

        var haircut = services.First(s => s.Name.Contains("Haircut", StringComparison.OrdinalIgnoreCase)
                                          && !s.Name.Contains("Kids", StringComparison.OrdinalIgnoreCase)
                                          && !s.Name.Contains("Beard", StringComparison.OrdinalIgnoreCase));
        var fade = services.FirstOrDefault(s => s.Name.Contains("Fade", StringComparison.OrdinalIgnoreCase)) ?? haircut;
        var beard = services.FirstOrDefault(s => s.Name.Contains("Beard", StringComparison.OrdinalIgnoreCase)
                                                 && !s.Name.Contains("+", StringComparison.OrdinalIgnoreCase));

        var bookingPlans = new[]
        {
            (ClientIdx: 0, MasterIdx: 0, Service: haircut, DaysOffset: -14, Hour: 11, Status: Booking.StatusType.Completed),
            (ClientIdx: 1, MasterIdx: 1, Service: fade, DaysOffset: -7, Hour: 14, Status: Booking.StatusType.Completed),
            (ClientIdx: 2, MasterIdx: 0, Service: haircut, DaysOffset: -3, Hour: 10, Status: Booking.StatusType.Completed),
            (ClientIdx: 3, MasterIdx: masters.Count > 2 ? 2 : 0, Service: fade, DaysOffset: 1, Hour: 15, Status: Booking.StatusType.Confirmed),
            (ClientIdx: 4, MasterIdx: 1, Service: beard ?? haircut, DaysOffset: 2, Hour: 12, Status: Booking.StatusType.Confirmed),
            (ClientIdx: 0, MasterIdx: 0, Service: haircut, DaysOffset: 5, Hour: 16, Status: Booking.StatusType.Pending)
        };

        foreach (var plan in bookingPlans)
        {
            if (plan.ClientIdx >= clients.Count) continue;
            var master = masters[Math.Min(plan.MasterIdx, masters.Count - 1)];
            var client = clients[plan.ClientIdx];
            var localStart = DateTime.UtcNow.Date.AddDays(plan.DaysOffset).AddHours(plan.Hour);
            var startUtc = TimeZoneInfo.ConvertTimeToUtc(
                DateTime.SpecifyKind(localStart, DateTimeKind.Unspecified), timeZone);
            var endUtc = startUtc.AddMinutes(plan.Service.DurationMinutes);

            var booking = new Booking
            {
                Id = Guid.NewGuid(),
                ClientId = client.Id,
                MasterId = master.Id,
                LocationId = location.Id,
                StartTime = startUtc,
                EndTime = endUtc,
                TotalPrice = plan.Service.Price,
                Status = plan.Status,
                CreatedAt = startUtc.AddDays(-2),
                UpdatedAt = DateTime.UtcNow
            };

            context.Bookings.Add(booking);
            context.BookingServices.Add(new Models.BookingService
            {
                BookingId = booking.Id,
                ServiceId = plan.Service.Id,
                Price = plan.Service.Price,
                CreatedAt = booking.CreatedAt
            });

            client.BookingsCount++;
            client.LastBookingDate = plan.Status == Booking.StatusType.Completed ? startUtc : client.LastBookingDate;
        }

        await context.SaveChangesAsync();
    }

    private static async Task CreateHolidayAsync(ApplicationDbContext context, Guid locationId, int masterId)
    {
        var holidayDate = DateTime.UtcNow.Date.AddDays(21);
        if (await context.Holidays.AnyAsync(h => h.LocationId == locationId && h.Date == holidayDate)) return;

        context.Holidays.Add(new Holiday
        {
            Date = holidayDate,
            LocationId = locationId,
            MasterId = masterId,
            Reason = "Team training day"
        });
        await context.SaveChangesAsync();
    }

    private static async Task<string> GenerateUniqueApiKeyAsync(ApplicationDbContext context)
    {
        const string prefix = "loc_";
        while (true)
        {
            var bytes = new byte[32];
            using (var rng = System.Security.Cryptography.RandomNumberGenerator.Create())
            {
                rng.GetBytes(bytes);
            }

            var apiKey = prefix + Convert.ToBase64String(bytes)
                .Replace("/", "_")
                .Replace("+", "-")
                .Replace("=", "");

            if (!await context.LocationSettings.AnyAsync(l => l.ApiKey == apiKey))
                return apiKey;
        }
    }

    private static IReadOnlyList<LocationSeedDefinition> GetLocationDefinitions() =>
    [
        new(
            Name: "Classic Cuts — Manhattan",
            Address: "142 E 34th St, New York, NY 10016",
            Phone: "+1 (212) 555-0101",
            Email: "manhattan@classiccuts.app",
            TimeZone: "America/New_York",
            BufferTime: 10,
            GoogleReviewUrl: "https://g.page/r/classic-cuts-manhattan/review",
            Masters:
            [
                new("Marcus Johnson", WorksSaturday: true),
                new("Diego Rivera", WorksSaturday: true),
                new("Tyler Brooks", WorksSaturday: false)
            ],
            Services: StandardServices()),

        new(
            Name: "Classic Cuts — Brooklyn",
            Address: "489 Atlantic Ave, Brooklyn, NY 11217",
            Phone: "+1 (718) 555-0202",
            Email: "brooklyn@classiccuts.app",
            TimeZone: "America/New_York",
            BufferTime: 15,
            GoogleReviewUrl: "https://g.page/r/classic-cuts-brooklyn/review",
            Masters:
            [
                new("James Wilson", WorksSaturday: true),
                new("Andre Thompson", WorksSaturday: true)
            ],
            Services: StandardServices()),

        new(
            Name: "Classic Cuts — Queens",
            Address: "37-12 Main St, Flushing, NY 11354",
            Phone: "+1 (718) 555-0303",
            Email: "queens@classiccuts.app",
            TimeZone: "America/New_York",
            BufferTime: 10,
            GoogleReviewUrl: "https://g.page/r/classic-cuts-queens/review",
            Masters:
            [
                new("Miguel Santos", WorksSaturday: true),
                new("Chris Lee", WorksSaturday: true),
                new("Ryan O'Brien", WorksSaturday: false)
            ],
            Services: StandardServices())
    ];

    private static IReadOnlyList<ServiceSeedDefinition> StandardServices() =>
    [
        new("Classic Haircut", "Scissor or clipper cut with hot towel finish", 35m, 30),
        new("Skin Fade", "High/low fade with precise line work", 45m, 45),
        new("Beard Trim", "Shape, trim, and oil treatment", 20m, 20),
        new("Haircut + Beard", "Full service combo package", 50m, 50),
        new("Hot Towel Shave", "Traditional straight-razor shave", 40m, 35),
        new("Kids Haircut (under 12)", "Gentle cut for children", 25m, 25),
        new("Line Up & Design", "Edge up and custom hair design", 15m, 15),
        new("Scalp Treatment", "Exfoliating cleanse and massage", 30m, 30)
    ];

    private static IReadOnlyList<ClientSeedDefinition> GetClientDefinitions(int locationIndex) =>
    [
        new("Michael Torres", $"+1212555{locationIndex}001", $"m.torres{locationIndex}@email.com"),
        new("David Chen", $"+1212555{locationIndex}002", $"d.chen{locationIndex}@email.com"),
        new("Robert Williams", $"+1212555{locationIndex}003", $"r.williams{locationIndex}@email.com"),
        new("Jason Miller", $"+1212555{locationIndex}004", $"j.miller{locationIndex}@email.com"),
        new("Kevin Brown", $"+1212555{locationIndex}005", $"k.brown{locationIndex}@email.com"),
        new("Anthony Davis", $"+1212555{locationIndex}006", $"a.davis{locationIndex}@email.com")
    ];

    private sealed record LocationSeedDefinition(
        string Name,
        string Address,
        string Phone,
        string Email,
        string TimeZone,
        int BufferTime,
        string GoogleReviewUrl,
        IReadOnlyList<MasterSeedDefinition> Masters,
        IReadOnlyList<ServiceSeedDefinition> Services);

    private sealed record MasterSeedDefinition(string Name, bool WorksSaturday);

    private sealed record ServiceSeedDefinition(string Name, string Description, decimal Price, int DurationMinutes);

    private sealed record ClientSeedDefinition(string Name, string Phone, string Email);
}
