using Microsoft.EntityFrameworkCore;
using server.Models;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;
namespace server.Models
{
    public class LoginRequest
    {
        [Required(ErrorMessage = "Username is required.")]
        public string Username { get; set; }
        [Required(ErrorMessage = "Password is required.")]
        public string Password { get; set; }
    }
    public class AuthResponse
    {
        public string Token { get; set; }
        public string Username { get; set; }
        public string Role { get; set; }
    }
    public class AuthResult
    {
        public string Token { get; set; }
        public string RefreshToken { get; set; }
        public string Username { get; set; }
        public string Role { get; set; }
    }
    public class PaymentLog
    {
        [Key]
        [Column("Id")]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }
        [Column("UserId")]
        [Required]
        public Guid UserId { get; set; }
        [Column("EventType")]
        [Required]
        [MaxLength(100)]
        public string EventType { get; set; } = string.Empty;
        [Column("Amount")]
        public decimal? Amount { get; set; }
        [Column("Currency")]
        [MaxLength(10)]
        public string Currency { get; set; } = "USD";
        [Column("Metadata")]
        public string? Metadata { get; set; }
        [Column("CreatedAt")]
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        [ForeignKey("UserId")]
        public virtual User? User { get; set; }
        public Dictionary<string, object>? GetMetadata()
        {
            if (string.IsNullOrEmpty(Metadata))
                return null;
            try
            {
                return JsonSerializer.Deserialize<Dictionary<string, object>>(Metadata);
            }
            catch
            {
                return null;
            }
        }
        public void SetMetadata(Dictionary<string, object> metadata)
        {
            Metadata = JsonSerializer.Serialize(metadata);
        }
    }

    [Table("Users")]
    public class User
    {
        [Key]
        [Column("Id")]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public Guid Id { get; set; }
        [Required]
        [MaxLength(100)]
        [Column("Username")]
        public string Username { get; set; } = string.Empty;
        [Required]
        [EmailAddress]
        [MaxLength(255)]
        [Column("Email")]
        public string Email { get; set; } = string.Empty;
        [Column("LastActivityDate")]
        public DateTime? LastActivityDate { get; set; }
        [Column("LastLoginIp")]
        [MaxLength(50)]
        public string? LastLoginIp { get; set; }
        [Column("LastUserAgent")]
        public string? LastUserAgent { get; set; }
        public void UpdateActivity(string? ip = null, string? userAgent = null)
        {
            LastActivityDate = DateTime.UtcNow;
            if (!string.IsNullOrEmpty(ip)) LastLoginIp = ip;
            if (!string.IsNullOrEmpty(userAgent)) LastUserAgent = userAgent;
        }
        [Required]
        [Column("Password")]
        public string Password { get; set; } = string.Empty;
        [MaxLength(20)]
        [Column("Role")]
        public string Role { get; set; } = "Admin";
        [Column("RefreshToken")]
        public string? RefreshToken { get; set; }
        [Column("RefreshTokenExpiryTime")]
        public DateTime? RefreshTokenExpiryTime { get; set; }
        [MaxLength(20)]
        [Column("SubscriptionStatus")]
        public string SubscriptionStatus { get; set; } = "trial";
        [Column("TrialStartedAt")]
        public DateTime? TrialStartedAt { get; set; }
        [Column("TrialEndDate")]
        public DateTime TrialEndDate { get; set; }
        [Column("TrialExtended")]
        public bool TrialExtended { get; set; } = false;
        [Column("TrialExtendedDays")]
        public int TrialExtendedDays { get; set; } = 0;
        [MaxLength(255)]
        [Column("PaddleSubscriptionId")]
        public string? PaddleSubscriptionId { get; set; }
        [MaxLength(255)]
        [Column("PaddleCustomerId")]
        public string? PaddleCustomerId { get; set; }
        [Column("FailedPaymentAttempts")]
        public int FailedPaymentAttempts { get; set; } = 0;
        [Column("LastPaymentAttempt")]
        public DateTime? LastPaymentAttempt { get; set; }
        [Column("CreatedAt")]
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        [Column("UpdatedAt")]
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
        [MaxLength(50)]
        [Column("PaddleStatus")]
        public string? PaddleStatus { get; set; }
        [Column("SubscriptionStartedAt")]
        public DateTime? SubscriptionStartedAt { get; set; }
        [Column("SubscriptionEndsAt")]
        public DateTime? SubscriptionEndsAt { get; set; }
        [Column("NextBillingDate")]
        public DateTime? NextBillingDate { get; set; }
        [Column("SubscriptionCanceledAt")]
        public DateTime? SubscriptionCanceledAt { get; set; }
        [Column("SubscriptionPausedAt")]
        public DateTime? SubscriptionPausedAt { get; set; }
        [Column("PasswordResetToken")]
        public string? PasswordResetToken { get; set; }

        [Column("PasswordResetTokenExpiry")]
        public DateTime? PasswordResetTokenExpiry { get; set; }
        [Column("TestLocationSlots")]
        public int TestLocationSlots { get; set; } = 0;
        [Column("PurchasedLocationSlots")]
        public int PurchasedLocationSlots { get; set; } = 0;
        /// <summary>
        /// Lifetime subscription discount from a claim invite (0–100). Applied at Paddle checkout.
        /// </summary>
        [Column("SubscriptionDiscountPercent")]
        public int SubscriptionDiscountPercent { get; set; } = 0;
        [MaxLength(100)]
        [Column("BookingSlug")]
        public string? BookingSlug { get; set; }
        [MaxLength(7)]
        [Column("BookingButtonColor")]
        public string? BookingButtonColor { get; set; }
        [MaxLength(20)]
        [Column("BookingFont")]
        public string? BookingFont { get; set; }
        public virtual ICollection<UserLocation> UserLocations { get; set; } = new List<UserLocation>();
        public virtual ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
        public virtual ICollection<PaymentLog> PaymentLogs { get; set; } = new List<PaymentLog>();
        public void StartTrial(int trialDays = 14)
        {
            SubscriptionStatus = "trial";
            TrialStartedAt = DateTime.UtcNow;
            TrialEndDate = DateTime.UtcNow.AddDays(trialDays);
            TrialExtended = false;
            TrialExtendedDays = 0;
            UpdatedAt = DateTime.UtcNow;
        }
        public bool IsInTrialPeriod()
        {
            if (SubscriptionStatus != "trial")
                return false;
            if (TrialEndDate == default)
            {
                StartTrial(14);
            }
            return TrialEndDate > DateTime.UtcNow;
        }
        public bool ExtendTrial(int additionalDays = 7)
        {
            if (!IsInTrialPeriod() || TrialExtended)
                return false;
            TrialEndDate = TrialEndDate.AddDays(additionalDays);
            TrialExtended = true;
            TrialExtendedDays = additionalDays;
            UpdatedAt = DateTime.UtcNow;
            return true;
        }
        public int GetTrialDaysLeft()
        {
            if (!IsInTrialPeriod())
                return 0;
            var daysLeft = (int)(TrialEndDate - DateTime.UtcNow).TotalDays;
            return Math.Max(0, daysLeft);
        }
        public int GetTrialDaysUsed()
        {
            if (!TrialStartedAt.HasValue || !IsInTrialPeriod())
                return 0;
            var daysUsed = (int)(DateTime.UtcNow - TrialStartedAt.Value).TotalDays;
            return Math.Max(0, daysUsed);
        }
        public bool HasActiveSubscription()
        {
            return SubscriptionStatus == "active" ||
                   (SubscriptionStatus == "trial" && IsInTrialPeriod());
        }
        public bool UpdateTrialStatus()
        {
            if (SubscriptionStatus == "trial" && !IsInTrialPeriod())
            {
                SubscriptionStatus = "expired";
                UpdatedAt = DateTime.UtcNow;
                return true;
            }
            return false;
        }
        public void EndTrialEarly()
        {
            if (SubscriptionStatus != "trial")
                return;
            TrialEndDate = DateTime.UtcNow;
            UpdatedAt = DateTime.UtcNow;
        }
        public void ActivateFromTrial()
        {
            if (SubscriptionStatus == "trial")
                EndTrialEarly();
            SubscriptionStatus = "active";
            UpdatedAt = DateTime.UtcNow;
        }
    }
    public class UserLocation
    {
        public int Id { get; set; }
        [ForeignKey("User")]
        public Guid UserId { get; set; }
        public User User { get; set; }
        [ForeignKey("Location")]
        public Guid LocationId { get; set; }
        public LocationSettings Location { get; set; }
        public bool IsDefault { get; set; }
    }
    public enum UserLocationRole
    {
        Owner,
        Admin
    }
    public class RefreshToken
    {
        public int Id { get; set; }
        public string Token { get; set; }
        public Guid UserId { get; set; }
        public DateTime ExpiryDate { get; set; }
        public bool IsRevoked { get; set; }
        public User User { get; set; }
    }
    public class RegisterRequest
    {
        [Required(ErrorMessage = "Username is required.")]
        [EmailAddress(ErrorMessage = "Username must be a valid email.")]
        public string Username { get; set; }
        [Required(ErrorMessage = "Password is required.")]
        [MinLength(6, ErrorMessage = "Password must be at least 6 characters.")]
        public string Password { get; set; }
        [Required(ErrorMessage = "Shop name is required.")]
        [MaxLength(100)]
        public string ShopName { get; set; }
        [Required(ErrorMessage = "Address is required.")]
        [MaxLength(255)]
        public string Address { get; set; }
    }
    public class RegisterResponse
    {
        public bool Success { get; set; }
        public string Message { get; set; }
        public string? Token { get; set; }
        public string? RefreshToken { get; set; }
        public string? Username { get; set; }
        public string? Role { get; set; }
    }
    public class RegisterFormRequest
    {
        [Required(ErrorMessage = "Username is required.")]
        [EmailAddress(ErrorMessage = "Username must be a valid email.")]
        public string Username { get; set; }
        [Required(ErrorMessage = "Password is required.")]
        [MinLength(6, ErrorMessage = "Password must be at least 6 characters.")]

        public string Password { get; set; }
        [Required(ErrorMessage = "Shop name is required.")]
        [MaxLength(100)]
        public string ShopName { get; set; }
        [Required(ErrorMessage = "Address is required.")]
        [MaxLength(255)]
        public string Address { get; set; }

        [MaxLength(100)]
        public string? TimeZone { get; set; }

        public IFormFile? Avatar { get; set; }
    }
    public class ForgotPasswordRequest
    {
        [Required(ErrorMessage = "Email or username is required.")]
        public string Email { get; set; } = string.Empty;
    }

    public class ResetPasswordRequest
    {
        [Required(ErrorMessage = "Token is required.")]
        public string Token { get; set; } = string.Empty;

        [Required(ErrorMessage = "New password is required.")]
        [MinLength(6, ErrorMessage = "Password must be at least 6 characters.")]
        public string NewPassword { get; set; } = string.Empty;

        [Required(ErrorMessage = "Confirm password is required.")]
        [Compare("NewPassword", ErrorMessage = "Passwords do not match.")]
        public string ConfirmPassword { get; set; } = string.Empty;
    }

    public class PasswordResetResponse
    {
        public bool Success { get; set; }
        public string Message { get; set; } = string.Empty;
    }
}
