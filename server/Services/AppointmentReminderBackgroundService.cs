using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Services
{
    public class AppointmentReminderBackgroundService : BackgroundService
    {
        private static readonly TimeSpan PollInterval = TimeSpan.FromMinutes(2);
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<AppointmentReminderBackgroundService> _logger;

        public AppointmentReminderBackgroundService(
            IServiceScopeFactory scopeFactory,
            ILogger<AppointmentReminderBackgroundService> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("Appointment reminder background service started");

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await ProcessDueRemindersAsync(stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error processing appointment reminders");
                }

                await Task.Delay(PollInterval, stoppingToken);
            }
        }

        private async Task ProcessDueRemindersAsync(CancellationToken cancellationToken)
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var notificationService = scope.ServiceProvider.GetRequiredService<INotificationService>();

            var now = DateTime.UtcNow;

            var bookings = await db.Bookings
                .Include(b => b.Client)
                .Include(b => b.Master)
                .Include(b => b.Location)
                .Include(b => b.BookingServices)
                    .ThenInclude(bs => bs.Service)
                .Where(b =>
                    (b.Status == Booking.StatusType.Confirmed || b.Status == Booking.StatusType.Pending)
                    && b.ReminderEmailSentAt == null
                    && b.StartTime > now
                    && b.ClientId != null
                    && b.Client != null
                    && b.Client.Email != null
                    && b.Client.Email != "")
                .ToListAsync(cancellationToken);

            if (bookings.Count == 0)
                return;

            var locationIds = bookings.Select(b => b.LocationId).Distinct().ToList();
            var reminderSettings = await db.ReminderTimeSettings
                .Where(r => locationIds.Contains(r.LocationId))
                .ToListAsync(cancellationToken);
            var settingsByLocation = reminderSettings.ToDictionary(r => r.LocationId);

            foreach (var booking in bookings)
            {
                if (cancellationToken.IsCancellationRequested)
                    break;

                if (booking.Client == null || string.IsNullOrWhiteSpace(booking.Client.Email))
                    continue;

                var reminderSetting = settingsByLocation.GetValueOrDefault(booking.LocationId);
                if (reminderSetting == null)
                {
                    reminderSetting = await notificationService.GetReminderTimeSettingFromDbAsync(booking.LocationId);
                    settingsByLocation[booking.LocationId] = reminderSetting;
                }

                var offset = string.Equals(reminderSetting.Type, "Days", StringComparison.OrdinalIgnoreCase)
                    ? TimeSpan.FromDays(reminderSetting.Value)
                    : TimeSpan.FromHours(reminderSetting.Value);

                var reminderDueAt = booking.StartTime - offset;
                if (now < reminderDueAt)
                    continue;

                var canSend = await notificationService.CanSendNotificationAsync(
                    booking.Client.Id, booking.LocationId, "Reminder");

                if (!canSend)
                    continue;

                var sent = await notificationService.SendReminderNotification(booking, booking.Client);
                if (!sent)
                    continue;

                booking.ReminderEmailSentAt = now;
                await db.SaveChangesAsync(cancellationToken);

                _logger.LogInformation(
                    "Reminder email dispatched for booking {BookingId} (due at {ReminderDueAt})",
                    booking.Id, reminderDueAt);
            }
        }
    }
}
