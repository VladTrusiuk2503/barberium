using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;

namespace server.Controllers;

[Route("api/claim")]
[ApiController]
public class ClaimController : ControllerBase
{
    private static readonly Regex EmailRegex = new(
        @"^[^@\s]+@[^@\s]+\.[^@\s]+$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private readonly ApplicationDbContext _context;
    private readonly IAuthService _authService;
    private readonly ISlugService _slugService;
    private readonly ITimeZoneHelper _timeZoneHelper;
    private readonly IPaymentLogService _paymentLogService;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;

    public ClaimController(
        ApplicationDbContext context,
        IAuthService authService,
        ISlugService slugService,
        ITimeZoneHelper timeZoneHelper,
        IPaymentLogService paymentLogService,
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        _context = context;
        _authService = authService;
        _slugService = slugService;
        _timeZoneHelper = timeZoneHelper;
        _paymentLogService = paymentLogService;
        _configuration = configuration;
        _environment = environment;
    }

    /// <summary>
    /// Public lookup for a lead invite token (used by /claim/:token page).
    /// </summary>
    [HttpGet("{token}")]
    [AllowAnonymous]
    public async Task<ActionResult<LeadInvitePublicDto>> GetInvite(string token)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 64)
            return NotFound(new LeadInvitePublicDto { IsValid = false, Message = "Invite not found." });

        var invite = await _context.LeadInvites.AsNoTracking()
            .FirstOrDefaultAsync(i => i.Token == token.Trim());

        if (invite == null)
            return NotFound(new LeadInvitePublicDto { IsValid = false, Message = "Invite not found." });

        if (invite.Status == LeadInviteStatuses.Claimed)
        {
            return Ok(ToPublicDto(invite, false, "This invite was already claimed."));
        }

        if (invite.Status != LeadInviteStatuses.Pending || invite.ExpiresAt < DateTime.UtcNow)
        {
            return Ok(ToPublicDto(invite, false, "This invite has expired."));
        }

        return Ok(ToPublicDto(invite, true));
    }

    /// <summary>
    /// Claim a lead invite: create Admin user + first location from invite data, apply discount, mark invite claimed.
    /// </summary>
    [HttpPost("{token}")]
    [AllowAnonymous]
    [EnableRateLimiting("claim")]
    public async Task<ActionResult<ClaimOnboardingResponse>> ClaimInvite(
        string token,
        [FromBody] ClaimOnboardingRequest request)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 64)
        {
            return NotFound(new ClaimOnboardingResponse
            {
                Success = false,
                Message = "Invite not found."
            });
        }

        if (!ModelState.IsValid)
        {
            var firstError = ModelState.Values
                .SelectMany(v => v.Errors)
                .Select(e => e.ErrorMessage)
                .FirstOrDefault(m => !string.IsNullOrWhiteSpace(m))
                ?? "Invalid request.";
            return BadRequest(new ClaimOnboardingResponse { Success = false, Message = firstError });
        }

        var email = request.Email.Trim();
        if (!EmailRegex.IsMatch(email))
        {
            return BadRequest(new ClaimOnboardingResponse
            {
                Success = false,
                Message = "Enter a valid email address."
            });
        }

        if (string.IsNullOrEmpty(request.Password) || request.Password.Length < 6)
        {
            return BadRequest(new ClaimOnboardingResponse
            {
                Success = false,
                Message = "Password must be at least 6 characters."
            });
        }

        var emailLower = email.ToLowerInvariant();
        var now = DateTime.UtcNow;

        await using var transaction = await _context.Database.BeginTransactionAsync();
        try
        {
            var invite = await _context.LeadInvites
                .FirstOrDefaultAsync(i => i.Token == token.Trim());

            if (invite == null)
            {
                return NotFound(new ClaimOnboardingResponse
                {
                    Success = false,
                    Message = "Invite not found."
                });
            }

            if (invite.Status == LeadInviteStatuses.Claimed)
            {
                return Conflict(new ClaimOnboardingResponse
                {
                    Success = false,
                    Message = "This invite was already claimed."
                });
            }

            if (invite.Status != LeadInviteStatuses.Pending || invite.ExpiresAt < now)
            {
                return BadRequest(new ClaimOnboardingResponse
                {
                    Success = false,
                    Message = "This invite has expired."
                });
            }

            var emailTaken = await _context.Users.AnyAsync(u =>
                u.Username.ToLower() == emailLower ||
                (u.Email != null && u.Email.ToLower() == emailLower));

            if (emailTaken)
            {
                return Conflict(new ClaimOnboardingResponse
                {
                    Success = false,
                    Message = "A user with this email already exists."
                });
            }

            var timeZone = string.IsNullOrWhiteSpace(invite.TimeZone)
                ? "America/New_York"
                : invite.TimeZone.Trim();
            if (!_timeZoneHelper.IsValidTimeZone(timeZone))
                timeZone = "America/New_York";

            var discountPercent = Math.Clamp(invite.DiscountPercent, 0, 100);

            var newUser = new User
            {
                Id = Guid.NewGuid(),
                Username = email,
                Email = email,
                Role = "Admin",
                Password = PasswordHasher.HashPassword(request.Password),
                CreatedAt = now,
                UpdatedAt = now,
                SubscriptionStatus = "trial",
                TrialStartedAt = now,
                TrialEndDate = now.AddDays(14),
                TrialExtended = false,
                TrialExtendedDays = 0,
                FailedPaymentAttempts = 0,
                SubscriptionDiscountPercent = discountPercent
            };

            _context.Users.Add(newUser);
            await _context.SaveChangesAsync();

            var businessSlug = await _slugService.GenerateUniqueBusinessSlugAsync(invite.ShopName);
            newUser.BookingSlug = businessSlug;

            var locationSlug = await _slugService.GenerateUniqueSlugAsync(invite.ShopName);
            var location = new LocationSettings
            {
                Name = invite.ShopName,
                Address = invite.Address,
                OwnerId = newUser.Id,
                Status = LocationStatus.Active,
                Slug = locationSlug,
                TimeZone = timeZone,
                BufferTime = 10
            };

            _context.LocationSettings.Add(location);
            await _context.SaveChangesAsync();

            _context.UserLocations.Add(new UserLocation
            {
                UserId = newUser.Id,
                LocationId = location.Id,
                IsDefault = true
            });

            await CreateDefaultScheduleForLocation(location.Id);

            var claimedRows = await _context.LeadInvites
                .Where(i =>
                    i.Id == invite.Id &&
                    i.Status == LeadInviteStatuses.Pending &&
                    i.ExpiresAt >= now)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(i => i.Status, LeadInviteStatuses.Claimed)
                    .SetProperty(i => i.ClaimedUserId, newUser.Id)
                    .SetProperty(i => i.ClaimedAt, now));

            if (claimedRows != 1)
            {
                await transaction.RollbackAsync();
                return Conflict(new ClaimOnboardingResponse
                {
                    Success = false,
                    Message = "This invite was already claimed."
                });
            }

            var refreshToken = _authService.GenerateRefreshToken();
            newUser.RefreshToken = refreshToken;
            newUser.RefreshTokenExpiryTime = now.AddDays(
                int.Parse(_configuration["Jwt:RefreshTokenLifetimeDays"] ?? "7"));

            await _context.SaveChangesAsync();

            var accessToken = _authService.GenerateJwtToken(newUser, location.Id);

            await transaction.CommitAsync();

            await _paymentLogService.LogPaymentEventAsync(newUser.Id, "trial.started", new
            {
                days = 14,
                trialEndDate = newUser.TrialEndDate,
                source = "claim",
                discountPercent
            });

            SetRefreshTokenCookie(refreshToken);

            return Ok(new ClaimOnboardingResponse
            {
                Success = true,
                Message = "Account created successfully.",
                Token = accessToken,
                RefreshToken = refreshToken,
                UserId = newUser.Id,
                Username = newUser.Username,
                Role = newUser.Role,
                LocationId = location.Id,
                ShopName = location.Name,
                DiscountPercent = discountPercent,
                TrialEndDate = newUser.TrialEndDate
            });
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            Console.WriteLine($"=== CLAIM ONBOARDING ERROR === {ex.Message}");
            return StatusCode(500, new ClaimOnboardingResponse
            {
                Success = false,
                Message = "Could not complete claim. Please try again."
            });
        }
    }

    private static LeadInvitePublicDto ToPublicDto(LeadInvite invite, bool isValid, string? message = null) =>
        new()
        {
            ShopName = invite.ShopName,
            Address = invite.Address,
            TimeZone = invite.TimeZone,
            DiscountPercent = invite.DiscountPercent,
            IsValid = isValid,
            Message = message
        };

    private async Task CreateDefaultScheduleForLocation(Guid locationId)
    {
        var days = new[] { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" };
        var schedules = new List<DaySchedule>();

        foreach (var day in days)
        {
            var daySchedule = new DaySchedule
            {
                Day = day,
                LocationSettingsId = locationId,
                IsWorking = !(day == "Saturday" || day == "Sunday")
            };

            if (daySchedule.IsWorking)
            {
                daySchedule.Slots = new List<TimeSlot>
                {
                    new TimeSlot
                    {
                        StartTime = "09:00",
                        EndTime = "18:00"
                    }
                };
            }

            schedules.Add(daySchedule);
        }

        _context.DaySchedules.AddRange(schedules);
        await _context.SaveChangesAsync();
    }

    private void SetRefreshTokenCookie(string refreshToken)
    {
        var refreshLifetime = int.Parse(_configuration["Jwt:RefreshTokenLifetimeDays"] ?? "7");
        Response.Cookies.Append("RefreshToken", refreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = !_environment.IsDevelopment(),
            SameSite = SameSiteMode.Lax,
            Expires = DateTime.UtcNow.AddDays(refreshLifetime),
            Path = "/"
        });
    }
}
