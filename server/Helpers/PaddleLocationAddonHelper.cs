using server.Models;
using server.Services;

namespace server.Helpers
{
    public static class PaddleLocationAddonHelper
    {
        public static bool IsCompletedTransactionStatus(string? status) =>
            string.Equals(status, "completed", StringComparison.OrdinalIgnoreCase)
            || string.Equals(status, "paid", StringComparison.OrdinalIgnoreCase);

        public static bool IsRecurringPrice(PaddlePrice? price) =>
            price?.BillingCycle != null &&
            !string.IsNullOrWhiteSpace(price.BillingCycle.Interval);

        public static bool BillingCyclesMatch(PaddleBillingCycle? a, PaddleBillingCycle? b)
        {
            if (a == null || b == null)
                return false;

            return string.Equals(a.Interval, b.Interval, StringComparison.OrdinalIgnoreCase)
                && a.Frequency == b.Frequency;
        }

        public static bool BillingCyclesMatch(PaddlePriceResponse price, PaddleBillingCycle subscriptionCycle) =>
            string.Equals(price.Interval, subscriptionCycle.Interval, StringComparison.OrdinalIgnoreCase)
            && price.BillingFrequency == subscriptionCycle.Frequency;

        public static HashSet<string> ResolveAddonPriceIds(PaddleSettings settings, PaddleConfigResponse? config = null)
        {
            var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (var priceId in EnumerateLocationAddonPriceCandidates(settings, config))
                ids.Add(priceId);

            return ids;
        }

        public static int CountAddonQuantityOnSubscription(
            PaddleSubscription subscription,
            HashSet<string> addonPriceIds)
        {
            var total = 0;
            foreach (var item in subscription.Items)
            {
                var priceId = item.ResolvedPriceId;
                if (string.IsNullOrWhiteSpace(priceId) || !addonPriceIds.Contains(priceId))
                    continue;

                total += Math.Max(0, item.Quantity);
            }

            return total;
        }

        public static bool IsLocationAddonOnlySubscription(
            PaddleSubscription subscription,
            HashSet<string> addonPriceIds,
            string? mainSubscriptionPriceId)
        {
            var hasAddon = false;

            foreach (var item in subscription.Items)
            {
                var priceId = item.ResolvedPriceId;
                if (string.IsNullOrWhiteSpace(priceId))
                    continue;

                if (!string.IsNullOrWhiteSpace(mainSubscriptionPriceId) &&
                    string.Equals(priceId, mainSubscriptionPriceId, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }

                if (addonPriceIds.Contains(priceId))
                {
                    hasAddon = true;
                    continue;
                }

                return false;
            }

            return hasAddon;
        }

        public static bool SubscriptionHasAddonItem(PaddleSubscription subscription, string addonPriceId) =>
            subscription.Items.Any(item =>
                string.Equals(item.ResolvedPriceId, addonPriceId, StringComparison.OrdinalIgnoreCase));

        public static bool IsTrialingSubscription(PaddleSubscription? subscription) =>
            string.Equals(subscription?.Status, "trialing", StringComparison.OrdinalIgnoreCase);

        public static string? ResolveCheckoutAddonPriceId(PaddleSettings settings, PaddleConfigResponse? config = null) =>
            ResolveSubscriptionAddonPriceId(settings, config, subscriptionCycle: null)
            ?? EnumerateLocationAddonPriceCandidates(settings, config).FirstOrDefault();

        public static string? ResolveSubscriptionAddonPriceId(
            PaddleSettings settings,
            PaddleConfigResponse? config,
            PaddleBillingCycle? subscriptionCycle)
        {
            PaddlePriceResponse? fallbackRecurring = null;

            foreach (var priceId in EnumerateLocationAddonPriceCandidates(settings, config))
            {
                var price = FindConfigPrice(config, priceId);
                if (price == null || !price.IsRecurring)
                    continue;

                if (subscriptionCycle == null || BillingCyclesMatch(price, subscriptionCycle))
                    return price.Id;

                fallbackRecurring ??= price;
            }

            return fallbackRecurring?.Id;
        }

        public static async Task<PaddleBillingCycle?> GetSubscriptionBillingCycleAsync(
            PaddleSubscription subscription,
            IPaddleService paddleService)
        {
            foreach (var item in subscription.Items)
            {
                if (item.Price?.BillingCycle != null)
                    return item.Price.BillingCycle;

                var priceId = item.ResolvedPriceId;
                if (string.IsNullOrWhiteSpace(priceId))
                    continue;

                try
                {
                    var price = await paddleService.GetPriceAsync(priceId);
                    if (IsRecurringPrice(price))
                        return price.BillingCycle;
                }
                catch
                {
                    // try next subscription item
                }
            }

            return null;
        }

        public static bool IsLocationAddonTransaction(
            Dictionary<string, object>? customData,
            IEnumerable<PaddleTransactionItem>? items,
            HashSet<string> addonPriceIds)
        {
            if (string.Equals(
                    PaddleCustomDataHelper.GetString(customData, "type"),
                    "location_addon",
                    StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            return items?.Any(item =>
                !string.IsNullOrWhiteSpace(item.PriceId) && addonPriceIds.Contains(item.PriceId)) == true;
        }

        public static int GetLocationAddonQuantity(
            Dictionary<string, object>? customData,
            IEnumerable<PaddleTransactionItem>? items,
            HashSet<string> addonPriceIds)
        {
            var fromCustom = PaddleCustomDataHelper.GetInt(customData, "quantity", 0);
            if (fromCustom > 0)
                return fromCustom;

            var fromItems = items?
                .Where(item => !string.IsNullOrWhiteSpace(item.PriceId) && addonPriceIds.Contains(item.PriceId))
                .Sum(item => Math.Max(1, item.Quantity)) ?? 0;

            return fromItems > 0 ? fromItems : 1;
        }

        private static IEnumerable<string> EnumerateLocationAddonPriceCandidates(
            PaddleSettings settings,
            PaddleConfigResponse? config)
        {
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            if (!string.IsNullOrWhiteSpace(settings.LocationAddonPriceId) && seen.Add(settings.LocationAddonPriceId))
                yield return settings.LocationAddonPriceId;

            if (!string.IsNullOrWhiteSpace(config?.LocationAddonPriceId) && seen.Add(config.LocationAddonPriceId))
                yield return config.LocationAddonPriceId;

            foreach (var product in config?.Products ?? [])
            {
                if (!IsLocationProductName(product.Name))
                    continue;

                foreach (var price in product.Prices)
                {
                    if (!string.IsNullOrWhiteSpace(price.Id) && seen.Add(price.Id))
                        yield return price.Id;
                }
            }
        }

        private static PaddlePriceResponse? FindConfigPrice(PaddleConfigResponse? config, string priceId)
        {
            if (config == null || string.IsNullOrWhiteSpace(priceId))
                return null;

            foreach (var product in config.Products)
            {
                var price = product.Prices.FirstOrDefault(p =>
                    string.Equals(p.Id, priceId, StringComparison.OrdinalIgnoreCase));
                if (price != null)
                    return price;
            }

            return null;
        }

        private static bool IsLocationProductName(string? name)
        {
            if (string.IsNullOrWhiteSpace(name))
                return false;

            var lower = name.ToLowerInvariant();
            return lower.Contains("location") || lower.Contains("additional");
        }
    }
}
