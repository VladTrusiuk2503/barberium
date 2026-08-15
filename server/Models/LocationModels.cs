using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
namespace server.Models
{
    public class TimeSlot
    {
        public int Id { get; set; } 
        [Required]
        [Column("starttime")]
        [RegularExpression(@"^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$", ErrorMessage = "Invalid time format (HH:mm)")]
        public string StartTime { get; set; } 
        [Required]
        [Column("endtime")]
        [RegularExpression(@"^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$", ErrorMessage = "Invalid time format (HH:mm)")]
        public string EndTime { get; set; }   
        public int DayScheduleId { get; set; } 
        public DaySchedule DaySchedule { get; set; } 
    }
    public class DaySchedule
    {
        public int Id { get; set; }
        public string Day { get; set; } 
        public bool IsWorking { get; set; } = true; 
        public List<TimeSlot> Slots { get; set; } = new List<TimeSlot>(); 
        public Guid LocationSettingsId { get; set; } 
        public LocationSettings LocationSettings { get; set; } 
    }
    public class LocationSettings
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
        public string Address { get; set; }
        public string? LogoUrl { get; set; }
        public LocationStatus Status { get; set; }
        public Guid? OwnerId { get; set; }
        public string Slug { get; set; } = string.Empty;
        public User? Owner { get; set; }
        public string? ApiKey { get; set; }
        public DateTime? ApiKeyGeneratedAt { get; set; }
        public ICollection<UserLocation> UserLocations { get; set; } = new List<UserLocation>();
        public List<DaySchedule> Schedule { get; set; } = new List<DaySchedule>();
        public ICollection<Booking> Bookings { get; set; } = new List<Booking>();
        public string TimeZone { get; set; } = "UTC";
        public int BufferTime { get; set; } = 10;
        public string? Phone { get; set; }
        public string? Email { get; set; }
        public string? GoogleReviewUrl { get; set; }
    }
    public class GenerateApiKeyRequest
    {
        public Guid LocationId { get; set; }
        public bool Regenerate { get; set; } = false;
    }
    public class ApiKeyResponse
    {
        public Guid LocationId { get; set; }
        public string ApiKey { get; set; } = string.Empty;
        public DateTime GeneratedAt { get; set; }
        public string Message { get; set; } = string.Empty;
    }
    public class UpdatePasswordRequest
    {
        [Required]
        [DataType(DataType.Password)]
        public string CurrentPassword { get; set; }
        [Required]
        [DataType(DataType.Password)]
        [MinLength(6)]
        public string NewPassword { get; set; }
    }

    public class UpdateLocationBookingContactRequest
    {
        [MaxLength(50)]
        public string? Phone { get; set; }

        [MaxLength(100)]
        [EmailAddress]
        public string? Email { get; set; }
    }

    public class UpdateLocationBasicSettingsRequest
    {
        [Required]
        [MaxLength(100)]
        public string Name { get; set; } = string.Empty;

        [Required]
        [MaxLength(255)]
        public string Address { get; set; } = string.Empty;

        [Range(0, 120)]
        public int BufferTime { get; set; } = 10;
    }
    public class CreateLocationRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; }
    
    [Required]
    [MaxLength(255)]
    public string Address { get; set; }
    
    [MaxLength(100)]
    public string? TimeZone { get; set; }
    
    [MaxLength(50)]
    [Phone]
    public string? Phone { get; set; }
    
    [MaxLength(100)]
    [EmailAddress]
    public string? Email { get; set; }
}
    public enum LocationStatus
    {
        Active,
        Inactive
    }

    public class LocationListItem
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
        public string Address { get; set; }
        public LocationStatus Status { get; set; }
        public string? LogoUrl { get; set; }
        public bool IsDefault { get; set; }
    }
    public class DeletionCheckResult
    {
        public bool CanDelete { get; set; }
        public bool HasFutureBookings { get; set; }
        public bool HasHistoricalBookings { get; set; }
        public string? Reason { get; set; }
    }
    public class LocationCreationResult
    {
        public bool CanCreate { get; set; }
        public string Message { get; set; } = string.Empty;
        public bool NeedsSubscription { get; set; }
        public bool NeedsUpgrade { get; set; }
        public int CurrentCount { get; set; }
        public int Limit { get; set; }
        public int Remaining { get; set; }
    }
    public class UserLocationsInfo
    {
        public Guid UserId { get; set; }
        public int CurrentLocationsCount { get; set; }
        public int LocationLimit { get; set; }
        public bool CanCreateNewLocation { get; set; }
        public int RemainingLocations { get; set; }
        public string SubscriptionStatus { get; set; } = string.Empty;
        public string Message { get; set; } = string.Empty;
    }
    public class DeletionRequest
    {
        public Guid LocationId { get; set; }
        public string LocationName { get; set; } = string.Empty;
        public string UserEmail { get; set; } = string.Empty;
        public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    }
    public class DeletionRequestResponse
    {
        public string Message { get; set; } = string.Empty;
        public bool RequestSent { get; set; }
        public string SupportEmail { get; set; } = "support@barberium.app";
    }
    public class UpdateScheduleDTO
    {
        public string Day { get; set; } = string.Empty;
        public bool IsWorking { get; set; }
        public List<TimeSlotDTO> Slots { get; set; } = new List<TimeSlotDTO>();
    }

    public class TimeSlotDTO
    {
        public string StartTime { get; set; } = string.Empty;
        public string EndTime { get; set; } = string.Empty;
    }
}