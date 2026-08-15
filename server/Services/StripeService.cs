using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Utils;
using Stripe;
using static Stripe.EventTypes;

namespace server.Services
{
    public interface IStripeService
    {
        Task<StripeSettings> GetStripeSettingsAsync(Guid locationId);
        Task<StripeSettings> SaveStripeSettingsAsync(PaymentSettingsViewModel settings);
        Task<TestConnectionResponse> TestConnectionAsync(TestConnectionRequest request);
        Task<SetupIntentResponse> CreateDepositPaymentIntentAsync(Guid locationId, Guid bookingId, decimal bookingTotalAmount);
        Task<bool> ConfirmPaymentAuthorizationAsync(Guid bookingId);
        Task<NoShowCaptureResult> CaptureNoShowPenaltyAsync(Guid bookingId);
        Task<bool> CancelAuthorizationAsync(Guid bookingId);
        Task<bool> ProcessWebhookAsync(string json, string stripeSignature, Guid locationId);
        Task<decimal> GetDepositAmountAsync(Guid locationId);
    }

    public class StripeService : IStripeService
    {
        private static readonly HashSet<string> CapturableStatuses = new(StringComparer.Ordinal)
        {
            "requires_capture"
        };

        private readonly ApplicationDbContext _context;
        private readonly ILogger<StripeService> _logger;

        public StripeService(ApplicationDbContext context, ILogger<StripeService> logger)
        {
            _context = context;
            _logger = logger;
        }

        public async Task<StripeSettings> GetStripeSettingsAsync(Guid locationId)
        {
            var settings = await _context.StripeSettings
                .FirstOrDefaultAsync(s => s.LocationId == locationId);

            if (settings == null)
            {
                settings = new StripeSettings
                {
                    LocationId = locationId,
                    IsEnabled = false,
                    DepositAmount = 10.00m,
                    IsTestMode = true
                };
                _context.StripeSettings.Add(settings);
                await _context.SaveChangesAsync();
            }
            else if (SyncTestMode(settings))
            {
                await _context.SaveChangesAsync();
            }

            return settings;
        }

        private static bool SyncTestMode(StripeSettings settings)
        {
            var detected = StripeKeyHelper.DetectIsTestMode(
                settings.PublishableKey,
                settings.SecretKey);

            if (settings.IsTestMode == detected)
                return false;

            settings.IsTestMode = detected;
            return true;
        }

        public async Task<StripeSettings> SaveStripeSettingsAsync(PaymentSettingsViewModel model)
        {
            var settings = await _context.StripeSettings
                .FirstOrDefaultAsync(s => s.LocationId == model.LocationId);

            if (settings == null)
            {
                settings = new StripeSettings();
                _context.StripeSettings.Add(settings);
            }

            settings.LocationId = model.LocationId;
            settings.PublishableKey = model.PublishableKey;
            if (!string.IsNullOrEmpty(model.SecretKey))
                settings.SecretKey = model.SecretKey;
            settings.DepositAmount = model.DepositAmount;
            settings.IsEnabled = model.IsEnabled;
            SyncTestMode(settings);
            settings.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return settings;
        }

        public async Task<TestConnectionResponse> TestConnectionAsync(TestConnectionRequest request)
        {
            var response = new TestConnectionResponse();

            try
            {
                StripeConfiguration.ApiKey = request.SecretKey;
                var service = new BalanceService();
                await service.GetAsync();

                response.Success = true;
                response.IsValid = true;
                response.Message = "Stripe keys are valid";

                await UpdateTestResultAsync(
                    request.LocationId,
                    success: true,
                    error: null,
                    publishableKey: request.PublishableKey,
                    secretKey: request.SecretKey);
            }
            catch (StripeException ex)
            {
                response.Success = true;
                response.IsValid = false;
                response.Message = $"Stripe error: {ex.Message}";
                _logger.LogError(ex, "Stripe connection test failed for location {LocationId}", request.LocationId);
                await UpdateTestResultAsync(
                    request.LocationId,
                    success: false,
                    error: ex.Message,
                    publishableKey: request.PublishableKey,
                    secretKey: request.SecretKey);
            }
            catch (Exception ex)
            {
                response.Success = false;
                response.IsValid = false;
                response.Message = $"Internal error: {ex.Message}";
            }

            return response;
        }

        public async Task<SetupIntentResponse> CreateDepositPaymentIntentAsync(
            Guid locationId,
            Guid bookingId,
            decimal bookingTotalAmount)
        {
            var settings = await RequireEnabledSettingsAsync(locationId);
            var booking = await _context.Bookings
                .Include(b => b.Client)
                .FirstOrDefaultAsync(b => b.Id == bookingId)
                ?? throw new ArgumentException($"Booking with ID {bookingId} not found");

            StripeConfiguration.ApiKey = settings.SecretKey;
            var depositAmount = settings.DepositAmount;

            var options = new PaymentIntentCreateOptions
            {
                Amount = ToStripeAmount(depositAmount),
                Currency = "usd",
                CaptureMethod = "manual",
                SetupFutureUsage = "off_session",
                Metadata = new Dictionary<string, string>
                {
                    { StripeBookingMetadata.BookingIdKey, bookingId.ToString() },
                    { "location_id", locationId.ToString() },
                    { "total_amount", bookingTotalAmount.ToString("F2") },
                    { "deposit_amount", depositAmount.ToString("F2") }
                }
            };

            if (booking.Client != null)
            {
                var customer = await new CustomerService().CreateAsync(new CustomerCreateOptions
                {
                    Name = booking.Client.FullName,
                    Phone = booking.Client.PhoneNumber,
                    Metadata = new Dictionary<string, string>
                    {
                        { "client_id", booking.Client.Id.ToString() },
                        { "location_id", locationId.ToString() }
                    }
                });
                options.Customer = customer.Id;
            }

            var paymentIntent = await new PaymentIntentService().CreateAsync(options);

            _context.StripePaymentIntents.Add(new StripePaymentIntent
            {
                BookingId = bookingId,
                LocationId = locationId,
                StripePaymentIntentId = paymentIntent.Id,
                StripeCustomerId = paymentIntent.CustomerId,
                Amount = depositAmount,
                Currency = paymentIntent.Currency,
                Status = PaymentIntentStatus.RequiresCapture,
                Type = PaymentIntentType.PaymentIntent,
                ClientSecret = paymentIntent.ClientSecret
            });

            booking.StripePaymentIntentId = paymentIntent.Id;
            booking.IsPaymentAuthorized = false;
            booking.AuthorizedAmount = depositAmount;
            booking.PaymentAuthorizedAt = null;
            booking.TotalPrice = bookingTotalAmount;

            await _context.SaveChangesAsync();

            return new SetupIntentResponse
            {
                ClientSecret = paymentIntent.ClientSecret,
                IntentId = paymentIntent.Id
            };
        }

        public async Task<bool> ConfirmPaymentAuthorizationAsync(Guid bookingId)
        {
            var booking = await _context.Bookings.FirstOrDefaultAsync(b => b.Id == bookingId)
                ?? throw new ArgumentException($"Booking with ID {bookingId} not found");

            if (string.IsNullOrEmpty(booking.StripePaymentIntentId))
                throw new InvalidOperationException("No payment authorization exists for this booking");

            var settings = await RequireEnabledSettingsAsync(booking.LocationId);
            StripeConfiguration.ApiKey = settings.SecretKey;

            var paymentIntent = await new PaymentIntentService().GetAsync(booking.StripePaymentIntentId);
            if (!CapturableStatuses.Contains(paymentIntent.Status))
                return false;

            await MarkAuthorizedAsync(booking, paymentIntent);
            return true;
        }

        public async Task<NoShowCaptureResult> CaptureNoShowPenaltyAsync(Guid bookingId)
        {
            var booking = await _context.Bookings.FirstOrDefaultAsync(b => b.Id == bookingId)
                ?? throw new ArgumentException($"Booking with ID {bookingId} not found");

            if (string.IsNullOrEmpty(booking.StripePaymentIntentId))
                return NoShowCaptureResult.SkippedNoPayment("No card authorization on file");

            var settings = await _context.StripeSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.LocationId == booking.LocationId && s.IsEnabled);

            if (settings == null)
                return NoShowCaptureResult.SkippedNoPayment("Stripe is not enabled for this location");

            if (booking.PaymentCapturedAt.HasValue)
                return NoShowCaptureResult.SkippedNoPayment("Penalty was already charged");

            StripeConfiguration.ApiKey = settings.SecretKey;
            var intentService = new PaymentIntentService();
            var paymentIntent = await intentService.GetAsync(booking.StripePaymentIntentId);

            if (CapturableStatuses.Contains(paymentIntent.Status))
            {
                await MarkAuthorizedAsync(booking, paymentIntent);
            }
            else if (!booking.IsPaymentAuthorized.GetValueOrDefault())
            {
                return NoShowCaptureResult.SkippedNoPayment(
                    $"Payment is not authorized (Stripe status: {paymentIntent.Status})");
            }

            paymentIntent = await intentService.GetAsync(booking.StripePaymentIntentId);
            if (!CapturableStatuses.Contains(paymentIntent.Status))
            {
                return NoShowCaptureResult.SkippedNoPayment(
                    $"Cannot capture deposit (Stripe status: {paymentIntent.Status})");
            }

            var captured = await intentService.CaptureAsync(
                booking.StripePaymentIntentId,
                new PaymentIntentCaptureOptions
                {
                    AmountToCapture = ToStripeAmount(settings.DepositAmount)
                });

            if (captured.Status != "succeeded")
            {
                throw new InvalidOperationException($"Capture did not succeed (status: {captured.Status})");
            }

            var stripeIntent = await _context.StripePaymentIntents
                .FirstOrDefaultAsync(si => si.BookingId == bookingId);

            booking.PaymentCapturedAt = DateTime.UtcNow;
            booking.AuthorizedAmount = settings.DepositAmount;
            booking.IsPaymentAuthorized = false;

            if (stripeIntent != null)
            {
                stripeIntent.Status = PaymentIntentStatus.Succeeded;
                stripeIntent.CapturedAt = DateTime.UtcNow;
                stripeIntent.FailureReason = null;
            }

            await _context.SaveChangesAsync();
            return NoShowCaptureResult.ChargedAmount(settings.DepositAmount);
        }

        public async Task<bool> CancelAuthorizationAsync(Guid bookingId)
        {
            var booking = await _context.Bookings.FirstOrDefaultAsync(b => b.Id == bookingId)
                ?? throw new ArgumentException($"Booking with ID {bookingId} not found");

            if (string.IsNullOrEmpty(booking.StripePaymentIntentId))
                return true;

            var settings = await RequireEnabledSettingsAsync(booking.LocationId);
            StripeConfiguration.ApiKey = settings.SecretKey;

            var stripeIntent = await _context.StripePaymentIntents
                .FirstOrDefaultAsync(si => si.BookingId == bookingId);

            await new PaymentIntentService().CancelAsync(booking.StripePaymentIntentId);

            booking.IsPaymentAuthorized = false;
            booking.PaymentCancelledAt = DateTime.UtcNow;

            if (stripeIntent != null)
            {
                stripeIntent.Status = PaymentIntentStatus.Canceled;
                stripeIntent.CancelledAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<decimal> GetDepositAmountAsync(Guid locationId)
        {
            var settings = await GetStripeSettingsAsync(locationId);
            return settings.DepositAmount;
        }

        public async Task<bool> ProcessWebhookAsync(string json, string stripeSignature, Guid locationId)
        {
            var settings = await GetStripeSettingsAsync(locationId);
            if (string.IsNullOrEmpty(settings.WebhookSecret))
            {
                _logger.LogWarning("Webhook secret not configured for location {LocationId}", locationId);
                return false;
            }

            StripeConfiguration.ApiKey = settings.SecretKey;

            StripeWebhookEvent? webhookEvent = null;
            try
            {
                var stripeEvent = EventUtility.ConstructEvent(json, stripeSignature, settings.WebhookSecret);

                webhookEvent = new StripeWebhookEvent
                {
                    LocationId = locationId,
                    StripeEventId = stripeEvent.Id,
                    EventType = stripeEvent.Type,
                    EventData = json,
                    Status = WebhookProcessingStatus.Pending
                };
                _context.StripeWebhookEvents.Add(webhookEvent);
                await _context.SaveChangesAsync();

                switch (stripeEvent.Type)
                {
                    case PaymentIntentSucceeded:
                    case PaymentIntentAmountCapturableUpdated:
                        await SyncFromPaymentIntentEventAsync(stripeEvent, authorized: true, captured: false);
                        break;
                    case PaymentIntentPaymentFailed:
                        await SyncFromPaymentIntentEventAsync(stripeEvent, authorized: false, captured: false, failed: true);
                        break;
                    case PaymentIntentCanceled:
                        await SyncFromPaymentIntentEventAsync(stripeEvent, authorized: false, captured: false, cancelled: true);
                        break;
                }

                webhookEvent.Status = WebhookProcessingStatus.Processed;
                webhookEvent.ProcessedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();
                return true;
            }
            catch (StripeException ex)
            {
                _logger.LogError(ex, "Stripe webhook processing failed for location {LocationId}", locationId);

                if (webhookEvent == null)
                {
                    _context.StripeWebhookEvents.Add(new StripeWebhookEvent
                    {
                        LocationId = locationId,
                        StripeEventId = "unknown",
                        EventType = "error",
                        EventData = json,
                        Status = WebhookProcessingStatus.Failed,
                        ErrorMessage = ex.Message
                    });
                    await _context.SaveChangesAsync();
                }

                return false;
            }
        }

        private async Task SyncFromPaymentIntentEventAsync(
            Event stripeEvent,
            bool authorized,
            bool captured,
            bool failed = false,
            bool cancelled = false)
        {
            var paymentIntent = stripeEvent.Data.Object as PaymentIntent;
            if (paymentIntent == null || !StripeBookingMetadata.TryGetBookingId(paymentIntent.Metadata, out var bookingId))
                return;

            var booking = await _context.Bookings.FirstOrDefaultAsync(b => b.Id == bookingId);
            if (booking == null || booking.StripePaymentIntentId != paymentIntent.Id)
                return;

            var stripeIntent = await _context.StripePaymentIntents
                .FirstOrDefaultAsync(si => si.StripePaymentIntentId == paymentIntent.Id);

            if (cancelled)
            {
                booking.IsPaymentAuthorized = false;
                booking.PaymentCancelledAt = DateTime.UtcNow;
                if (stripeIntent != null)
                {
                    stripeIntent.Status = PaymentIntentStatus.Canceled;
                    stripeIntent.CancelledAt = DateTime.UtcNow;
                }
            }
            else if (failed)
            {
                booking.IsPaymentAuthorized = false;
                if (stripeIntent != null)
                {
                    stripeIntent.Status = PaymentIntentStatus.RequiresPaymentMethod;
                    stripeIntent.FailureReason = paymentIntent.LastPaymentError?.Message;
                }
            }
            else if (authorized && CapturableStatuses.Contains(paymentIntent.Status))
            {
                await MarkAuthorizedAsync(booking, paymentIntent, stripeIntent);
                return;
            }
            else if (captured || paymentIntent.Status == "succeeded")
            {
                booking.PaymentCapturedAt ??= DateTime.UtcNow;
                booking.IsPaymentAuthorized = false;
                if (stripeIntent != null)
                {
                    stripeIntent.Status = PaymentIntentStatus.Succeeded;
                    stripeIntent.CapturedAt = DateTime.UtcNow;
                }
            }

            await _context.SaveChangesAsync();
        }

        private async Task MarkAuthorizedAsync(
            Booking booking,
            PaymentIntent paymentIntent,
            StripePaymentIntent? stripeIntent = null)
        {
            stripeIntent ??= await _context.StripePaymentIntents
                .FirstOrDefaultAsync(si => si.BookingId == booking.Id);

            booking.IsPaymentAuthorized = true;
            booking.PaymentAuthorizedAt = DateTime.UtcNow;
            booking.StripePaymentMethodId = paymentIntent.PaymentMethodId;
            booking.AuthorizedAmount = FromStripeAmount(paymentIntent.Amount);

            if (stripeIntent != null)
            {
                stripeIntent.PaymentMethodId = paymentIntent.PaymentMethodId;
                stripeIntent.Status = PaymentIntentStatus.RequiresCapture;
            }

            await _context.SaveChangesAsync();
        }

        private async Task<StripeSettings> RequireEnabledSettingsAsync(Guid locationId)
        {
            var settings = await GetStripeSettingsAsync(locationId);
            if (!settings.IsEnabled || string.IsNullOrEmpty(settings.SecretKey))
                throw new InvalidOperationException("Stripe is not configured for this location");

            return settings;
        }

        private async Task UpdateTestResultAsync(
            Guid locationId,
            bool success,
            string? error,
            string? publishableKey = null,
            string? secretKey = null)
        {
            var settings = await _context.StripeSettings
                .FirstOrDefaultAsync(s => s.LocationId == locationId);

            if (settings == null)
                return;

            settings.LastTestedAt = DateTime.UtcNow;
            settings.LastTestSuccessful = success;
            settings.LastTestErrorMessage = error;

            settings.IsTestMode = StripeKeyHelper.DetectIsTestMode(
                publishableKey ?? settings.PublishableKey,
                secretKey ?? settings.SecretKey);

            await _context.SaveChangesAsync();
        }

        private static long ToStripeAmount(decimal amount) => (long)(amount * 100);

        private static decimal FromStripeAmount(long amount) => amount / 100m;
    }
}
