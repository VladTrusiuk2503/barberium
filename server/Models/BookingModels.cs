using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace server.Models
{
    public class Booking
    {
        public enum StatusType
        {
            Pending,
            Confirmed,
            Completed,
            Cancelled,
            NoShow
        }

        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public Guid Id { get; set; }
        public int? ClientId { get; set; }

        [ForeignKey("ClientId")]
        public Client? Client { get; set; }

        [NotMapped]
        public string CustomerName => Client?.FullName ?? string.Empty;

        [NotMapped]
        public string CustomerPhone => Client?.PhoneNumber ?? string.Empty;

        [Required]
        public DateTime StartTime { get; set; }

        [Required]
        public DateTime EndTime { get; set; }

        [Required]
        public int MasterId { get; set; }

        [ForeignKey("MasterId")]
        public Master? Master { get; set; }

        [Required]
        [Column(TypeName = "decimal(18,2)")]
        public decimal TotalPrice { get; set; }

        [Required]
        public StatusType Status { get; set; } = StatusType.Pending;

        public List<BookingService> BookingServices { get; set; } = new List<BookingService>();

        [StringLength(50)]
        public string? PromoCode { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public Guid LocationId { get; set; }

        [ForeignKey("LocationId")]
        public LocationSettings? Location { get; set; }

        [StringLength(500)]
        public bool? IsPaymentAuthorized { get; set; }
        public string? StripePaymentIntentId { get; set; }
        public string? StripePaymentMethodId { get; set; }
        public decimal? AuthorizedAmount { get; set; }
        public DateTime? PaymentAuthorizedAt { get; set; }
        public DateTime? PaymentCapturedAt { get; set; }
        public DateTime? PaymentCancelledAt { get; set; }

        /// <summary>UTC timestamp when the reminder email was sent (prevents duplicate reminders).</summary>
        public DateTime? ReminderEmailSentAt { get; set; }
    }

    public class BookingCreateUpdatePayload
    {
        [Required]
        public DateTime StartTime { get; set; }

        [Required]
        public DateTime EndTime { get; set; }

        [Required]
        [Range(1, int.MaxValue)]
        public int MasterId { get; set; }

        public Guid LocationId { get; set; }

        [Range(1, int.MaxValue)]
        public int? ClientId { get; set; }

        public string? CustomerName { get; set; }
        public string? CustomerEmail { get; set; }
        

        [Required(ErrorMessage = "Customer phone is required")]
        [JsonPropertyName("customerPhone")]
        public string CustomerPhone { get; set; } = string.Empty;

        [Required]
        [Range(0.01, 999999.99)]
        public decimal TotalPrice { get; set; }

        [Required]
        [MinLength(1, ErrorMessage = "Select at least one service")]
        public List<int> ServiceIds { get; set; } = new List<int>();

        [StringLength(50)]
        public string? PromoCode { get; set; }
    }

    

    public class PromoCode
    {
        public enum DiscountTypeEnum
        {
            Percentage,
            FixedAmount
        }

        public int Id { get; set; }

        [Required]
        [StringLength(50)]
        public string Code { get; set; } = string.Empty;

        public DiscountTypeEnum DiscountType { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal DiscountValue { get; set; }

        public bool IsActive { get; set; } = true;
        public int? MaxUses { get; set; }
        public int UsedCount { get; set; } = 0;

        public DateTime ValidFrom { get; set; } = DateTime.UtcNow;
        public DateTime ValidUntil { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class BookingService
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        public Guid BookingId { get; set; }

        [ForeignKey("BookingId")]
        public Booking Booking { get; set; }

        [Required]
        public int ServiceId { get; set; }

        [ForeignKey("ServiceId")]
        public Service Service { get; set; }

        [Required]
        [Column(TypeName = "decimal(18,2)")]
        public decimal Price { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class SlotRequest
    {
        [Required]
        public int MasterId { get; set; }

        [Required]
        public List<int> ServiceIds { get; set; } = new List<int>();

        [Required]
        public DateTime SelectedDate { get; set; }

        [Range(5, 120)]
        public int SlotIntervalMinutes { get; set; } = 30;

        public Guid LocationId { get; set; }
    }

    public class AvailableSlot
    {
        public DateTime StartTime { get; set; }
        public DateTime EndTime { get; set; }
        public int DurationMinutes { get; set; }
        public int MasterId { get; set; }
    }

    public class BookingPriceCalculation
    {
        public decimal TotalPrice { get; set; }
        public decimal BasePrice { get; set; }
        public decimal DiscountAmount { get; set; }
        public bool HasPromoCode { get; set; }
        public string PromoCode { get; set; }
    }

    public class ServicePriceBreakdown
    {
        public int ServiceId { get; set; }
        public string ServiceName { get; set; } = string.Empty;
        public decimal BasePrice { get; set; }
        public decimal? CustomPrice { get; set; }
        public decimal DiscountAmount { get; set; }
        public decimal PromoCodeDiscount { get; set; }
        public decimal FinalPrice { get; set; }

    }

    public class FinalPriceCalculationRequest
    {
        public int MasterId { get; set; }
        public List<int> ServiceIds { get; set; } = new();
        public DateTime AppointmentDateTime { get; set; }
        public DateTime BookingCreatedAt { get; set; }
        public string? PromoCode { get; set; }
        public Guid LocationId { get; set; }
    }

    public class FinalPriceCalculationResponse
    {
        public decimal TotalPrice { get; set; }
        public decimal BasePrice { get; set; }
        public decimal DiscountAmount { get; set; }
        public List<ServicePriceBreakdown> PriceBreakdown { get; set; } = new();
    }
}