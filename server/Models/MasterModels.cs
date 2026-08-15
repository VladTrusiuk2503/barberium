using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
namespace server.Models
{
    public class WorkingTimeSlot
    {
        public int Id { get; set; }
        public string StartTime { get; set; } = "09:00";
        public string EndTime { get; set; } = "18:00";
    }
    public class WorkingDay
    {
        public int Id { get; set; }
        public int Day { get; set; }
        public string? DayName { get; set; }
        public bool IsWorking { get; set; } = true;
        public List<WorkingTimeSlot> Slots { get; set; } = new List<WorkingTimeSlot>();
    }
    [Table("MasterServicePricing")]
    public class MasterServicePricing
    {
        public int Id { get; set; }
        public int ServiceId { get; set; }
        public decimal? CustomPrice { get; set; }
    }
    public class Master
    {
        public int Id { get; set; }
        [Required]
        [MaxLength(100)]
        public string Name { get; set; } = string.Empty;
        public string AvatarUrl { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
        public string QrIdentifier { get; set; } = string.Empty;
        public string QrCodeUrl { get; set; } = string.Empty;
        public List<WorkingDay> WorkSchedule { get; set; } = new List<WorkingDay>();
        public List<MasterServicePricing> MasterServicePricings { get; set; } = new List<MasterServicePricing>();
        [JsonIgnore]
        public List<ServiceMaster> ServiceMasters { get; set; } = new List<ServiceMaster>();
        public Guid LocationId { get; set; }
        [ForeignKey("LocationId")]
        public LocationSettings? Location { get; set; }
        public string RefreshToken { get; set; } = string.Empty;
        public DateTime? RefreshTokenExpiryTime { get; set; }
        public string? MagicLoginToken { get; set; }
        public DateTime? MagicLoginTokenExpiry { get; set; }
        /// <summary>BCrypt hash of optional 4–6 digit device PIN for PWA re-login.</summary>
        public string? PinHash { get; set; }
    }

    public class MasterPushSubscription
    {
        public int Id { get; set; }
        public int MasterId { get; set; }
        [ForeignKey(nameof(MasterId))]
        public Master? Master { get; set; }
        [Required]
        [MaxLength(2048)]
        public string Endpoint { get; set; } = string.Empty;
        [Required]
        [MaxLength(512)]
        public string P256dh { get; set; } = string.Empty;
        [Required]
        [MaxLength(512)]
        public string Auth { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? LastUsedAt { get; set; }
    }
    public class MasterCreateUpdateModel
    {
        [Required]
        public string Name { get; set; } = string.Empty;
        public string AvatarUrl { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
        public List<WorkingDay> WorkSchedule { get; set; } = new List<WorkingDay>();
        public List<MasterServicePricing> ServicePricing { get; set; } = new List<MasterServicePricing>();
        public Guid LocationId { get; set; }
    }
    public class MasterDto
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? AvatarUrl { get; set; }
        public bool IsActive { get; set; }
        public string QrCodeUrl { get; set; } = string.Empty;
        public string QrIdentifier { get; set; } = string.Empty;
        public Guid LocationId { get; set; }
    }
    public class MasterWithPrices
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? AvatarUrl { get; set; }
        public bool IsActive { get; set; }
        public decimal TotalPrice { get; set; }
        public decimal BasePrice { get; set; }
        public decimal DiscountAmount { get; set; }
        public decimal PrepaymentAmount { get; set; }
        public decimal AmountToPayNow { get; set; }
        public decimal RemainingAmount { get; set; }
        public bool HasPromoCode { get; set; }
        public string? PromoCode { get; set; }
        public List<ServicePriceBreakdown> PriceBreakdown { get; set; } = new();
        public List<int> ServiceIds { get; set; } = new();
        public List<WorkingDay>? WorkSchedule { get; set; }
        public List<MasterServicePricing>? MasterServicePricings { get; set; }
        public List<ServiceMaster>? ServiceMasters { get; set; }
    }
    public class MasterRequest
    {
        public List<int> ServiceIds { get; set; } = new();
        public string PromoCode { get; set; } = string.Empty;
        public Guid LocationId { get; set; }
    }
}