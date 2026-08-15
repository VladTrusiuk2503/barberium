using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
namespace server.Models { 
    public class Holiday
    {
        public int Id { get; set; }
        [Required]
        public DateTime Date { get; set; }
        public int? MasterId { get; set; }
        public Master? Master { get; set; }
        public string? Reason { get; set; }
        [Required]
        public Guid LocationId { get; set; }
        [ForeignKey("LocationId")]
        public LocationSettings Location { get; set; }
    }
    public class UpdateHolidaysRequest
    {
        public int? MasterId { get; set; }
        public List<string> DatesToSetAsHoliday { get; set; } = new();
        public Guid LocationId { get; set; }
        public string? Reason { get; set; } 
    }
}