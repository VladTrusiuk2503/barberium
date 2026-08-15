using System.ComponentModel.DataAnnotations;

namespace server.Models;

public static class LeadInviteStatuses
{
    public const string Pending = "Pending";
    public const string Claimed = "Claimed";
    public const string Expired = "Expired";
}

public class LeadInvite
{
    public Guid Id { get; set; }

    [MaxLength(64)]
    public string Token { get; set; } = string.Empty;

    [MaxLength(200)]
    public string ShopName { get; set; } = string.Empty;

    [MaxLength(500)]
    public string Address { get; set; } = string.Empty;

    [MaxLength(100)]
    public string TimeZone { get; set; } = "America/New_York";

    public int DiscountPercent { get; set; } = 0;

    [MaxLength(20)]
    public string Status { get; set; } = LeadInviteStatuses.Pending;

    public Guid? ClaimedUserId { get; set; }

    public DateTime ExpiresAt { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? ClaimedAt { get; set; }
}

public class LeadInviteListItem
{
    public Guid Id { get; set; }
    public string ShopName { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string TimeZone { get; set; } = string.Empty;
    public int DiscountPercent { get; set; }
    public string Status { get; set; } = string.Empty;
    public string ClaimUrl { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ClaimedAt { get; set; }
}

public class LeadInviteImportResult
{
    public int Created { get; set; }
    public int Skipped { get; set; }
    public List<string> Errors { get; set; } = [];
    public List<LeadInviteListItem> Invites { get; set; } = [];
}

public class LeadInvitePublicDto
{
    public string ShopName { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string TimeZone { get; set; } = string.Empty;
    public int DiscountPercent { get; set; }
    public bool IsValid { get; set; }
    public string? Message { get; set; }
}

public class ClaimOnboardingRequest
{
    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Enter a valid email address.")]
    [MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Password is required.")]
    [MinLength(6, ErrorMessage = "Password must be at least 6 characters.")]
    [MaxLength(128)]
    public string Password { get; set; } = string.Empty;
}

public class ClaimOnboardingResponse
{
    public bool Success { get; set; }
    public string Message { get; set; } = string.Empty;
    public string? Token { get; set; }
    public string? RefreshToken { get; set; }
    public Guid? UserId { get; set; }
    public string? Username { get; set; }
    public string? Role { get; set; }
    public Guid? LocationId { get; set; }
    public string? ShopName { get; set; }
    public int DiscountPercent { get; set; }
    public DateTime? TrialEndDate { get; set; }
}
