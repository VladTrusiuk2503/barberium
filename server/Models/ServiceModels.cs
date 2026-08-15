using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;
namespace server.Models {
    public class Service
    {
        public int Id { get; set; }
        [Required]
        [MaxLength(100)]
        public string Name { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        [Required]
        public decimal Price { get; set; }
        [Required]
        public int DurationMinutes { get; set; }
        public List<ServiceDiscount> ServiceDiscounts { get; set; } = new List<ServiceDiscount>();
        public bool IsActive { get; set; } = true;
        public List<ServiceMaster> ServiceMasters { get; set; } = new List<ServiceMaster>();
        public List<BookingService> BookingServices { get; set; } = new List<BookingService>();
        [JsonIgnore]
        public List<int> MasterIds => ServiceMasters?.Select(sm => sm.MasterId).ToList() ?? new List<int>();
        public DateTime? CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }
        [NotMapped]
        public string? DiscountDisplayLabel { get; set; }
        public Guid LocationId { get; set; }
        [ForeignKey("LocationId")]
        public LocationSettings? Location { get; set; }
    }
    public class ServiceDiscount
    {
        public int ServiceId { get; set; }
        public Service Service { get; set; }
        public int DiscountId { get; set; }
        public Discount Discount { get; set; }
        public DateTime? CreatedAt { get; set; } = DateTime.UtcNow;
    }
    public class ServiceMaster
    {
        public int ServiceId { get; set; }
        public Service Service { get; set; }
        public int MasterId { get; set; }
        public Master Master { get; set; }
    }
    public class ServiceCreateUpdateModel
    {
        [Required]
        public string Name { get; set; }
        public string Description { get; set; }
        public decimal Price { get; set; }
        public int DurationMinutes { get; set; }
        public bool IsActive { get; set; }
        public List<int> DiscountIds { get; set; } = new List<int>();
        public List<int> MasterIds { get; set; } = new List<int>();
        public Guid LocationId { get; set; } 
    }
}