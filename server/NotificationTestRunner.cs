using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;

namespace server;

public static class NotificationTestRunner
{
    public const string DefaultRecipientEmail = "support@barberium.app";

    private static readonly string[] NotificationTypeIds =
        { "Creation", "Cancellation", "Reminder", "Completion" };

    public static async Task<int> RunAsync(IServiceProvider services, string[] args)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var notifications = scope.ServiceProvider.GetRequiredService<INotificationService>();
        var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();

        var recipientEmail = Environment.GetEnvironmentVariable("NOTIFICATION_TEST_RECIPIENT_EMAIL")
            ?? DefaultRecipientEmail;
        var ownerEmail = Environment.GetEnvironmentVariable("NOTIFICATION_TEST_OWNER_EMAIL");
        var locationIdEnv = Environment.GetEnvironmentVariable("NOTIFICATION_TEST_LOCATION_ID");
        var testPasswordReset = args.Contains("--test-password-reset");

        var location = await ResolveLocationAsync(db, ownerEmail, locationIdEnv);
        if (location == null)
        {
            Console.WriteLine("FAIL: No location found for notification test.");
            return 1;
        }

        var master = await db.Masters.FirstOrDefaultAsync(m => m.LocationId == location.Id);
        if (master == null)
        {
            master = new Master
            {
                Name = "Test Barber",
                LocationId = location.Id,
                IsActive = true
            };
            db.Masters.Add(master);
            await db.SaveChangesAsync();
        }

        var service = await db.Services.FirstOrDefaultAsync(s => s.LocationId == location.Id);
        if (service == null)
        {
            service = new Service
            {
                Name = "Test Haircut",
                Description = "Test",
                Price = 50m,
                DurationMinutes = 30,
                LocationId = location.Id,
                IsActive = true
            };
            db.Services.Add(service);
            await db.SaveChangesAsync();
        }

        var client = await db.Clients
            .FirstOrDefaultAsync(c => c.LocationId == location.Id && c.Email == recipientEmail);

        if (client == null)
        {
            client = new Client
            {
                FullName = "Notification Test Client",
                PhoneNumber = "+19999999999",
                Email = recipientEmail,
                LocationId = location.Id
            };
            db.Clients.Add(client);
            await db.SaveChangesAsync();
        }
        else
        {
            client.Email = recipientEmail;
            db.Clients.Update(client);
            await db.SaveChangesAsync();
        }

        await notifications.GetSettingsAsync(location.Id);

        Console.WriteLine($"Client id={client.Id}, location id={location.Id}");
        if (!string.IsNullOrWhiteSpace(ownerEmail))
            Console.WriteLine($"Owner email filter: {ownerEmail}");
        Console.WriteLine("--- Opt-out / opt-in chain test ---");

        await notifications.SetClientEmailOptOutAsync(client.Id, location.Id, optOut: true);
        var optedOutStatus = await notifications.GetClientEmailOptOutStatusAsync(client.Id, location.Id);
        var blockedWhenOptedOut = !await notifications.CanSendNotificationAsync(client.Id, location.Id, "Creation");
        Console.WriteLine($"  After opt-out: isOptedOut={optedOutStatus.IsOptedOut}, canSendCreation={!blockedWhenOptedOut}");

        await notifications.SetClientEmailOptOutAsync(client.Id, location.Id, optOut: false);
        var optedInStatus = await notifications.GetClientEmailOptOutStatusAsync(client.Id, location.Id);
        var allowedWhenOptedIn = await notifications.CanSendNotificationAsync(client.Id, location.Id, "Creation");
        Console.WriteLine($"  After opt-in:  isOptedOut={optedInStatus.IsOptedOut}, canSendCreation={allowedWhenOptedIn}");

        if (!blockedWhenOptedOut || optedOutStatus.IsOptedOut != true || optedInStatus.IsOptedOut != false || !allowedWhenOptedIn)
        {
            Console.WriteLine("FAIL: Opt-out/opt-in logic incorrect in NotificationService.");
            return 3;
        }
        Console.WriteLine("  Opt-out/opt-in: OK");
        Console.WriteLine("--- Email send test ---");

        var previousSettings = await SnapshotNotificationSettingsAsync(db, location.Id);
        await EnableAllNotificationTypesAsync(db, location.Id);

        var startTime = DateTime.UtcNow.AddDays(2);
        var booking = new Booking
        {
            StartTime = startTime,
            EndTime = startTime.AddHours(1),
            MasterId = master.Id,
            ClientId = client.Id,
            LocationId = location.Id,
            TotalPrice = 50m,
            Status = Booking.StatusType.Confirmed,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
            BookingServices = new List<Models.BookingService>
            {
                new() { ServiceId = service.Id, CreatedAt = DateTime.UtcNow }
            }
        };

        db.Bookings.Add(booking);
        await db.SaveChangesAsync();

        booking = await db.Bookings
            .Include(b => b.Client)
            .Include(b => b.Master)
            .Include(b => b.Location)
            .Include(b => b.BookingServices).ThenInclude(bs => bs.Service)
            .FirstAsync(b => b.Id == booking.Id);

        var results = new List<(string Type, bool Sent, string? Detail)>();

        try
        {
            await notifications.SendCreationNotification(booking, booking.Client!);
            results.Add(await BuildResultAsync(db, client.Id, location.Id, "Creation", "creation"));

            await notifications.SendCancellationNotification(booking, booking.Client!);
            results.Add(await BuildResultAsync(db, client.Id, location.Id, "Cancellation", "cancellation"));

            booking.ReminderEmailSentAt = null;
            await db.SaveChangesAsync();

            var reminderSent = await notifications.SendReminderNotification(booking, booking.Client!);
            if (reminderSent)
            {
                results.Add(("Reminder", true, null));
            }
            else
            {
                results.Add(await BuildResultAsync(db, client.Id, location.Id, "Reminder", "reminder"));
            }

            await notifications.SendCompletionNotification(booking, booking.Client!);
            results.Add(await BuildResultAsync(db, client.Id, location.Id, "Completion", "completion"));

            if (testPasswordReset)
            {
                var resetSent = await emailService.SendPasswordResetEmailAsync(
                    recipientEmail,
                    "test-reset-token-notification-runner",
                    client.FullName);
                results.Add(("PasswordReset", resetSent, resetSent ? null : "EmailService returned false"));
            }
        }
        finally
        {
            db.Bookings.Remove(booking);
            await db.SaveChangesAsync();
            await RestoreNotificationSettingsAsync(db, location.Id, previousSettings);
        }

        Console.WriteLine();
        Console.WriteLine("=== Notification test results ===");
        Console.WriteLine($"To: {recipientEmail}");
        Console.WriteLine($"Location: {location.Name} (id={location.Id})");
        Console.WriteLine($"From display name: {location.Name} <appointments@reminder.barberium.app>");
        var previewSubject = $"{location.Name} — Confirmed · {booking.StartTime:ddd, MMM d} · {booking.StartTime:h:mm tt}";
        Console.WriteLine($"Sample subject: {previewSubject}");
        foreach (var (type, sent, detail) in results)
        {
            var status = sent ? "SENT (check inbox)" : "NOT SENT";
            var extra = string.IsNullOrWhiteSpace(detail) ? "" : $" — {detail}";
            Console.WriteLine($"  {type}: {status}{extra}");
        }

        var allOk = results.All(r => r.Sent);
        var expectedCount = testPasswordReset ? 5 : 4;
        Console.WriteLine(allOk
            ? $"\nAll {expectedCount} notification type(s) succeeded."
            : "\nSome notifications failed.");
        return allOk ? 0 : 2;
    }

    private static async Task<LocationSettings?> ResolveLocationAsync(
        ApplicationDbContext db,
        string? ownerEmail,
        string? locationIdEnv)
    {
        if (!string.IsNullOrWhiteSpace(locationIdEnv) && Guid.TryParse(locationIdEnv.Trim(), out var locationId))
        {
            var byId = await db.LocationSettings.FirstOrDefaultAsync(l => l.Id == locationId);
            if (byId != null)
            {
                Console.WriteLine($"Found location '{byId.Name}' by NOTIFICATION_TEST_LOCATION_ID");
                return byId;
            }

            Console.WriteLine($"WARN: NOTIFICATION_TEST_LOCATION_ID={locationId} not found; trying owner email.");
        }

        if (!string.IsNullOrWhiteSpace(ownerEmail))
        {
            var normalizedOwner = ownerEmail.Trim().ToLowerInvariant();
            var userLocation = await (
                from ul in db.UserLocations.Include(ul => ul.Location)
                join u in db.Users on ul.UserId equals u.Id
                where u.Email.ToLower() == normalizedOwner || u.Username.ToLower() == normalizedOwner
                orderby ul.IsDefault descending
                select ul).FirstOrDefaultAsync();

            if (userLocation?.Location != null)
            {
                Console.WriteLine($"Found location '{userLocation.Location.Name}' for owner {ownerEmail.Trim()}");
                return userLocation.Location;
            }

            Console.WriteLine($"WARN: No location for owner {ownerEmail.Trim()}; falling back to first location.");
        }

        var location = await db.LocationSettings.FirstOrDefaultAsync();
        if (location != null)
            return location;

        location = new LocationSettings
        {
            Name = "Notification Test Shop",
            Address = "Test Address",
            Status = LocationStatus.Active,
            Slug = "notification-test",
            TimeZone = "UTC",
            BufferTime = 10
        };
        db.LocationSettings.Add(location);
        await db.SaveChangesAsync();
        Console.WriteLine($"Created test location id={location.Id}");
        return location;
    }

    private sealed record NotificationSettingSnapshot(
        string Id,
        bool IsActive,
        bool IsEmailEnabled);

    private static async Task<Dictionary<string, NotificationSettingSnapshot>> SnapshotNotificationSettingsAsync(
        ApplicationDbContext db,
        Guid locationId)
    {
        var settings = await db.NotificationSettings
            .Where(ns => ns.LocationId == locationId && NotificationTypeIds.Contains(ns.Id))
            .ToListAsync();

        return settings.ToDictionary(
            s => s.Id,
            s => new NotificationSettingSnapshot(s.Id, s.IsActive, s.IsEmailEnabled));
    }

    private static async Task EnableAllNotificationTypesAsync(ApplicationDbContext db, Guid locationId)
    {
        foreach (var typeId in NotificationTypeIds)
        {
            var setting = await db.NotificationSettings
                .FirstOrDefaultAsync(ns => ns.Id == typeId && ns.LocationId == locationId);

            if (setting == null)
                continue;

            setting.IsActive = true;
            setting.IsEmailEnabled = true;
        }

        await db.SaveChangesAsync();
    }

    private static async Task RestoreNotificationSettingsAsync(
        ApplicationDbContext db,
        Guid locationId,
        Dictionary<string, NotificationSettingSnapshot> snapshot)
    {
        foreach (var typeId in NotificationTypeIds)
        {
            var setting = await db.NotificationSettings
                .FirstOrDefaultAsync(ns => ns.Id == typeId && ns.LocationId == locationId);

            if (setting == null)
                continue;

            if (snapshot.TryGetValue(typeId, out var previous))
            {
                setting.IsActive = previous.IsActive;
                setting.IsEmailEnabled = previous.IsEmailEnabled;
            }
        }

        await db.SaveChangesAsync();
    }

    private static async Task<(string Type, bool Sent, string? Detail)> BuildResultAsync(
        ApplicationDbContext db,
        int clientId,
        Guid locationId,
        string displayType,
        string notificationType)
    {
        var log = await db.EmailLogs
            .Where(e =>
                e.ClientId == clientId
                && e.LocationId == locationId
                && e.NotificationType == notificationType
                && e.SentAt > DateTime.UtcNow.AddMinutes(-5))
            .OrderByDescending(e => e.SentAt)
            .FirstOrDefaultAsync();

        if (log == null)
            return (displayType, false, "no EmailLog entry in last 5 minutes");

        if (log.Status == "sent")
            return (displayType, true, null);

        return (displayType, false, $"EmailLog status={log.Status}, error={log.ErrorMessage ?? "n/a"}");
    }
}
