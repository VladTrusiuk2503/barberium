using Microsoft.Extensions.Options;
using server.Helpers;
using server.Models;

namespace server.Services
{
    public interface IPaddleLocationBillingService
    {
        Task<int> CancelStandaloneAddonSubscriptionsAsync(User user);
        Task SyncPurchasedSlotsToMainSubscriptionAsync(User user);
        Task HandleMainSubscriptionBillingStateAsync(User user, string? paddleStatus);
    }

    public class PaddleLocationBillingService : IPaddleLocationBillingService
    {
        private readonly IPaddleService _paddleService;
        private readonly PaddleSettings _settings;
        private readonly ILogger<PaddleLocationBillingService> _logger;

        public PaddleLocationBillingService(
            IPaddleService paddleService,
            IOptions<PaddleSettings> settings,
            ILogger<PaddleLocationBillingService> logger)
        {
            _paddleService = paddleService;
            _settings = settings.Value;
            _logger = logger;
        }

        public async Task HandleMainSubscriptionBillingStateAsync(User user, string? paddleStatus)
        {
            if (ShouldSuspendAddonBilling(user, paddleStatus))
            {
                var cancelled = await CancelStandaloneAddonSubscriptionsAsync(user);
                if (cancelled > 0)
                {
                    _logger.LogInformation(
                        "Cancelled {Count} standalone location add-on subscription(s) for user {UserId} because main billing is inactive",
                        cancelled, user.Id);
                }
                return;
            }

            if (ShouldBillLocationAddonsWithMain(user, paddleStatus))
                await SyncPurchasedSlotsToMainSubscriptionAsync(user);
        }

        public async Task<int> CancelStandaloneAddonSubscriptionsAsync(User user)
        {
            if (string.IsNullOrWhiteSpace(user.PaddleCustomerId))
                return 0;

            var config = await _paddleService.GetConfigAsync();
            var addonPriceIds = PaddleLocationAddonHelper.ResolveAddonPriceIds(_settings, config);
            if (addonPriceIds.Count == 0)
                return 0;

            List<PaddleSubscription> subscriptions;
            try
            {
                subscriptions = await _paddleService.GetCustomerSubscriptionsAsync(user.PaddleCustomerId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not list Paddle subscriptions for customer {CustomerId}", user.PaddleCustomerId);
                return 0;
            }

            var cancelled = 0;
            foreach (var subscription in subscriptions)
            {
                if (IsInactivePaddleSubscription(subscription.Status))
                    continue;

                if (!string.IsNullOrWhiteSpace(user.PaddleSubscriptionId) &&
                    string.Equals(subscription.Id, user.PaddleSubscriptionId, StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                if (!PaddleLocationAddonHelper.IsLocationAddonOnlySubscription(
                        subscription, addonPriceIds, _settings.SubscriptionPriceId))
                {
                    continue;
                }

                if (await _paddleService.CancelSubscriptionAsync(subscription.Id, "immediately"))
                {
                    cancelled++;
                    _logger.LogInformation(
                        "Cancelled standalone location add-on subscription {SubscriptionId} for user {UserId}",
                        subscription.Id, user.Id);
                }
            }

            return cancelled;
        }

        public async Task SyncPurchasedSlotsToMainSubscriptionAsync(User user)
        {
            if (user.PurchasedLocationSlots < 1 ||
                string.IsNullOrWhiteSpace(user.PaddleSubscriptionId))
            {
                return;
            }

            PaddleSubscription subscription;
            try
            {
                subscription = await _paddleService.GetSubscriptionAsync(user.PaddleSubscriptionId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not load main subscription {SubscriptionId}", user.PaddleSubscriptionId);
                return;
            }

            if (!string.Equals(subscription.Status, "active", StringComparison.OrdinalIgnoreCase))
                return;

            var config = await _paddleService.GetConfigAsync();
            var addonPriceIds = PaddleLocationAddonHelper.ResolveAddonPriceIds(_settings, config);
            var subscriptionBillingCycle =
                await PaddleLocationAddonHelper.GetSubscriptionBillingCycleAsync(subscription, _paddleService);
            var addonPriceId = PaddleLocationAddonHelper.ResolveSubscriptionAddonPriceId(
                _settings, config, subscriptionBillingCycle);

            if (string.IsNullOrWhiteSpace(addonPriceId))
                return;

            var onSubscription = PaddleLocationAddonHelper.CountAddonQuantityOnSubscription(subscription, addonPriceIds);
            var toAdd = user.PurchasedLocationSlots - onSubscription;
            if (toAdd < 1)
                return;

            try
            {
                await _paddleService.AddLocationSlotsToSubscriptionAsync(
                    user.PaddleSubscriptionId,
                    addonPriceId,
                    toAdd);

                _logger.LogInformation(
                    "Synced {Quantity} purchased location slot(s) onto main subscription {SubscriptionId} for user {UserId}",
                    toAdd, user.PaddleSubscriptionId, user.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(
                    ex,
                    "Failed to sync purchased location slots to subscription {SubscriptionId} for user {UserId}",
                    user.PaddleSubscriptionId, user.Id);
            }
        }

        private static bool ShouldSuspendAddonBilling(User user, string? paddleStatus)
        {
            var status = user.SubscriptionStatus?.ToLowerInvariant();
            if (status is "past_due" or "cancelled" or "expired" or "paused")
                return true;

            var paddle = (paddleStatus ?? user.PaddleStatus)?.ToLowerInvariant();
            return paddle is "past_due" or "canceled" or "cancelled" or "paused";
        }

        private static bool ShouldBillLocationAddonsWithMain(User user, string? paddleStatus)
        {
            if (!string.Equals(user.SubscriptionStatus, "active", StringComparison.OrdinalIgnoreCase))
                return false;

            var paddle = (paddleStatus ?? user.PaddleStatus)?.ToLowerInvariant();
            return string.Equals(paddle, "active", StringComparison.OrdinalIgnoreCase);
        }

        private static bool IsInactivePaddleSubscription(string? status)
        {
            var normalized = status?.ToLowerInvariant();
            return normalized is "canceled" or "cancelled" or "paused";
        }
    }
}
