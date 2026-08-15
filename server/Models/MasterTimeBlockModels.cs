using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace server.Models
{
    /// <summary>
    /// One-off unavailable window for a master (leave early, doctor, personal time).
    /// Blocks online booking slots that overlap the range.
    /// </summary>
    [Table("MasterTimeBlocks")]
    public class MasterTimeBlock
    {
        public int Id { get; set; }

        [Required]
        public int MasterId { get; set; }

        [ForeignKey(nameof(MasterId))]
        public Master? Master { get; set; }

        [Required]
        public Guid LocationId { get; set; }

        [ForeignKey(nameof(LocationId))]
        public LocationSettings? Location { get; set; }

        /// <summary>UTC start of the blocked window.</summary>
        [Required]
        public DateTime StartTime { get; set; }

        /// <summary>UTC end of the blocked window.</summary>
        [Required]
        public DateTime EndTime { get; set; }

        [MaxLength(200)]
        public string? Reason { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }

    public class MasterTimeBlockCreateRequest
    {
        /// <summary>Local location datetime (or UTC with Kind=Utc).</summary>
        [Required]
        public DateTime StartTime { get; set; }

        [Required]
        public DateTime EndTime { get; set; }

        [MaxLength(200)]
        public string? Reason { get; set; }
    }
}
