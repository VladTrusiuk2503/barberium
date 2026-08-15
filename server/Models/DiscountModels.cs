using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace server.Models
{
    public enum DiscountType
    {
        GeneralDiscount = 1,
        PromoCode = 2
    }

    public enum DiscountValueType
    {
        Percentage = 1
    }

    public class Discount
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(200)]
        public string Name { get; set; }

        [Required]
        public DiscountType Type { get; set; }

        [MaxLength(50)]
        public string? PromoCode { get; set; }

        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }

        public bool IsActive { get; set; } = true;

        public Guid LocationId { get; set; }

        [ForeignKey("LocationId")]
        public LocationSettings Location { get; set; }

        public PromotionDetails PromotionDetails { get; set; }
    }

    public class PromotionDetails
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public int DiscountId { get; set; }

        [ForeignKey("DiscountId")]
        public Discount Discount { get; set; }

        [Required]
        public DiscountType Type { get; set; }

        [Required]
        [MaxLength(200)]
        public string Name { get; set; }

        [MaxLength(50)]
        public string? PromoCode { get; set; }

        [Required]
        public DiscountValueType ValueType { get; set; }

        [Required]
        [Column(TypeName = "decimal(18,2)")]
        [Range(0.01, double.MaxValue, ErrorMessage = "The discount value must be greater than 0")]
        public decimal Value { get; set; }

        public bool AppliesToAllServices { get; set; } = true;

        public string ApplicableServiceIdsJson { get; set; } = "[]";

        [NotMapped]
        public List<int> ApplicableServiceIds
        {
            get => System.Text.Json.JsonSerializer.Deserialize<List<int>>(ApplicableServiceIdsJson ?? "[]");
            set => ApplicableServiceIdsJson = System.Text.Json.JsonSerializer.Serialize(value ?? new List<int>());
        }

        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }

        public Guid LocationId { get; set; }

        [ForeignKey("LocationId")]
        public LocationSettings Location { get; set; }
    }

    public class DiscountCreateUpdateModel
    {
        [Required]
        public DiscountType Type { get; set; }

        [Required(ErrorMessage = "Name is required")]
        [MaxLength(200, ErrorMessage = "Name cannot exceed 200 characters")]
        public string Name { get; set; }

        public bool? IsActive { get; set; } = true;

        public DiscountValueType? ValueType { get; set; }

        [Range(0.01, double.MaxValue, ErrorMessage = "The discount value must be greater than 0")]
        public decimal? Value { get; set; }

        [StringLength(50)]
        public string? PromoCode { get; set; }

        public bool? AppliesToAllServices { get; set; }

        public List<int> ApplicableServiceIds { get; set; } = new List<int>();

        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }
    }
}