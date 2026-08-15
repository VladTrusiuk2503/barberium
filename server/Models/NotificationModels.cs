using server.Models;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace server.Models
{
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum TimeType
    {
        Hours,
        Days
    }
public class ReminderTimeSetting
{
    [Key]
    public int Id { get; set; }
    public Guid LocationId { get; set; }
    public int Value { get; set; }
    public string Type { get; set; } = "Hours"; // Hours або Days
    public string DisplayText { get; set; } = "1 hour before";
    public DateTime UpdatedAt { get; set; }
    
    [ForeignKey("LocationId")]
    public LocationSettings? Location { get; set; }
}
    public class NotificationTimeSetting
    {
        public int Value { get; set; }
        public TimeType Type { get; set; }
        public string DisplayText { get; set; }
    }

    public class FlexibleTimeSetting
    {
        public int Value { get; set; }
        public string Type { get; set; } = "Hours";
    }

    public class NotificationSetting
    {
        public string Id { get; set; }
        public string Title { get; set; }
        public string Description { get; set; }
        public bool IsActive { get; set; }
        public bool IsEmailEnabled { get; set; }
        public string? EmailSubjectTemplate { get; set; }
        public string? EmailBodyTemplate { get; set; }
        [Required]
        public Guid LocationId { get; set; }
        [ForeignKey("LocationId")]
        [JsonIgnore]
        public LocationSettings? Location { get; set; }
        public List<ClientEmailOptOut> ClientEmailOptOuts { get; set; } = new();
    }

    public class EmailTemplateUpdateRequest
    {
        public string? EmailSubjectTemplate { get; set; }
        public string? EmailBodyTemplate { get; set; }
    }

    public class EmailTemplateDefaultsResponse
    {
        public Dictionary<string, EmailTemplateDefaultItem> Templates { get; set; } = new();
    }

    public class EmailTemplateDefaultItem
    {
        public string Subject { get; set; } = string.Empty;
        public string Body { get; set; } = string.Empty;
        public List<EmailTemplatePlaceholderDto> Placeholders { get; set; } = new();
    }

    public class EmailTemplatePlaceholderDto
    {
        public string Key { get; set; } = string.Empty;
        public string Label { get; set; } = string.Empty;
    }

    public class AllNotificationSettings
    {
        public NotificationSetting Creation { get; set; } = new NotificationSetting();
        public NotificationSetting Cancellation { get; set; } = new NotificationSetting();
        public NotificationSetting Reminder { get; set; } = new NotificationSetting();
        public NotificationSetting Completion { get; set; } = new NotificationSetting();
        public Guid LocationId { get; set; }
        public string? GoogleReviewUrl { get; set; }
        public string? LocationName { get; set; }
    }

    public class GoogleReviewUrlRequest
    {
        public string? GoogleReviewUrl { get; set; }
    }
    public class EmailOptOutRequest
    {
        public int ClientId { get; set; }
        public Guid LocationId { get; set; }
        public bool OptOut { get; set; }
    }
    public class EmailOptOutStatusResponse
    {
        public int ClientId { get; set; }
        public bool IsOptedOut { get; set; }
        public DateTime? OptOutDate { get; set; }
        public DateTime? OptInDate { get; set; }
    }
    public class ClientEmailOptOut
    {
        public int Id { get; set; }
        public int ClientId { get; set; }
        public Guid LocationId { get; set; }
        public string Email { get; set; } = string.Empty;
        public bool IsOptedOut { get; set; }
        public DateTime? OptOutDate { get; set; }
        public DateTime? OptInDate { get; set; }
        public DateTime? LastUpdated { get; set; }
    }
    public class EmailLog
    {
        [Key]
        public int Id { get; set; }
        public string MessageId { get; set; } = string.Empty;
        public string ToEmail { get; set; } = string.Empty;
        public string Subject { get; set; } = string.Empty;
        public string NotificationType { get; set; } = string.Empty;
        public int ClientId { get; set; }
        public Guid LocationId { get; set; }
        public DateTime SentAt { get; set; }
        public string Status { get; set; } = string.Empty;
        public string? ErrorMessage { get; set; }
    }
}