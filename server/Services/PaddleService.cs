using Microsoft.Extensions.Options;
using server.Controllers;
using server.Helpers;
using server.Models;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
namespace server.Services
{
    public interface IPaddleService
    {
        Task<PaddleConfigResponse> GetConfigAsync();
        Task<PaddleSubscription> GetSubscriptionAsync(string subscriptionId);
        Task<List<PaddleSubscription>> GetCustomerSubscriptionsAsync(string customerId);
        Task<bool> CancelSubscriptionAsync(string subscriptionId, string effectiveFrom = "next_billing_period");
        Task<List<PaddleTransaction>> GetTransactionsAsync(string customerId);
        Task<List<PaddleProduct>> GetAllProductsAsync();
        Task<List<PaddlePrice>> GetPricesAsync(string productId = null);
        Task<PaddlePrice> GetPriceAsync(string priceId);
        Task<PaddleCustomer> CreateCustomerAsync(string email, Dictionary<string, object> customData = null);
        Task<List<PaddleCustomer>> SearchCustomersByEmail(string email);
        Task<bool> ValidateWebhookSignature(string signature, string body);
        Task<PaddleSubscription> AddLocationSlotsToSubscriptionAsync(
            string subscriptionId,
            string addonPriceId,
            int quantityToAdd,
            string prorationBillingMode = "prorated_immediately");
        Task<PaddleTransaction> CreateLocationAddonTransactionAsync(Guid userId, string email, string? customerId, string priceId, int quantity);
        Task<string> EnsureCustomerIdAsync(string email, Guid userId, string? existingCustomerId = null);
    }
    public class PaddleService : IPaddleService
    {
        private readonly HttpClient _httpClient;
        private readonly PaddleSettings _settings;
        private readonly ILogger<PaddleService> _logger;
        private readonly IHttpContextAccessor _httpContextAccessor;
        private readonly JsonSerializerOptions _jsonOptions;
        public PaddleService(
     HttpClient httpClient,
     IOptions<PaddleSettings> settings,
     ILogger<PaddleService> logger,
     IHttpContextAccessor httpContextAccessor)
        {
            _httpClient = httpClient;
            _settings = settings.Value;
            _logger = logger;
            _httpContextAccessor = httpContextAccessor;
            _jsonOptions = new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true,
                PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower
            };
        }
        public async Task<PaddleCustomer> CreateCustomerAsync(string email, Dictionary<string, object> customData = null)
        {
            try
            {
                var requestData = new
                {
                    email = email,
                    custom_data = customData ?? new Dictionary<string, object>()
                };
                var response = await _httpClient.PostAsJsonAsync("customers", requestData, _jsonOptions);
                if (!response.IsSuccessStatusCode)
                {
                    var errorBody = await response.Content.ReadAsStringAsync();
                    _logger.LogWarning("Create customer failed for {Email}: {Error}", email, errorBody);
                    var existing = await SearchCustomersByEmail(email);
                    var match = existing.FirstOrDefault(c => !string.IsNullOrWhiteSpace(c.Id));
                    if (match != null)
                        return match;
                    throw new InvalidOperationException(ParsePaddleErrorMessage(errorBody));
                }

                var result = await response.Content.ReadFromJsonAsync<PaddleApiResponse<PaddleCustomer>>(_jsonOptions);
                return result?.Data ?? new PaddleCustomer();
            }
            catch (InvalidOperationException)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating customer for email {Email}", email);
                throw;
            }
        }
        public async Task<List<PaddleCustomer>> SearchCustomersByEmail(string email)
        {
            try
            {
                var response = await _httpClient.GetAsync($"customers?email={Uri.EscapeDataString(email)}");
                response.EnsureSuccessStatusCode();
                var result = await response.Content.ReadFromJsonAsync<PaddleApiResponse<List<PaddleCustomer>>>(_jsonOptions);
                return result?.Data ?? new List<PaddleCustomer>();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error searching customers by email {Email}", email);
                return new List<PaddleCustomer>();
            }
        }
        public async Task<List<PaddleProduct>> GetAllProductsAsync()
        {
            try
            {
                var headers = _httpClient.DefaultRequestHeaders.Select(h => $"{h.Key}: {string.Join(", ", h.Value)}");
                _logger.LogInformation("--- Outgoing Request Debug ---");
                _logger.LogInformation("BaseAddress: {BaseAddress}", _httpClient.BaseAddress);
                _logger.LogInformation("Headers: {Headers}", string.Join(" | ", headers));
                var response = await _httpClient.GetAsync("products?status=active&include=prices");
                var rawJson = await response.Content.ReadAsStringAsync();
                _logger.LogInformation("RAW PADDLE JSON: {Json}", rawJson);
                if (!response.IsSuccessStatusCode)
                {
                    var errorBody = await response.Content.ReadAsStringAsync();
                    _logger.LogError("Paddle API Error Details: {ErrorBody}", errorBody);
                    return new List<PaddleProduct>();
                }
                var result = await response.Content.ReadFromJsonAsync<PaddleApiResponse<List<PaddleProduct>>>(_jsonOptions);
                _logger.LogInformation("Successfully fetched {Count} products.", result?.Data?.Count ?? 0);
                return result?.Data ?? new List<PaddleProduct>();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Exception during GetAllProductsAsync");
                return new List<PaddleProduct>();
            }
        }
        public async Task<List<PaddlePrice>> GetPricesAsync(string productId = null)
        {
            try
            {
                var url = "prices?status=active";
                if (!string.IsNullOrEmpty(productId))
                    url += $"&product_id={productId}";
                var response = await _httpClient.GetAsync(url);
                response.EnsureSuccessStatusCode();
                var result = await response.Content.ReadFromJsonAsync<PaddleApiResponse<List<PaddlePrice>>>(_jsonOptions);
                return result?.Data ?? new List<PaddlePrice>();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting prices");
                return new List<PaddlePrice>();
            }
        }
        public async Task<PaddlePrice> GetPriceAsync(string priceId)
        {
            try
            {
                var response = await _httpClient.GetAsync($"prices/{priceId}");
                response.EnsureSuccessStatusCode();
                var json = await response.Content.ReadAsStringAsync();
                var result = JsonSerializer.Deserialize<PaddleApiResponse<PaddlePrice>>(json, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true,
                    PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower
                });
                return result?.Data ?? new PaddlePrice();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting price {PriceId}", priceId);
                throw;
            }
        }
        public async Task<PaddleSubscription> GetSubscriptionAsync(string subscriptionId)
        {
            try
            {
                var response = await _httpClient.GetAsync($"subscriptions/{subscriptionId}");
                response.EnsureSuccessStatusCode();
                var result = await response.Content.ReadFromJsonAsync<PaddleApiResponse<PaddleSubscription>>(_jsonOptions);
                return result?.Data ?? new PaddleSubscription();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting subscription {SubscriptionId}", subscriptionId);
                throw;
            }
        }

        public async Task<List<PaddleSubscription>> GetCustomerSubscriptionsAsync(string customerId)
        {
            try
            {
                var all = new List<PaddleSubscription>();
                string? after = null;

                for (var page = 0; page < 10; page++)
                {
                    var url = $"subscriptions?customer_id={Uri.EscapeDataString(customerId)}&per_page=50&order_by=id[desc]";
                    if (!string.IsNullOrEmpty(after))
                        url += $"&after={Uri.EscapeDataString(after)}";

                    var response = await _httpClient.GetAsync(url);
                    response.EnsureSuccessStatusCode();

                    var json = await response.Content.ReadAsStringAsync();
                    using var doc = JsonDocument.Parse(json);

                    if (doc.RootElement.TryGetProperty("data", out var dataElement))
                    {
                        foreach (var item in dataElement.EnumerateArray())
                        {
                            var subscription = JsonSerializer.Deserialize<PaddleSubscription>(item.GetRawText(), _jsonOptions);
                            if (subscription != null)
                                all.Add(subscription);
                        }
                    }

                    var hasMore = false;
                    if (doc.RootElement.TryGetProperty("meta", out var meta) &&
                        meta.TryGetProperty("pagination", out var pagination))
                    {
                        if (pagination.TryGetProperty("has_more", out var hasMoreElement))
                            hasMore = hasMoreElement.GetBoolean();

                        if (hasMore && pagination.TryGetProperty("next", out var nextElement))
                            after = nextElement.GetString();
                        else
                            after = null;
                    }

                    if (!hasMore || string.IsNullOrEmpty(after))
                        break;
                }

                return all;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting subscriptions for customer {CustomerId}", customerId);
                throw;
            }
        }

        public async Task<bool> CancelSubscriptionAsync(string subscriptionId, string effectiveFrom = "next_billing_period")
        {
            try
            {
                var requestData = new
                {
                    effective_from = effectiveFrom
                };
                var response = await _httpClient.PostAsJsonAsync($"subscriptions/{subscriptionId}/cancel", requestData, _jsonOptions);
                return response.IsSuccessStatusCode;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error canceling subscription {SubscriptionId}", subscriptionId);
                return false;
            }
        }
        public async Task<List<PaddleTransaction>> GetTransactionsAsync(string customerId)
        {
            try
            {
                var all = new List<PaddleTransaction>();
                string? after = null;

                for (var page = 0; page < 20; page++)
                {
                    var url = $"transactions?customer_id={Uri.EscapeDataString(customerId)}&per_page=50&order_by=id[desc]";
                    if (!string.IsNullOrEmpty(after))
                        url += $"&after={Uri.EscapeDataString(after)}";

                    var response = await _httpClient.GetAsync(url);
                    response.EnsureSuccessStatusCode();

                    var json = await response.Content.ReadAsStringAsync();
                    using var doc = JsonDocument.Parse(json);

                    if (doc.RootElement.TryGetProperty("data", out var dataElement))
                    {
                        foreach (var item in dataElement.EnumerateArray())
                        {
                            try
                            {
                                var tx = JsonSerializer.Deserialize<PaddleTransaction>(item.GetRawText(), _jsonOptions);
                                if (tx != null)
                                    all.Add(tx);
                            }
                            catch (JsonException ex)
                            {
                                _logger.LogWarning(ex, "Skipping Paddle transaction that could not be deserialized");
                            }
                        }
                    }

                    var hasMore = false;
                    if (doc.RootElement.TryGetProperty("meta", out var meta) &&
                        meta.TryGetProperty("pagination", out var pagination))
                    {
                        if (pagination.TryGetProperty("has_more", out var hasMoreElement))
                            hasMore = hasMoreElement.GetBoolean();

                        if (hasMore && pagination.TryGetProperty("next", out var nextElement))
                            after = nextElement.GetString();
                        else
                            after = null;
                    }

                    if (!hasMore || string.IsNullOrEmpty(after))
                        break;
                }

                return all;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting transactions from Paddle for customer {CustomerId}", customerId);
                return new List<PaddleTransaction>();
            }
        }

        public async Task<string> EnsureCustomerIdAsync(string email, Guid userId, string? existingCustomerId = null)
        {
            if (!string.IsNullOrWhiteSpace(existingCustomerId))
                return existingCustomerId;

            var customers = await SearchCustomersByEmail(email);
            PaddleCustomer? customerWithSubscription = null;

            foreach (var customer in customers.Where(c => !string.IsNullOrWhiteSpace(c.Id)))
            {
                try
                {
                    var subscriptions = await GetCustomerSubscriptionsAsync(customer.Id);
                    if (subscriptions.Any(s =>
                            string.Equals(s.Status, "active", StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(s.Status, "trialing", StringComparison.OrdinalIgnoreCase)))
                    {
                        return customer.Id;
                    }

                    if (customerWithSubscription == null && subscriptions.Count > 0)
                        customerWithSubscription = customer;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Could not list subscriptions for Paddle customer {CustomerId}", customer.Id);
                }
            }

            var found = customerWithSubscription
                ?? customers.FirstOrDefault(c => !string.IsNullOrWhiteSpace(c.Id));
            if (found != null)
                return found.Id;

            var created = await CreateCustomerAsync(email, new Dictionary<string, object>
            {
                ["user_id"] = userId.ToString()
            });

            if (string.IsNullOrWhiteSpace(created.Id))
                throw new InvalidOperationException("Failed to create Paddle customer for checkout");

            return created.Id;
        }

        public async Task<PaddleTransaction> CreateLocationAddonTransactionAsync(
            Guid userId,
            string email,
            string? customerId,
            string priceId,
            int quantity)
        {
            if (quantity < 1)
                throw new ArgumentException("Quantity must be at least 1", nameof(quantity));

            var resolvedCustomerId = await EnsureCustomerIdAsync(email, userId, customerId);
            var addressId = await EnsureCustomerAddressIdAsync(resolvedCustomerId);

            var requestData = new Dictionary<string, object>
            {
                ["items"] = new[]
                {
                    new Dictionary<string, object>
                    {
                        ["price_id"] = priceId,
                        ["quantity"] = quantity
                    }
                },
                ["custom_data"] = new Dictionary<string, object>
                {
                    ["user_id"] = userId.ToString(),
                    ["type"] = "location_addon",
                    ["quantity"] = quantity
                },
                ["customer_id"] = resolvedCustomerId,
                ["collection_mode"] = "automatic"
            };

            if (!string.IsNullOrWhiteSpace(addressId))
                requestData["address_id"] = addressId;

            var response = await _httpClient.PostAsJsonAsync("transactions", requestData, _jsonOptions);
            var responseBody = await response.Content.ReadAsStringAsync();
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogError(
                    "Failed to create location addon transaction for user {UserId}: {Error}",
                    userId, responseBody);
                throw new InvalidOperationException(ParsePaddleErrorMessage(responseBody));
            }

            return ParseTransactionFromResponse(responseBody, resolvedCustomerId);
        }

        private async Task<string?> EnsureCustomerAddressIdAsync(string customerId, string countryCode = "US")
        {
            try
            {
                var listResponse = await _httpClient.GetAsync($"customers/{customerId}/addresses");
                if (listResponse.IsSuccessStatusCode)
                {
                    var listJson = await listResponse.Content.ReadAsStringAsync();
                    using var listDoc = JsonDocument.Parse(listJson);
                    if (listDoc.RootElement.TryGetProperty("data", out var data) &&
                        data.ValueKind == JsonValueKind.Array &&
                        data.GetArrayLength() > 0 &&
                        data[0].TryGetProperty("id", out var existingId))
                    {
                        return existingId.GetString();
                    }
                }

                var createResponse = await _httpClient.PostAsJsonAsync(
                    $"customers/{customerId}/addresses",
                    new { country_code = countryCode },
                    _jsonOptions);

                if (!createResponse.IsSuccessStatusCode)
                {
                    var error = await createResponse.Content.ReadAsStringAsync();
                    _logger.LogWarning(
                        "Could not create Paddle address for customer {CustomerId}: {Error}",
                        customerId, error);
                    return null;
                }

                var createJson = await createResponse.Content.ReadAsStringAsync();
                using var createDoc = JsonDocument.Parse(createJson);
                if (createDoc.RootElement.TryGetProperty("data", out var created) &&
                    created.TryGetProperty("id", out var newId))
                {
                    return newId.GetString();
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Error ensuring Paddle address for customer {CustomerId}", customerId);
            }

            return null;
        }

        private static PaddleTransaction ParseTransactionFromResponse(string responseBody, string customerId)
        {
            using var doc = JsonDocument.Parse(responseBody);
            if (!doc.RootElement.TryGetProperty("data", out var data))
                throw new InvalidOperationException("Paddle returned an empty transaction");

            var transaction = new PaddleTransaction
            {
                CustomerId = customerId
            };

            if (data.TryGetProperty("id", out var idElement))
                transaction.Id = idElement.GetString() ?? string.Empty;

            if (data.TryGetProperty("status", out var statusElement))
                transaction.Status = statusElement.GetString() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(transaction.Id))
                throw new InvalidOperationException("Paddle returned a transaction without an id");

            return transaction;
        }

        private static string ParsePaddleErrorMessage(string errorBody)
        {
            try
            {
                using var doc = JsonDocument.Parse(errorBody);
                if (doc.RootElement.TryGetProperty("error", out var error))
                {
                    if (error.TryGetProperty("errors", out var errors) && errors.ValueKind == JsonValueKind.Array)
                    {
                        var messages = errors.EnumerateArray()
                            .Select(item =>
                            {
                                if (item.TryGetProperty("message", out var message))
                                    return message.GetString();
                                return null;
                            })
                            .Where(message => !string.IsNullOrWhiteSpace(message))
                            .Distinct()
                            .ToList();

                        if (messages.Count > 0)
                            return string.Join(" ", messages);
                    }

                    if (error.TryGetProperty("detail", out var detail))
                    {
                        var detailText = detail.GetString();
                        if (!string.IsNullOrWhiteSpace(detailText))
                            return detailText;
                    }

                    if (error.TryGetProperty("message", out var message))
                    {
                        var messageText = message.GetString();
                        if (!string.IsNullOrWhiteSpace(messageText))
                            return messageText;
                    }
                }
            }
            catch
            {
                // fall through
            }

            return string.IsNullOrWhiteSpace(errorBody)
                ? "Failed to create Paddle checkout transaction for location add-on"
                : errorBody;
        }
        public async Task<PaddleConfigResponse> GetConfigAsync()
        {
            try
            {
                var allProducts = await GetAllProductsAsync();
                var subscriptionProduct = allProducts.FirstOrDefault(p => p.Name.Contains("Subscribe", StringComparison.OrdinalIgnoreCase));
                var addonProduct = allProducts.FirstOrDefault(p => p.Name.Contains("Location", StringComparison.OrdinalIgnoreCase));

                return new PaddleConfigResponse
                {
                    Environment = _settings.Environment,
                    Token = _settings.ClientToken,
                    SubscriptionPriceId = _settings.SubscriptionPriceId,
                    LocationAddonPriceId = _settings.LocationAddonPriceId,
                    ClaimDiscountId = string.IsNullOrWhiteSpace(_settings.ClaimDiscountId)
                        ? null
                        : _settings.ClaimDiscountId.Trim(),
                    EnableTestLocationPurchase = _settings.EnableTestLocationPurchase,
                    Products = allProducts.Select(MapToProductResponse).ToList()
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "������� ��� ���� ������������ Paddle");
                throw;
            }
        }
        private PaddleProductResponse MapToProductResponse(PaddleProduct p)
        {
            return new PaddleProductResponse
            {
                Id = p.Id,
                Name = p.Name,
                Prices = p.Prices.Select(price => new PaddlePriceResponse
                {
                    Id = price.Id,
                    Name = !string.IsNullOrEmpty(price.Name) ? price.Name : (price.Description ?? p.Name),
                    Amount = price.UnitPrice?.AmountDecimal ?? 0,
                    Currency = price.UnitPrice?.CurrencyCode ?? "USD",
                    Interval = price.BillingCycle?.Interval ?? "one_time",
                    BillingFrequency = price.BillingCycle?.Frequency ?? 1
                }).ToList()
            };
        }
        public async Task<PaddleSubscription> AddLocationSlotsToSubscriptionAsync(
            string subscriptionId,
            string addonPriceId,
            int quantityToAdd,
            string prorationBillingMode = "prorated_immediately")
        {
            if (quantityToAdd < 1)
                throw new ArgumentException("Quantity must be at least 1", nameof(quantityToAdd));

            if (string.IsNullOrWhiteSpace(addonPriceId) || !addonPriceId.StartsWith("pri_", StringComparison.Ordinal))
                throw new ArgumentException("Invalid location add-on price ID", nameof(addonPriceId));

            var subscription = await GetSubscriptionAsync(subscriptionId);
            var isTrialing = PaddleLocationAddonHelper.IsTrialingSubscription(subscription);
            var items = new List<Dictionary<string, object>>();
            var addonUpdated = false;

            foreach (var item in subscription.Items)
            {
                var priceId = item.ResolvedPriceId;
                if (string.IsNullOrWhiteSpace(priceId))
                {
                    _logger.LogWarning(
                        "Skipping subscription item without price id when updating subscription {SubscriptionId}",
                        subscriptionId);
                    continue;
                }

                if (priceId == addonPriceId)
                {
                    addonUpdated = true;
                    items.Add(new Dictionary<string, object>
                    {
                        ["price_id"] = priceId,
                        ["quantity"] = item.Quantity + quantityToAdd
                    });
                }
                else
                {
                    items.Add(new Dictionary<string, object>
                    {
                        ["price_id"] = priceId,
                        ["quantity"] = item.Quantity
                    });
                }
            }

            if (!addonUpdated)
            {
                if (isTrialing)
                {
                    throw new InvalidOperationException(
                        "Location add-ons cannot be added to a trialing subscription. Complete checkout instead.");
                }

                items.Add(new Dictionary<string, object>
                {
                    ["price_id"] = addonPriceId,
                    ["quantity"] = quantityToAdd
                });
            }

            if (items.Count == 0)
                throw new InvalidOperationException("Subscription has no items to update");

            var billingMode = isTrialing ? "do_not_bill" : prorationBillingMode;

            var requestData = new Dictionary<string, object>
            {
                ["items"] = items,
                ["proration_billing_mode"] = billingMode
            };

            using var request = new HttpRequestMessage(HttpMethod.Patch, $"subscriptions/{subscriptionId}")
            {
                Content = JsonContent.Create(requestData, options: _jsonOptions)
            };
            var response = await _httpClient.SendAsync(request);
            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync();
                _logger.LogError("Failed to add location slots to subscription {SubscriptionId}: {Error}",
                    subscriptionId, errorBody);
                throw new InvalidOperationException(ParsePaddleErrorMessage(errorBody));
            }

            var result = await response.Content.ReadFromJsonAsync<PaddleApiResponse<PaddleSubscription>>(_jsonOptions);
            return result?.Data ?? new PaddleSubscription();
        }

        public async Task<bool> ValidateWebhookSignature(string signature, string body)
        {
            try
            {
                if (_settings.Environment == "sandbox")
                {
                    _logger.LogInformation("Skipping webhook signature validation in sandbox");
                    return true;
                }

                if (string.IsNullOrEmpty(signature) || string.IsNullOrEmpty(_settings.WebhookSecret))
                {
                    _logger.LogWarning("Missing signature or webhook secret");
                    return false;
                }
                var signatureParts = signature.Split(';')
                    .Select(part => part.Trim())
                    .Where(part => part.Contains('='))
                    .ToDictionary(
                        part => part.Split('=')[0],
                        part => part.Split('=')[1]
                    );
                if (!signatureParts.ContainsKey("ts") || !signatureParts.ContainsKey("h1"))
                {
                    _logger.LogWarning("Invalid signature format");
                    return false;
                }
                var timestamp = signatureParts["ts"];
                var receivedSignature = signatureParts["h1"];
                if (long.TryParse(timestamp, out var ts))
                {
                    var timestampTime = DateTimeOffset.FromUnixTimeSeconds(ts).UtcDateTime;
                    if (DateTime.UtcNow - timestampTime > TimeSpan.FromMinutes(5))
                    {
                        _logger.LogWarning("Webhook signature expired");
                        return false;
                    }
                }
                var signedPayload = $"{timestamp}:{body}";
                using var hmac = new System.Security.Cryptography.HMACSHA256(Encoding.UTF8.GetBytes(_settings.WebhookSecret));
                var computedSignature = BitConverter.ToString(hmac.ComputeHash(Encoding.UTF8.GetBytes(signedPayload)))
                    .Replace("-", "")
                    .ToLower();
                var isValid = computedSignature == receivedSignature.ToLower();
                if (!isValid)
                {
                    _logger.LogWarning("Webhook signature validation failed");
                }
                return isValid;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error validating webhook signature");
                return false;
            }
        }
    }
}