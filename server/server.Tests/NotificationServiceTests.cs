using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using server.Data;
using server.Models;
using server.Services;
using Xunit;

namespace server.Tests;

public class NotificationServiceTests : IDisposable
{
    private readonly ApplicationDbContext _db;
    private readonly FakeResendService _resend;
    private readonly NotificationService _service;
    private readonly Guid _locationId = Guid.NewGuid();

    public NotificationServiceTests()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        _db = new NotificationTestDbContext(options);
        _resend = new FakeResendService();
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["FrontendUrl"] = "https://test.barberium.app"
            })
            .Build();

        _service = new NotificationService(
            _db,
            NullLogger<NotificationService>.Instance,
            _resend,
            config);

        SeedLocationAndClient();
    }

    public void Dispose()
    {
        _db.Dispose();
    }

    [Fact]
    public async Task GetSettingsAsync_CreatesDefaults_ReminderActiveOthersInactive()
    {
        var settings = await _service.GetSettingsAsync(_locationId);

        Assert.True(settings.Reminder.IsActive);
        Assert.False(settings.Creation.IsActive);
        Assert.False(settings.Cancellation.IsActive);
        Assert.False(settings.Completion.IsActive);
        Assert.True(settings.Creation.IsEmailEnabled);
    }

    [Fact]
    public async Task CanSendNotificationAsync_WhenOptedOut_ReturnsFalse()
    {
        await _service.SetClientEmailOptOutAsync(1, _locationId, optOut: true);

        var canSend = await _service.CanSendNotificationAsync(1, _locationId, "Reminder");

        Assert.False(canSend);
    }

    [Fact]
    public async Task CanSendNotificationAsync_WhenTypeInactive_ReturnsFalse()
    {
        var canSend = await _service.CanSendNotificationAsync(1, _locationId, "Creation");

        Assert.False(canSend);
    }

    [Fact]
    public async Task CanSendNotificationAsync_WhenActiveAndEnabled_ReturnsTrue()
    {
        await EnableNotificationTypeAsync("Creation");

        var canSend = await _service.CanSendNotificationAsync(1, _locationId, "Creation");

        Assert.True(canSend);
    }

    [Fact]
    public async Task SetClientEmailOptOutAsync_TogglesOptOutState()
    {
        await _service.SetClientEmailOptOutAsync(1, _locationId, optOut: true);
        var optedOut = await _service.GetClientEmailOptOutStatusAsync(1, _locationId);
        Assert.True(optedOut.IsOptedOut);

        await _service.SetClientEmailOptOutAsync(1, _locationId, optOut: false);
        var optedIn = await _service.GetClientEmailOptOutStatusAsync(1, _locationId);
        Assert.False(optedIn.IsOptedOut);
    }

    [Fact]
    public async Task SendCreationNotification_WhenDisabled_DoesNotCallResend()
    {
        var booking = await CreateBookingAsync();

        await _service.SendCreationNotification(booking, booking.Client!);

        Assert.Empty(_resend.Calls);
    }

    [Fact]
    public async Task SendCreationNotification_WhenEnabled_CallsResend()
    {
        await EnableNotificationTypeAsync("Creation");
        var booking = await CreateBookingAsync();

        await _service.SendCreationNotification(booking, booking.Client!);

        Assert.Single(_resend.Calls);
        Assert.Equal("creation", _resend.Calls[0].NotificationType);
        Assert.Equal("client@example.com", _resend.Calls[0].ToEmail);
    }

    [Fact]
    public async Task SendCompletionNotification_WhenEnabled_CallsResend()
    {
        await EnableNotificationTypeAsync("Completion");
        var booking = await CreateBookingAsync();

        await _service.SendCompletionNotification(booking, booking.Client!);

        Assert.Single(_resend.Calls);
        Assert.Equal("completion", _resend.Calls[0].NotificationType);
    }

    [Fact]
    public async Task SendCreationNotification_UsesCustomTemplatesFromDatabase()
    {
        await EnableNotificationTypeAsync("Creation");
        var setting = await _db.NotificationSettings
            .FirstAsync(ns => ns.Id == "Creation" && ns.LocationId == _locationId);
        setting.EmailSubjectTemplate = "{shopName} — BOOKING {bookingId}";
        setting.EmailBodyTemplate = "Hello {clientName}, see you {when}. Unsub: {unsubscribeUrl}";
        await _db.SaveChangesAsync();

        var booking = await CreateBookingAsync();
        await _service.SendCreationNotification(booking, booking.Client!);

        Assert.Single(_resend.Calls);
        Assert.Contains("BOOKING", _resend.Calls[0].Subject);
        Assert.Contains(booking.Id.ToString(), _resend.Calls[0].Subject);
        Assert.Contains("Hello Test Client", _resend.Calls[0].TextBody);
        Assert.Contains("Unsub:", _resend.Calls[0].TextBody);
    }

    [Fact]
    public async Task UpdateEmailTemplateAsync_PersistsAndReturnsCustomTemplates()
    {
        await _service.UpdateEmailTemplateAsync(
            "Reminder",
            _locationId,
            new EmailTemplateUpdateRequest
            {
                EmailSubjectTemplate = "{shopName} — custom subject",
                EmailBodyTemplate = "Custom body for {clientName}"
            });

        var stored = await _db.NotificationSettings
            .AsNoTracking()
            .FirstAsync(ns => ns.Id == "Reminder" && ns.LocationId == _locationId);

        Assert.Equal("{shopName} — custom subject", stored.EmailSubjectTemplate);
        Assert.Equal("Custom body for {clientName}", stored.EmailBodyTemplate);
    }

    private void SeedLocationAndClient()
    {
        _db.LocationSettings.Add(new LocationSettings
        {
            Id = _locationId,
            Name = "Test Shop",
            Address = "Addr",
            Status = LocationStatus.Active,
            Slug = "test-shop",
            TimeZone = "UTC",
            BufferTime = 10
        });

        _db.Clients.Add(new Client
        {
            Id = 1,
            FullName = "Test Client",
            Email = "client@example.com",
            PhoneNumber = "+10000000000",
            LocationId = _locationId
        });

        _db.Masters.Add(new Master
        {
            Id = 1,
            Name = "Barber One",
            LocationId = _locationId,
            IsActive = true
        });

        _db.Services.Add(new Service
        {
            Id = 1,
            Name = "Cut",
            Description = "Test",
            Price = 25m,
            DurationMinutes = 30,
            LocationId = _locationId,
            IsActive = true
        });

        _db.SaveChanges();
    }

    private async Task EnableNotificationTypeAsync(string typeId)
    {
        await _service.GetSettingsAsync(_locationId);
        var setting = await _db.NotificationSettings
            .FirstAsync(ns => ns.Id == typeId && ns.LocationId == _locationId);
        setting.IsActive = true;
        setting.IsEmailEnabled = true;
        await _db.SaveChangesAsync();
    }

    private async Task<Booking> CreateBookingAsync()
    {
        var start = DateTime.UtcNow.AddDays(1);
        var booking = new Booking
        {
            StartTime = start,
            EndTime = start.AddHours(1),
            MasterId = 1,
            ClientId = 1,
            LocationId = _locationId,
            TotalPrice = 25m,
            Status = Booking.StatusType.Confirmed,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _db.Bookings.Add(booking);
        await _db.SaveChangesAsync();

        _db.BookingServices.Add(new Models.BookingService
        {
            BookingId = booking.Id,
            ServiceId = 1,
            CreatedAt = DateTime.UtcNow
        });
        await _db.SaveChangesAsync();

        return await _db.Bookings
            .Include(b => b.Client)
            .Include(b => b.Master)
            .FirstAsync(b => b.Id == booking.Id);
    }

    private sealed class FakeResendService : IResendService
    {
        public List<ResendCall> Calls { get; } = new();

        public Task<EmailSendingResult> SendEmailWithTrackingAsync(
            string toEmail,
            string subject,
            string textBody,
            string notificationType,
            int clientId,
            Guid locationId,
            string? fromDisplayName = null)
        {
            Calls.Add(new ResendCall(toEmail, subject, textBody, notificationType, clientId, locationId));
            return Task.FromResult(new EmailSendingResult
            {
                IsSuccess = true,
                MessageId = "test-message-id"
            });
        }
    }

    private sealed record ResendCall(
        string ToEmail,
        string Subject,
        string TextBody,
        string NotificationType,
        int ClientId,
        Guid LocationId);
}
