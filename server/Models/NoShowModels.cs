using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
namespace server.Models
{
    public class StripePaymentIntent
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }
        [Required]
        public Guid BookingId { get; set; }
        [ForeignKey("BookingId")]
        public Booking Booking { get; set; }
        [Required]
        public Guid LocationId { get; set; }
        [Required]
        public string StripePaymentIntentId { get; set; } = string.Empty;
        public string? StripeCustomerId { get; set; }
        public string? PaymentMethodId { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal Amount { get; set; }
        public string Currency { get; set; } = "usd";
        public PaymentIntentStatus Status { get; set; }
        public PaymentIntentType Type { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? CapturedAt { get; set; }
        public DateTime? CancelledAt { get; set; }
        public string? FailureReason { get; set; }
        public string? ClientSecret { get; set; }
    }
    public enum PaymentIntentStatus
    {
        RequiresPaymentMethod,
        RequiresConfirmation,
        RequiresAction,
        Processing,
        Succeeded,
        Canceled,
        RequiresCapture
    }
    public enum PaymentIntentType
    {
        SetupIntent,    
        PaymentIntent   
    }
    public class StripeSettings
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }
        [Required]
        public Guid LocationId { get; set; }
        [ForeignKey("LocationId")]
        public LocationSettings Location { get; set; }
        [Required]
        public string PublishableKey { get; set; } = string.Empty;
        [Required]
        public string SecretKey { get; set; } = string.Empty;
        public string? WebhookSecret { get; set; }
        [Column(TypeName = "decimal(18,2)")]
        public decimal DepositAmount { get; set; } = 10.00m;
        public bool IsEnabled { get; set; } = false;
        public bool IsTestMode { get; set; } = true;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? LastTestedAt { get; set; }
        public bool LastTestSuccessful { get; set; }
        public string? LastTestErrorMessage { get; set; }
    }
    public class StripeWebhookEvent
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }
        [Required]
        public Guid LocationId { get; set; }
        [Required]
        public string StripeEventId { get; set; } = string.Empty;
        public string EventType { get; set; } = string.Empty;
        public string EventData { get; set; } = string.Empty;
        public WebhookProcessingStatus Status { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? ProcessedAt { get; set; }
        public string? ErrorMessage { get; set; }
    }
    public enum WebhookProcessingStatus
    {
        Pending,
        Processed,
        Failed
    }
    public class PaymentSettingsViewModel
    {
        public Guid LocationId { get; set; }
        public string PublishableKey { get; set; } = string.Empty;
        public string SecretKey { get; set; } = string.Empty;
        public decimal DepositAmount { get; set; }
        public bool IsEnabled { get; set; }
        public bool IsTestMode { get; set; }
    }
    public class TestConnectionRequest
    {
        public Guid LocationId { get; set; }
        public string PublishableKey { get; set; } = string.Empty;
        public string SecretKey { get; set; } = string.Empty;
    }
    public class TestConnectionResponse
    {
        public bool Success { get; set; }
        public string Message { get; set; } = string.Empty;
        public bool IsValid { get; set; }
    }
    public class SetupIntentRequest
    {
        public Guid LocationId { get; set; }
        public Guid BookingId { get; set; }
        public decimal Amount { get; set; }
    }
    public class SetupIntentResponse
    {
        public string ClientSecret { get; set; } = string.Empty;
        public string IntentId { get; set; } = string.Empty;
    }
    public class PaymentMethodRequest
    {
        public Guid BookingId { get; set; }
        public string PaymentMethodId { get; set; } = string.Empty;
    }
    public class CapturePaymentRequest
    {
        public Guid BookingId { get; set; }
    }

    public class ConfirmAuthorizationRequest
    {
        public Guid BookingId { get; set; }
    }

    public class NoShowCaptureResult
    {
        public bool Charged { get; init; }
        public bool Skipped { get; init; }
        public decimal? Amount { get; init; }
        public string? Message { get; init; }

        public static NoShowCaptureResult ChargedAmount(decimal amount) => new()
        {
            Charged = true,
            Amount = amount,
            Message = "No-show penalty charged"
        };

        public static NoShowCaptureResult SkippedNoPayment(string message) => new()
        {
            Skipped = true,
            Message = message
        };
    }
}