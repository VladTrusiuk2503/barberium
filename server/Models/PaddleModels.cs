using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.Json.Serialization;
namespace server.Models
{
    public class PaddleApiResponse<T>
    {
        [JsonPropertyName("data")]
        public T Data { get; set; } = default!;
    }
    public class PaddleConfigResponse
    {
        public string Environment { get; set; } = "sandbox";
        public string Token { get; set; } = string.Empty;
        public string SubscriptionPriceId { get; set; }
        public string LocationAddonPriceId { get; set; }
        /// <summary>Paddle discount id (dsc_…) for claim-link lifetime % off. Applied when the user has a subscription discount.</summary>
        public string? ClaimDiscountId { get; set; }
        public bool EnableTestLocationPurchase { get; set; }
        public List<PaddleProductResponse> Products { get; set; } = new();
    }
    public class PaddleProductResponse
    {
        public string Id { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public Dictionary<string, object> CustomData { get; set; } = new();
        public List<PaddlePriceResponse> Prices { get; set; } = new();
    }
    public class PaddlePriceResponse
    {
        public string Id { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string Currency { get; set; } = "USD";
        public string Interval { get; set; } = string.Empty;
        public int BillingFrequency { get; set; } = 1;
        public bool IsRecurring =>
            !string.IsNullOrEmpty(Interval) &&
            !string.Equals(Interval, "one_time", StringComparison.OrdinalIgnoreCase);
        public int TrialDays { get; set; }
        public Dictionary<string, object> CustomData { get; set; } = new();
    }
    public class PaddleCustomer
    {
        [JsonPropertyName("id")]
        public string Id { get; set; } = string.Empty;
        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;
        [JsonPropertyName("custom_data")]
        public Dictionary<string, object> CustomData { get; set; } = new();
    }
    public class PaddlePrice
    {
        [JsonPropertyName("id")]
        public string Id { get; set; }
        [JsonPropertyName("name")]
        public string? Name { get; set; }
        [JsonPropertyName("description")]
        public string? Description { get; set; }
        [JsonPropertyName("status")]
        public string Status { get; set; }
        [JsonPropertyName("quantity")]
        public PaddleQuantity? Quantity { get; set; }
        [JsonPropertyName("unit_price")]
        public PaddleUnitPrice UnitPrice { get; set; }
        [JsonPropertyName("billing_cycle")]
        public PaddleBillingCycle? BillingCycle { get; set; }
    }
    public class PaddleQuantity
    {
        [JsonPropertyName("minimum")]
        public int Minimum { get; set; }
        [JsonPropertyName("maximum")]
        public int Maximum { get; set; }
    }
    public class PaddleProduct
    {
        [JsonPropertyName("id")]
        public string Id { get; set; }
        [JsonPropertyName("name")]
        public string Name { get; set; }
        [JsonPropertyName("description")]
        public string? Description { get; set; }
        [JsonPropertyName("prices")]
        public List<PaddlePrice> Prices { get; set; } = new List<PaddlePrice>();
        [JsonPropertyName("custom_data")]
        public Dictionary<string, object>? CustomData { get; set; }
    }
    public class PaddleBillingCycle
    {
        [JsonPropertyName("interval")]
        public string Interval { get; set; } = string.Empty; 
        [JsonPropertyName("frequency")]
        public int Frequency { get; set; } = 1;
    }
    public class PaddleUnitPrice
    {
        [JsonPropertyName("amount")]
        public string Amount { get; set; } 
        [JsonPropertyName("currency_code")]
        public string CurrencyCode { get; set; }
        public decimal AmountDecimal => decimal.TryParse(Amount, out var val) ? val / 100m : 0;
    }
    public class PaddleTrialPeriod
    {
        [JsonPropertyName("interval")]
        public string Interval { get; set; } = "day";
        [JsonPropertyName("frequency")]
        public int Frequency { get; set; } = 0;
    }
    public class PaddleSubscription
    {
        [JsonPropertyName("id")]
        public string Id { get; set; } = string.Empty;
        [JsonPropertyName("status")]
        public string Status { get; set; } = string.Empty;
        [JsonPropertyName("customer_id")]
        public string CustomerId { get; set; } = string.Empty;
        [JsonPropertyName("currency_code")]
        public string CurrencyCode { get; set; } = string.Empty;
        [JsonPropertyName("created_at")]
        public DateTime CreatedAt { get; set; }
        [JsonPropertyName("updated_at")]
        public DateTime UpdatedAt { get; set; }
        [JsonPropertyName("next_billed_at")]
        public DateTime? NextBilledAt { get; set; }
        [JsonPropertyName("canceled_at")]
        public DateTime? CanceledAt { get; set; }
        [JsonPropertyName("paused_at")]
        public DateTime? PausedAt { get; set; }
        [JsonPropertyName("current_billing_period")]
        public PaddleBillingPeriod CurrentBillingPeriod { get; set; } = new();
        [JsonPropertyName("management_urls")]
        public PaddleManagementUrls ManagementUrls { get; set; } = new();
        [JsonPropertyName("items")]
        public List<PaddleSubscriptionItem> Items { get; set; } = new();
        [JsonPropertyName("custom_data")]
        public Dictionary<string, object> CustomData { get; set; } = new();
        [JsonPropertyName("scheduled_change")]
        public PaddleScheduledChange ScheduledChange { get; set; } = new();
    }
    public class PaddleBillingPeriod
    {
        [JsonPropertyName("starts_at")]
        public DateTime StartsAt { get; set; }
        [JsonPropertyName("ends_at")]
        public DateTime EndsAt { get; set; }
    }
    public class PaddleManagementUrls
    {
        [JsonPropertyName("update_payment_method")]
        public string UpdatePaymentMethod { get; set; } = string.Empty;
        [JsonPropertyName("cancel")]
        public string Cancel { get; set; } = string.Empty;
    }
    public class PaddleSubscriptionItem
    {
        [JsonPropertyName("price_id")]
        public string PriceId { get; set; } = string.Empty;
        [JsonPropertyName("price")]
        public PaddleSubscriptionItemPrice? Price { get; set; }
        [JsonPropertyName("quantity")]
        public int Quantity { get; set; }
        [JsonPropertyName("trial_period")]
        public PaddleTrialPeriod TrialPeriod { get; set; } = new();

        [JsonIgnore]
        public string ResolvedPriceId =>
            !string.IsNullOrWhiteSpace(PriceId) ? PriceId : (Price?.Id ?? string.Empty);
    }

    public class PaddleSubscriptionItemPrice
    {
        [JsonPropertyName("id")]
        public string Id { get; set; } = string.Empty;
        [JsonPropertyName("billing_cycle")]
        public PaddleBillingCycle? BillingCycle { get; set; }
    }
    public class PaddleScheduledChange
    {
        [JsonPropertyName("action")]
        public string Action { get; set; } = string.Empty; 
        [JsonPropertyName("effective_at")]
        public DateTime EffectiveAt { get; set; }
        [JsonPropertyName("resume_at")]
        public DateTime? ResumeAt { get; set; }
    }
    public class PaddleTransaction
    {
        [JsonPropertyName("id")]
        public string Id { get; set; } = string.Empty;
        [JsonPropertyName("status")]
        public string Status { get; set; } = string.Empty;
        [JsonPropertyName("customer_id")]
        public string CustomerId { get; set; } = string.Empty;
        [JsonPropertyName("invoice_id")]
        public string InvoiceId { get; set; } = string.Empty;
        [JsonPropertyName("invoice_number")]
        public string InvoiceNumber { get; set; } = string.Empty;
        [JsonPropertyName("currency_code")]
        public string CurrencyCode { get; set; } = string.Empty;
        [JsonPropertyName("total")]
        public string Total { get; set; } = string.Empty;
        [JsonPropertyName("subtotal")]
        public string Subtotal { get; set; } = string.Empty;
        [JsonPropertyName("tax")]
        public string Tax { get; set; } = string.Empty;
        [JsonPropertyName("discount")]
        public string Discount { get; set; } = string.Empty;
        [JsonPropertyName("created_at")]
        public DateTime CreatedAt { get; set; }
        [JsonPropertyName("updated_at")]
        public DateTime UpdatedAt { get; set; }
        [JsonPropertyName("billed_at")]
        public DateTime? BilledAt { get; set; }
        [JsonPropertyName("custom_data")]
        public Dictionary<string, object> CustomData { get; set; } = new();
        [JsonPropertyName("items")]
        public List<PaddleTransactionItem> Items { get; set; } = new();
        public decimal TotalDecimal => decimal.TryParse(Total, out var result) ? result : 0;
    }
    public class PaddleTransactionItem
    {
        [JsonPropertyName("price_id")]
        public string PriceId { get; set; } = string.Empty;
        [JsonPropertyName("quantity")]
        public int Quantity { get; set; }
        [JsonPropertyName("proration")]
        public PaddleProration Proration { get; set; } = new();
    }
    public class PaddleProration
    {
        [JsonPropertyName("billing_period")]
        public PaddleBillingPeriod BillingPeriod { get; set; } = new();
        [JsonPropertyName("rate")]
        public string Rate { get; set; } = string.Empty;
    }
    public class PaddleSettings
    {
        public string Environment { get; set; } = "sandbox";
        public string ApiKey { get; set; } = string.Empty;
        public string ClientToken { get; set; } = string.Empty;
        public string WebhookSecret { get; set; } = string.Empty;
        public string FrontendUrl { get; set; } = string.Empty;
        public string SubscriptionPriceId { get; set; } = string.Empty;
        public string LocationAddonPriceId { get; set; } = string.Empty;
        /// <summary>
        /// Paddle discount entity id (dsc_…) for claim invites — typically 50% recurring forever.
        /// </summary>
        public string ClaimDiscountId { get; set; } = string.Empty;
        /// <summary>
        /// When true, location purchases increment TestLocationSlots instead of charging via Paddle.
        /// Use for testing the purchase flow in production without billing.
        /// </summary>
        public bool EnableTestLocationPurchase { get; set; } = false;
    }
    public class WebhookEvent
    {
        public string EventId { get; set; } = string.Empty;
        public string EventType { get; set; } = string.Empty;
        public DateTime OccurredAt { get; set; }
        public JsonElement Data { get; set; }
    }
}