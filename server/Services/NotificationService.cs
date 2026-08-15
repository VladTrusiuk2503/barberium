using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Services
{
    public interface INotificationService
    {
        Task<AllNotificationSettings> GetSettingsAsync(Guid locationId);
        Task<NotificationSetting> UpdateSettingAsync(string id, NotificationSetting setting, Guid locationId);
        Task<bool> SetClientEmailOptOutAsync(int clientId, Guid locationId, bool optOut);
        Task<bool> IsClientEmailOptedOutAsync(int clientId, Guid locationId);
        Task<EmailOptOutStatusResponse> GetClientEmailOptOutStatusAsync(int clientId, Guid locationId);
        Task<string> GetCreationEmailText(Booking booking, Client client);
        Task<string> GetCancellationEmailText(Booking booking, Client client);
        Task<string> GetReminderEmailText(Booking booking, Client client);
        Task SendCreationNotification(Booking booking, Client client);
        Task SendCancellationNotification(Booking booking, Client client);
        Task SendCompletionNotification(Booking booking, Client client);
        Task<bool> SendReminderNotification(Booking booking, Client client);
        Task<string?> GetGoogleReviewUrlAsync(Guid locationId);
        Task SetGoogleReviewUrlAsync(Guid locationId, string? googleReviewUrl);
        Task<bool> CanSendNotificationAsync(int clientId, Guid locationId, string notificationType);
        Task<NotificationTimeSetting> GetReminderSendTimeAsync(Guid locationId);
        Task SetReminderSendTimeAsync(Guid locationId, NotificationTimeSetting sendTime);
         Task<ReminderTimeSetting> GetReminderTimeSettingFromDbAsync(Guid locationId);
        Task<EmailTemplateDefaultsResponse> GetEmailTemplateDefaultsAsync();
        Task<NotificationSetting> UpdateEmailTemplateAsync(string id, Guid locationId, EmailTemplateUpdateRequest request);
    }

    public class NotificationService : INotificationService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<NotificationService> _logger;
        private readonly IResendService _resendService;
        private readonly string _frontendBaseUrl;
        private readonly Dictionary<int, NotificationTimeSetting> _reminderSendTimes = new();

        public NotificationService(
            ApplicationDbContext context,
            ILogger<NotificationService> logger,
            IResendService resendService,
            IConfiguration configuration)
        {
            _context = context;
            _logger = logger;
            _resendService = resendService;
            _frontendBaseUrl = (configuration["FrontendUrl"] ?? "https://barberium.app").TrimEnd('/');
        }

        private string BuildEmailPreferencesUrl(int clientId, Guid locationId) =>
            $"{_frontendBaseUrl}/email-preferences?client={clientId}&location={locationId}";

        private static string FormatAppointmentWhen(Booking booking) =>
            $"{booking.StartTime:ddd, MMM d} · {booking.StartTime:h:mm tt}";

        private static string FormatEmailSubject(string shopName, string label, Booking booking) =>
            $"{shopName} — {label} · {FormatAppointmentWhen(booking)}";

        private async Task<(string? SubjectTemplate, string? BodyTemplate)> GetEmailTemplatesAsync(
            Guid locationId, string notificationType)
        {
            var setting = await _context.NotificationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(ns => ns.Id == notificationType && ns.LocationId == locationId);

            return (setting?.EmailSubjectTemplate, setting?.EmailBodyTemplate);
        }

        private async Task<string> BuildEmailSubjectAsync(
            Booking booking,
            Client client,
            string notificationType,
            string shopName)
        {
            var (subjectTemplate, _) = await GetEmailTemplatesAsync(booking.LocationId, notificationType);
            var context = await BuildEmailContextAsync(booking, client, shopName);
            return EmailTemplateRenderer.RenderSubject(subjectTemplate, notificationType, context);
        }

        private async Task<EmailTemplateContext> BuildEmailContextAsync(
            Booking booking,
            Client client,
            string shopName)
        {
            var bookingServices = await _context.BookingServices
                .Include(bs => bs.Service)
                .Where(bs => bs.BookingId == booking.Id)
                .ToListAsync();

            var serviceNames = bookingServices
                .Select(bs => bs.Service?.Name)
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .Take(3)
                .ToList();
            var servicesLine = serviceNames.Count > 0
                ? string.Join(", ", serviceNames!)
                : "Services TBD";

            var reviewUrl = await GetGoogleReviewUrlAsync(booking.LocationId);
            var reviewLine = !string.IsNullOrWhiteSpace(reviewUrl)
                ? $"\nLeave a review: {reviewUrl.Trim()}"
                : string.Empty;

            return new EmailTemplateContext
            {
                ClientName = client.FullName,
                When = FormatAppointmentWhen(booking),
                ShopName = shopName,
                Barber = booking.Master?.Name ?? "TBD",
                Services = servicesLine,
                Total = $"${booking.TotalPrice:F2}",
                BookingId = booking.Id.ToString(),
                RebookUrl = $"{_frontendBaseUrl}/online-booking",
                ManageUrl = $"{_frontendBaseUrl}/online-booking",
                ReviewUrl = reviewUrl?.Trim() ?? string.Empty,
                ReviewLine = reviewLine,
                UnsubscribeUrl = BuildEmailPreferencesUrl(client.Id, booking.LocationId),
            };
        }


public async Task<ReminderTimeSetting> GetReminderTimeSettingFromDbAsync(Guid locationId)
    {
        var setting = await _context.ReminderTimeSettings
            .FirstOrDefaultAsync(r => r.LocationId == locationId);
        
        if (setting == null)
        {
            // Створюємо налаштування за замовчуванням
            setting = new ReminderTimeSetting
            {
                LocationId = locationId,
                Value = 1,
                Type = "Hours",
                DisplayText = "1 hour before",
                UpdatedAt = DateTime.UtcNow
            };
            _context.ReminderTimeSettings.Add(setting);
            await _context.SaveChangesAsync();
        }
        
        return setting;
    }

    public async Task<NotificationTimeSetting> GetReminderSendTimeAsync(Guid locationId)
    {
        var setting = await GetReminderTimeSettingFromDbAsync(locationId);
        
        return new NotificationTimeSetting 
        { 
            Value = setting.Value, 
            Type = setting.Type == "Hours" ? TimeType.Hours : TimeType.Days,
            DisplayText = setting.DisplayText 
        };
    }

    public async Task SetReminderSendTimeAsync(Guid locationId, NotificationTimeSetting sendTime)
    {
        var setting = await _context.ReminderTimeSettings
            .FirstOrDefaultAsync(r => r.LocationId == locationId);
        
        if (setting == null)
        {
            setting = new ReminderTimeSetting
            {
                LocationId = locationId,
                Value = sendTime.Value,
                Type = sendTime.Type.ToString(),
                DisplayText = sendTime.DisplayText,
                UpdatedAt = DateTime.UtcNow
            };
            _context.ReminderTimeSettings.Add(setting);
        }
        else
        {
            setting.Value = sendTime.Value;
            setting.Type = sendTime.Type.ToString();
            setting.DisplayText = sendTime.DisplayText;
            setting.UpdatedAt = DateTime.UtcNow;
        }
        
        await _context.SaveChangesAsync();
        _logger.LogInformation("Reminder time updated for location {LocationId}: {Value} {Type} ({DisplayText})", 
            locationId, sendTime.Value, sendTime.Type, sendTime.DisplayText);
    }























        public async Task SendCreationNotification(Booking booking, Client client)
        {
            if (client == null || string.IsNullOrEmpty(client.Email))
            {
                _logger.LogDebug("Creation notification skipped: No client or email");
                return;
            }

            try
            {
                var canSend = await CanSendNotificationAsync(client.Id, booking.LocationId, "Creation");
                if (!canSend)
                {
                    _logger.LogDebug("Creation notification not sent for booking {BookingId} - disabled or opted out", booking.Id);
                    return;
                }

                var shopName = await GetShopNameForLocation(booking.LocationId);
                var textBody = await GetCreationEmailText(booking, client);
                var subject = await BuildEmailSubjectAsync(booking, client, "Creation", shopName);

                var result = await _resendService.SendEmailWithTrackingAsync(
                    client.Email,
                    subject,
                    textBody,
                    "creation",
                    client.Id,
                    booking.LocationId,
                    shopName
                );

                if (result.IsSuccess)
                {
                    _logger.LogInformation("Creation email sent for booking {BookingId}, MessageId: {MessageId}",
                        booking.Id, result.MessageId);
                }
                else
                {
                    _logger.LogWarning("Creation email failed for booking {BookingId}: {Error}",
                        booking.Id, result.ErrorMessage);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending creation email for booking {BookingId}", booking.Id);
            }
        }

        public async Task SendCancellationNotification(Booking booking, Client client)
        {
            if (client == null || string.IsNullOrEmpty(client.Email))
            {
                _logger.LogDebug("Cancellation notification skipped: No client or email");
                return;
            }

            try
            {
                var canSend = await CanSendNotificationAsync(client.Id, booking.LocationId, "Cancellation");
                if (!canSend)
                {
                    _logger.LogDebug("Cancellation notification not sent for booking {BookingId} - disabled or opted out", booking.Id);
                    return;
                }

                var shopName = await GetShopNameForLocation(booking.LocationId);
                var textBody = await GetCancellationEmailText(booking, client);
                var subject = await BuildEmailSubjectAsync(booking, client, "Cancellation", shopName);

                var result = await _resendService.SendEmailWithTrackingAsync(
                    client.Email,
                    subject,
                    textBody,
                    "cancellation",
                    client.Id,
                    booking.LocationId,
                    shopName
                );

                if (result.IsSuccess)
                {
                    _logger.LogInformation("Cancellation email sent for booking {BookingId}, MessageId: {MessageId}",
                        booking.Id, result.MessageId);
                }
                else
                {
                    _logger.LogWarning("Cancellation email failed for booking {BookingId}: {Error}",
                        booking.Id, result.ErrorMessage);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending cancellation email for booking {BookingId}", booking.Id);
            }
        }

        public async Task SendCompletionNotification(Booking booking, Client client)
        {
            if (client == null || string.IsNullOrEmpty(client.Email))
            {
                _logger.LogDebug("Completion notification skipped: No client or email");
                return;
            }

            try
            {
                var canSend = await CanSendNotificationAsync(client.Id, booking.LocationId, "Completion");
                if (!canSend)
                {
                    _logger.LogDebug("Completion notification not sent for booking {BookingId} - disabled or opted out", booking.Id);
                    return;
                }

                var shopName = await GetShopNameForLocation(booking.LocationId);
                var textBody = await GetCompletionEmailText(booking, client);
                var subject = await BuildEmailSubjectAsync(booking, client, "Completion", shopName);

                var result = await _resendService.SendEmailWithTrackingAsync(
                    client.Email,
                    subject,
                    textBody,
                    "completion",
                    client.Id,
                    booking.LocationId,
                    shopName
                );

                if (result.IsSuccess)
                {
                    _logger.LogInformation("Completion email sent for booking {BookingId}, MessageId: {MessageId}",
                        booking.Id, result.MessageId);
                }
                else
                {
                    _logger.LogWarning("Completion email failed for booking {BookingId}: {Error}",
                        booking.Id, result.ErrorMessage);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending completion email for booking {BookingId}", booking.Id);
            }
        }

        public async Task<bool> SendReminderNotification(Booking booking, Client client)
        {
            if (client == null || string.IsNullOrEmpty(client.Email))
            {
                _logger.LogDebug("Reminder notification skipped: No client or email");
                return false;
            }

            try
            {
                var canSend = await CanSendNotificationAsync(client.Id, booking.LocationId, "Reminder");
                if (!canSend)
                {
                    _logger.LogDebug("Reminder not sent for booking {BookingId} - disabled or opted out", booking.Id);
                    return false;
                }

                var shopName = await GetShopNameForLocation(booking.LocationId);
                var textBody = await GetReminderEmailText(booking, client);
                if (string.IsNullOrWhiteSpace(textBody))
                    return false;

                var subject = await BuildEmailSubjectAsync(booking, client, "Reminder", shopName);

                var result = await _resendService.SendEmailWithTrackingAsync(
                    client.Email,
                    subject,
                    textBody,
                    "reminder",
                    client.Id,
                    booking.LocationId,
                    shopName
                );

                if (result.IsSuccess)
                {
                    _logger.LogInformation("Reminder email sent for booking {BookingId}, MessageId: {MessageId}",
                        booking.Id, result.MessageId);
                    return true;
                }

                _logger.LogWarning("Reminder email failed for booking {BookingId}: {Error}",
                    booking.Id, result.ErrorMessage);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending reminder email for booking {BookingId}", booking.Id);
                return false;
            }
        }

       public async Task<string> GetCreationEmailText(Booking booking, Client client)
{
    if (await IsClientEmailOptedOutAsync(client.Id, booking.LocationId))
        return string.Empty;

    var shopName = await GetShopNameForLocation(booking.LocationId);
    var (_, bodyTemplate) = await GetEmailTemplatesAsync(booking.LocationId, "Creation");
    var context = await BuildEmailContextAsync(booking, client, shopName);
    return EmailTemplateRenderer.Render(bodyTemplate, "Creation", context);
}

        public async Task<string> GetCancellationEmailText(Booking booking, Client client)
        {
            if (await IsClientEmailOptedOutAsync(client.Id, booking.LocationId))
                return string.Empty;

            var shopName = await GetShopNameForLocation(booking.LocationId);
            var (_, bodyTemplate) = await GetEmailTemplatesAsync(booking.LocationId, "Cancellation");
            var context = await BuildEmailContextAsync(booking, client, shopName);
            return EmailTemplateRenderer.Render(bodyTemplate, "Cancellation", context);
        }

        public async Task<string> GetReminderEmailText(Booking booking, Client client)
        {
            if (await IsClientEmailOptedOutAsync(client.Id, booking.LocationId))
                return string.Empty;

            var shopName = await GetShopNameForLocation(booking.LocationId);
            var (_, bodyTemplate) = await GetEmailTemplatesAsync(booking.LocationId, "Reminder");
            var context = await BuildEmailContextAsync(booking, client, shopName);
            return EmailTemplateRenderer.Render(bodyTemplate, "Reminder", context);
        }

        public async Task<string> GetCompletionEmailText(Booking booking, Client client)
        {
            if (await IsClientEmailOptedOutAsync(client.Id, booking.LocationId))
                return string.Empty;

            var shopName = await GetShopNameForLocation(booking.LocationId);
            var (_, bodyTemplate) = await GetEmailTemplatesAsync(booking.LocationId, "Completion");
            var context = await BuildEmailContextAsync(booking, client, shopName);
            return EmailTemplateRenderer.Render(bodyTemplate, "Completion", context);
        }

        public async Task<string?> GetGoogleReviewUrlAsync(Guid locationId)
        {
            var location = await _context.LocationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == locationId);

            return string.IsNullOrWhiteSpace(location?.GoogleReviewUrl)
                ? null
                : location.GoogleReviewUrl.Trim();
        }

        public async Task SetGoogleReviewUrlAsync(Guid locationId, string? googleReviewUrl)
        {
            var location = await _context.LocationSettings.FindAsync(locationId)
                ?? throw new KeyNotFoundException("Location not found");

            location.GoogleReviewUrl = string.IsNullOrWhiteSpace(googleReviewUrl)
                ? null
                : googleReviewUrl.Trim();

            await _context.SaveChangesAsync();
        }

        private async Task<string> GetShopNameForLocation(Guid locationId)
        {
            var location = await _context.LocationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == locationId);

            return location?.Name ?? "Our Shop";
        }

        public async Task<bool> CanSendNotificationAsync(int clientId, Guid locationId, string notificationType)
        {
            var isOptedOut = await IsClientEmailOptedOutAsync(clientId, locationId);
            if (isOptedOut) return false;

            await EnsureNotificationSettingsForLocationAsync(locationId);

            var setting = await _context.NotificationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(ns => ns.Id == notificationType && ns.LocationId == locationId);

            return setting?.IsActive == true && setting.IsEmailEnabled == true;
        }

        private static readonly string[] NotificationTypeIds =
            { "Creation", "Cancellation", "Reminder", "Completion" };

        private async Task EnsureNotificationSettingsForLocationAsync(Guid locationId)
        {
            var validIds = NotificationTypeIds;
            foreach (var id in validIds)
            {
                var exists = await _context.NotificationSettings
                    .AnyAsync(ns => ns.Id == id && ns.LocationId == locationId);
                if (!exists)
                    await CreateDefaultSettingAsync(id, locationId);
            }
        }

        public async Task<bool> IsClientEmailOptedOutAsync(int clientId, Guid locationId)
        {
            var optOutRecord = await _context.Set<ClientEmailOptOut>()
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.ClientId == clientId && o.LocationId == locationId);

            return optOutRecord?.IsOptedOut ?? false;
        }
        public async Task<AllNotificationSettings> GetSettingsAsync(Guid locationId)
        {
            var allSettings = new AllNotificationSettings { LocationId = locationId };

            var settingsFromDb = await _context.NotificationSettings
                .Where(ns => NotificationTypeIds.Contains(ns.Id) && ns.LocationId == locationId)
                .ToListAsync();

            var settingsDict = settingsFromDb.ToDictionary(s => s.Id);

            allSettings.Creation = await GetOrCreateSettingAsync(settingsDict, "Creation", locationId);
            allSettings.Cancellation = await GetOrCreateSettingAsync(settingsDict, "Cancellation", locationId);
            allSettings.Reminder = await GetOrCreateSettingAsync(settingsDict, "Reminder", locationId);
            allSettings.Completion = await GetOrCreateSettingAsync(settingsDict, "Completion", locationId);
            allSettings.GoogleReviewUrl = await GetGoogleReviewUrlAsync(locationId);
            allSettings.LocationName = await GetShopNameForLocation(locationId);

            return allSettings;
        }

        private async Task<NotificationSetting> GetOrCreateSettingAsync(
            Dictionary<string, NotificationSetting> settingsDict,
            string id,
            Guid locationId)
        {
            if (settingsDict.TryGetValue(id, out var setting))
                return setting;

            var existingSetting = await _context.NotificationSettings
                .FirstOrDefaultAsync(ns => ns.Id == id && ns.LocationId == locationId);

            if (existingSetting != null)
                return existingSetting;

            return await CreateDefaultSettingAsync(id, locationId);
        }

        private async Task<NotificationSetting> CreateDefaultSettingAsync(string id, Guid locationId)
        {
            var defaultTitles = new Dictionary<string, (string Title, string Description)>
            {
                ["Creation"] = ("Appointment created", "Settings for email notifications about new appointment creation"),
                ["Cancellation"] = ("Appointment cancelled", "Settings for email notifications about appointment cancellation"),
                ["Reminder"] = ("Appointment reminder", "Settings for email reminders to clients about upcoming appointment"),
                ["Completion"] = ("Appointment completed", "Thank-you email after visit with optional Google review link")
            };

            var (title, description) = defaultTitles[id];
            var isActiveByDefault = id == "Reminder";
            var setting = new NotificationSetting
            {
                Id = id,
                Title = title,
                Description = description,
                IsActive = isActiveByDefault,
                IsEmailEnabled = true,
                LocationId = locationId
            };

            _context.NotificationSettings.Add(setting);
            await _context.SaveChangesAsync();

            return setting;
        }

        public async Task<NotificationSetting> UpdateSettingAsync(string id, NotificationSetting setting, Guid locationId)
        {
            if (setting == null)
                throw new ArgumentException("Setting cannot be null");

            var existingSetting = await _context.NotificationSettings
                .FirstOrDefaultAsync(ns => ns.Id == id && ns.LocationId == locationId);

            if (existingSetting == null)
            {
                setting.LocationId = locationId;
                _context.NotificationSettings.Add(setting);
            }
            else
            {
                existingSetting.Title = setting.Title;
                existingSetting.Description = setting.Description;
                existingSetting.IsActive = setting.IsActive;
                existingSetting.IsEmailEnabled = setting.IsEmailEnabled;
                setting.EmailSubjectTemplate = existingSetting.EmailSubjectTemplate;
                setting.EmailBodyTemplate = existingSetting.EmailBodyTemplate;
            }

            await _context.SaveChangesAsync();
            return setting;
        }

        public async Task<bool> SetClientEmailOptOutAsync(int clientId, Guid locationId, bool optOut)
        {
            try
            {
                var client = await _context.Clients
                    .FirstOrDefaultAsync(c => c.Id == clientId && c.LocationId == locationId);

                if (client == null)
                {
                    _logger.LogWarning("Opt-out rejected: client {ClientId} not found for location {LocationId}", clientId, locationId);
                    return false;
                }

                var optOutRecord = await _context.Set<ClientEmailOptOut>()
                    .FirstOrDefaultAsync(o => o.ClientId == clientId && o.LocationId == locationId);

                if (optOut)
                {
                    if (optOutRecord == null)
                    {
                        optOutRecord = new ClientEmailOptOut
                        {
                            ClientId = clientId,
                            LocationId = locationId,
                            Email = client?.Email ?? string.Empty,
                            OptOutDate = DateTime.UtcNow,
                            IsOptedOut = true
                        };
                        _context.Set<ClientEmailOptOut>().Add(optOutRecord);
                    }
                    else
                    {
                        optOutRecord.OptOutDate = DateTime.UtcNow;
                        optOutRecord.OptInDate = null;
                        optOutRecord.IsOptedOut = true;
                        optOutRecord.LastUpdated = DateTime.UtcNow;
                    }
                }
                else
                {
                    if (optOutRecord != null)
                    {
                        optOutRecord.OptInDate = DateTime.UtcNow;
                        optOutRecord.IsOptedOut = false;
                        optOutRecord.LastUpdated = DateTime.UtcNow;
                    }
                }

                await _context.SaveChangesAsync();
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error setting email opt-out for client {ClientId}", clientId);
                return false;
            }
        }

        public async Task<EmailOptOutStatusResponse> GetClientEmailOptOutStatusAsync(int clientId, Guid locationId)
        {
            var optOutRecord = await _context.Set<ClientEmailOptOut>()
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.ClientId == clientId && o.LocationId == locationId);

            return new EmailOptOutStatusResponse
            {
                ClientId = clientId,
                IsOptedOut = optOutRecord?.IsOptedOut ?? false,
                OptOutDate = optOutRecord?.OptOutDate,
                OptInDate = optOutRecord?.OptInDate
            };
        }

        public Task<EmailTemplateDefaultsResponse> GetEmailTemplateDefaultsAsync()
        {
            var response = new EmailTemplateDefaultsResponse();

            foreach (var type in EmailTemplateDefaults.ValidNotificationTypes)
            {
                response.Templates[type] = new EmailTemplateDefaultItem
                {
                    Subject = EmailTemplateDefaults.GetDefaultSubject(type),
                    Body = EmailTemplateDefaults.GetDefaultBody(type),
                    Placeholders = EmailTemplateDefaults.GetPlaceholders(type)
                        .Select(p => new EmailTemplatePlaceholderDto { Key = p.Key, Label = p.Label })
                        .ToList()
                };
            }

            return Task.FromResult(response);
        }

        public async Task<NotificationSetting> UpdateEmailTemplateAsync(
            string id,
            Guid locationId,
            EmailTemplateUpdateRequest request)
        {
            if (!EmailTemplateDefaults.ValidNotificationTypes.Contains(id))
                throw new ArgumentException("Invalid notification type.");

            await EnsureNotificationSettingsForLocationAsync(locationId);

            var existingSetting = await _context.NotificationSettings
                .FirstOrDefaultAsync(ns => ns.Id == id && ns.LocationId == locationId)
                ?? throw new KeyNotFoundException("Notification setting not found.");

            existingSetting.EmailSubjectTemplate = NormalizeTemplate(request.EmailSubjectTemplate);
            existingSetting.EmailBodyTemplate = NormalizeTemplate(request.EmailBodyTemplate);

            await _context.SaveChangesAsync();
            return existingSetting;
        }

        private static string? NormalizeTemplate(string? template)
        {
            if (template == null)
                return null;

            var trimmed = template.Trim();
            return string.IsNullOrEmpty(trimmed) ? null : trimmed;
        }
    }
}