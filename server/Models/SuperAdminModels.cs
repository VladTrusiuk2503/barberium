using System.ComponentModel.DataAnnotations;

namespace server.Models;

public class ImpersonateRequest
{
    public Guid? UserId { get; set; }
    public string? Username { get; set; }
    public string? Email { get; set; }
}

public class SuperAdminUserListItem
{
    public Guid Id { get; set; }
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string SubscriptionStatus { get; set; } = string.Empty;
    public DateTime? TrialEndDate { get; set; }
    public int LocationCount { get; set; }
    public DateTime? LastActivityDate { get; set; }
}
