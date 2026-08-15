using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;
using System.Security.Claims;
using System.Text.RegularExpressions;
using System.Text.Json;
using Microsoft.AspNetCore.RateLimiting;

namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly IAuthService _authService;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _environment;
        private readonly IPaymentLogService _paymentLogService;
        private readonly ISlugService _slugService;
        private readonly ApplicationDbContext _context;
        private readonly IUploadsPathProvider _uploads;
        private readonly ITimeZoneHelper _timeZoneHelper;

        public AuthController(
            IAuthService authService,
            IConfiguration configuration,
            IWebHostEnvironment environment,
            ApplicationDbContext context,
            IPaymentLogService paymentLogService,
            ISlugService slugService,
            IUploadsPathProvider uploads,
            ITimeZoneHelper timeZoneHelper)
        {
            _authService = authService;
            _configuration = configuration;
            _context = context;
            _environment = environment;
            _paymentLogService = paymentLogService;
            _slugService = slugService;
            _uploads = uploads;
            _timeZoneHelper = timeZoneHelper;
        }

        [HttpPost("login")]
        public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest request)
        {
            try
            {
                var authResult = await _authService.LoginAsync(request);
                var user = await _context.Users.FirstOrDefaultAsync(u => u.Username == request.Username);

                if (user != null)
                {
                    user.UpdateActivity(
                        HttpContext.Connection.RemoteIpAddress?.ToString(),
                        Request.Headers["User-Agent"].ToString()
                    );
                    await _context.SaveChangesAsync();
                }

                SetInfiniteSessionCookie(authResult.RefreshToken);

                return Ok(new AuthResponse
                {
                    Token = authResult.Token,
                    Username = authResult.Username,
                    Role = authResult.Role
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPost("refresh")]
        public async Task<ActionResult<AuthResponse>> RefreshToken()
        {
            var refreshToken = Request.Cookies["RefreshToken"];
            if (string.IsNullOrEmpty(refreshToken))
            {
                return Unauthorized(new { message = "No refresh token" });
            }

            try
            {
                var authResult = await _authService.RefreshTokenAsync(refreshToken);
                SetInfiniteSessionCookie(authResult.RefreshToken);

                return Ok(new AuthResponse
                {
                    Token = authResult.Token,
                    Username = authResult.Username,
                    Role = authResult.Role
                });
            }
            catch (UnauthorizedAccessException)
            {
                RemoveRefreshTokenCookie();
                return Unauthorized(new { message = "Session expired" });
            }
        }

        private void SetInfiniteSessionCookie(string refreshToken)
        {
            var cookieOptions = new CookieOptions
            {
                HttpOnly = true,
                Secure = !_environment.IsDevelopment(),
                SameSite = SameSiteMode.Lax,
                Expires = DateTime.UtcNow.AddYears(10),
                Path = "/"
            };

            Response.Cookies.Append("RefreshToken", refreshToken, cookieOptions);
        }

        [HttpGet("me")]
        [Authorize]
        public IActionResult GetCurrentUser()
        {
            var username = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            var role = User.FindFirst(ClaimTypes.Role)?.Value;

            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(role))
            {
                return Unauthorized(new { message = "Token is valid, but user claims are missing." });
            }

            return Ok(new
            {
                message = "Token is valid",
                username = username,
                role = role
            });
        }

        [HttpPost("logout")]
        public IActionResult Logout()
        {
            RemoveRefreshTokenCookie();
            return Ok(new { message = "Logged out successfully." });
        }

        [HttpGet("check-email")]
        [EnableRateLimiting("check-email")]
        public async Task<IActionResult> CheckEmailAvailability([FromQuery] string email)
        {
            if (string.IsNullOrWhiteSpace(email))
            {
                return BadRequest(new { available = false, message = "Email is required" });
            }

            var normalizedEmail = email.Trim();

            if (!Regex.IsMatch(normalizedEmail, @"^[^@\s]+@[^@\s]+\.[^@\s]+$"))
            {
                return Ok(new { available = false, message = "Please enter a valid email address" });
            }

            var emailLower = normalizedEmail.ToLowerInvariant();
            var exists = await _context.Users.AnyAsync(u =>
                u.Username.ToLower() == emailLower ||
                (u.Email != null && u.Email.ToLower() == emailLower));

            if (exists)
            {
                return Ok(new { available = false, message = "This email is already registered" });
            }

            return Ok(new { available = true });
        }

        [HttpPost("register")]
        public async Task<ActionResult<RegisterResponse>> Register([FromForm] RegisterFormRequest request)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                Console.WriteLine("=== REGISTER START ===");
                Console.WriteLine($"Username: {request.Username}");
                Console.WriteLine($"ShopName: {request.ShopName}");
                Console.WriteLine($"Address: {request.Address}");
                Console.WriteLine($"Avatar exists: {request.Avatar != null}");

                var existingUser = await _context.Users
                    .FirstOrDefaultAsync(u => u.Username == request.Username || u.Email == request.Username);

                if (existingUser != null)
                {
                    return BadRequest(new
                    {
                        success = false,
                        message = "A user with this username or email already exists."
                    });
                }

                var newUser = new User
                {
                    Id = Guid.NewGuid(),
                    Username = request.Username,
                    Email = request.Username,
                    Role = "Admin",
                    Password = PasswordHasher.HashPassword(request.Password),
                    CreatedAt = DateTime.UtcNow,
                    SubscriptionStatus = "trial",
                    TrialStartedAt = DateTime.UtcNow,
                    TrialEndDate = DateTime.UtcNow.AddDays(14),
                    TrialExtended = false,
                    TrialExtendedDays = 0,
                    FailedPaymentAttempts = 0,
                    UpdatedAt = DateTime.UtcNow,
                    RefreshToken = null,
                    RefreshTokenExpiryTime = null,
                    PaddleSubscriptionId = null,
                    PaddleCustomerId = null,
                    PaddleStatus = null,
                    SubscriptionStartedAt = null,
                    SubscriptionEndsAt = null,
                    NextBillingDate = null,
                    SubscriptionCanceledAt = null,
                    SubscriptionPausedAt = null,
                    PasswordResetToken = null,
                    PasswordResetTokenExpiry = null,
                    LastActivityDate = null,
                    LastLoginIp = null,
                    LastUserAgent = null
                };

                Console.WriteLine("User object created, attempting to save...");

                _context.Users.Add(newUser);
                await _context.SaveChangesAsync();
                Console.WriteLine($"User saved with ID: {newUser.Id}");
                await _context.SaveChangesAsync();
                LocationSettings? firstLocation = null;
                UserLocation? userLocation = null;

                if (!string.IsNullOrEmpty(request.ShopName) && !string.IsNullOrEmpty(request.Address))
                {
                    Console.WriteLine("Creating location...");

                    var businessSlug = await _slugService.GenerateUniqueBusinessSlugAsync(request.ShopName);
                    newUser.BookingSlug = businessSlug;
                    await _context.SaveChangesAsync();

                    var slug = await _slugService.GenerateUniqueSlugAsync(request.ShopName);
                    Console.WriteLine($"Generated business slug: {businessSlug}, location slug: {slug}");

                    var timeZone = string.IsNullOrWhiteSpace(request.TimeZone)
                        ? "America/New_York"
                        : request.TimeZone.Trim();
                    if (!_timeZoneHelper.IsValidTimeZone(timeZone))
                    {
                        timeZone = "America/New_York";
                    }

                    firstLocation = new LocationSettings
                    {
                        Name = request.ShopName,
                        Address = request.Address,
                        OwnerId = newUser.Id,
                        Status = LocationStatus.Active,
                        Slug = slug,
                        TimeZone = timeZone,
                        LogoUrl = null,
                        ApiKey = null,
                        ApiKeyGeneratedAt = null,
                        BufferTime = 10
                    };

                    _context.LocationSettings.Add(firstLocation);
                    await _context.SaveChangesAsync();
                    Console.WriteLine($"Location saved with ID: {firstLocation.Id}");

                    userLocation = new UserLocation
                    {
                        UserId = newUser.Id,
                        LocationId = firstLocation.Id,
                        IsDefault = true
                    };

                    _context.UserLocations.Add(userLocation);
                    await _context.SaveChangesAsync();
                    Console.WriteLine("UserLocation saved");

                    await CreateDefaultScheduleForLocation(firstLocation.Id);
                    Console.WriteLine("Default schedule created");
                }

                string? avatarUrl = null;
                if (request.Avatar != null && firstLocation != null)
                {
                    try
                    {
                        Console.WriteLine("Processing avatar upload...");
                        avatarUrl = await ProcessAvatarUpload(newUser.Id, request.Avatar);
                        firstLocation.LogoUrl = avatarUrl;
                        await _context.SaveChangesAsync();
                        Console.WriteLine($"Avatar uploaded: {avatarUrl}");
                    }
                    catch (Exception uploadEx)
                    {
                        Console.WriteLine($"Avatar upload error: {uploadEx.Message}");
                    }
                }

                var userWithLocations = await _context.Users
                    .Include(u => u.UserLocations)
                        .ThenInclude(ul => ul.Location)
                    .FirstOrDefaultAsync(u => u.Id == newUser.Id);

                if (userWithLocations == null)
                {
                    throw new Exception("User not found after creation");
                }

                Guid? defaultLocationId = null;
                if (userWithLocations.UserLocations != null && userWithLocations.UserLocations.Any())
                {
                    defaultLocationId = userWithLocations.UserLocations
                        .FirstOrDefault(ul => ul.IsDefault)?.LocationId
                        ?? userWithLocations.UserLocations.FirstOrDefault()?.LocationId;
                }

                var tokenService = _authService as AuthService;
                var token = tokenService?.GenerateJwtToken(userWithLocations, defaultLocationId);
                var refreshToken = tokenService?.GenerateRefreshToken();

                if (refreshToken != null)
                {
                    userWithLocations.RefreshToken = refreshToken;
                    userWithLocations.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(
                        int.Parse(_configuration["Jwt:RefreshTokenLifetimeDays"] ?? "7"));
                    await _context.SaveChangesAsync();
                    Console.WriteLine("Refresh token saved");
                }

                await transaction.CommitAsync();
                Console.WriteLine("Transaction committed successfully");

                await _paymentLogService.LogPaymentEventAsync(newUser.Id, "trial.started", new
                {
                    days = 14,
                    trialEndDate = newUser.TrialEndDate
                });

                SetRefreshTokenCookie(refreshToken ?? string.Empty);

                return Ok(new
                {
                    success = true,
                    message = "User successfully created with 14-day free trial",
                    user = new
                    {
                        id = userWithLocations.Id,
                        username = userWithLocations.Username,
                        role = userWithLocations.Role,
                        hasLocations = firstLocation != null,
                        trialEndDate = newUser.TrialEndDate,
                        trialDaysLeft = newUser.GetTrialDaysLeft()
                    },
                    location = firstLocation != null ? new
                    {
                        id = firstLocation.Id,
                        name = firstLocation.Name,
                        address = firstLocation.Address,
                        logoUrl = avatarUrl
                    } : null,
                    token = token,
                    refreshToken = refreshToken
                });
            }
            catch (DbUpdateException dbEx)
            {
                await transaction.RollbackAsync();
                Console.WriteLine($"=== DB UPDATE EXCEPTION ===");
                Console.WriteLine($"Message: {dbEx.Message}");

                if (dbEx.InnerException != null)
                {
                    Console.WriteLine($"Inner Exception: {dbEx.InnerException.Message}");

                    if (dbEx.InnerException is Npgsql.PostgresException pgEx)
                    {
                        Console.WriteLine($"PostgreSQL Error Code: {pgEx.SqlState}");
                        Console.WriteLine($"PostgreSQL Message: {pgEx.MessageText}");
                        Console.WriteLine($"PostgreSQL Detail: {pgEx.Detail}");
                        Console.WriteLine($"PostgreSQL Where: {pgEx.Where}");
                    }
                }

                return StatusCode(500, new
                {
                    success = false,
                    message = $"Database error: {dbEx.InnerException?.Message ?? dbEx.Message}"
                });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                Console.WriteLine($"=== EXCEPTION IN REGISTER ===");
                Console.WriteLine($"Message: {ex.Message}");
                Console.WriteLine($"StackTrace: {ex.StackTrace}");

                if (ex.InnerException != null)
                {
                    Console.WriteLine($"Inner Exception: {ex.InnerException.Message}");
                    Console.WriteLine($"Inner StackTrace: {ex.InnerException.StackTrace}");
                }

                return StatusCode(500, new
                {
                    success = false,
                    message = $"Server error: {ex.Message}"
                });
            }
        }

        [HttpPost("upload-avatar/{userId}")]
        public async Task<IActionResult> UploadAvatar(Guid userId, IFormFile file)
        {
            try
            {
                if (file == null || file.Length == 0)
                    return BadRequest(new { message = "No file selected." });

                var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
                var fileExtension = Path.GetExtension(file.FileName).ToLowerInvariant();
                if (!allowedExtensions.Contains(fileExtension))
                    return BadRequest(new { message = "Only JPG, PNG, GIF or WebP images are allowed." });

                if (file.Length > 5 * 1024 * 1024)
                    return BadRequest(new { message = "File size must not exceed 5MB." });

                var avatarUrl = await ProcessAvatarUpload(userId, file);

                var user = await _context.Users.FindAsync(userId);
                if (user == null)
                {
                    return NotFound(new { message = "User not found." });
                }

                var locationSettings = await _context.LocationSettings
                    .FirstOrDefaultAsync(ls => ls.OwnerId == userId);

                if (locationSettings != null)
                {
                    locationSettings.LogoUrl = avatarUrl;
                    await _context.SaveChangesAsync();
                }

                return Ok(new
                {
                    avatarUrl = avatarUrl,
                    message = "Avatar successfully uploaded."
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"Upload error: {ex.Message}" });
            }
        }

        [HttpPost("forgot-password")]
        [EnableRateLimiting("forgot-password")]
        public async Task<ActionResult<PasswordResetResponse>> ForgotPassword([FromBody] ForgotPasswordRequest request)
        {
            try
            {
                var result = await _authService.ForgotPasswordAsync(request.Email);

                if (!result)
                {
                    return StatusCode(503, new PasswordResetResponse
                    {
                        Success = false,
                        Message = "We could not send the reset email. Please try again later."
                    });
                }

                return Ok(new PasswordResetResponse
                {
                    Success = true,
                    Message = "If your email is registered, you will receive a password reset link."
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error in ForgotPassword: {ex.Message}");
                return StatusCode(500, new PasswordResetResponse
                {
                    Success = false,
                    Message = "An error occurred while processing your request."
                });
            }
        }

        [HttpPost("reset-password")]
        [EnableRateLimiting("password-reset")]
        public async Task<ActionResult<PasswordResetResponse>> ResetPassword([FromBody] ResetPasswordRequest request)
        {
            try
            {
                if (request.NewPassword != request.ConfirmPassword)
                {
                    return BadRequest(new PasswordResetResponse
                    {
                        Success = false,
                        Message = "Passwords do not match."
                    });
                }

                if (string.IsNullOrEmpty(request.NewPassword) || request.NewPassword.Length < 6)
                {
                    return BadRequest(new PasswordResetResponse
                    {
                        Success = false,
                        Message = "Password must be at least 6 characters long."
                    });
                }

                var result = await _authService.ResetPasswordAsync(request.Token, request.NewPassword);

                if (!result)
                {
                    return BadRequest(new PasswordResetResponse
                    {
                        Success = false,
                        Message = "Invalid or expired reset token. Please request a new password reset."
                    });
                }

                return Ok(new PasswordResetResponse
                {
                    Success = true,
                    Message = "Password has been reset successfully. You can now login with your new password."
                });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new PasswordResetResponse
                {
                    Success = false,
                    Message = ex.Message
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error in ResetPassword: {ex.Message}");
                return StatusCode(500, new PasswordResetResponse
                {
                    Success = false,
                    Message = "An error occurred while resetting your password."
                });
            }
        }

        private async Task<string> ProcessAvatarUpload(Guid userId, IFormFile file)
        {
            if (file == null || file.Length == 0)
                throw new ArgumentException("No file selected.");

            var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
            var fileExtension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!allowedExtensions.Contains(fileExtension))
                throw new ArgumentException("Only JPG, PNG, GIF or WebP images are allowed.");

            if (file.Length > 5 * 1024 * 1024)
                throw new ArgumentException("File size must not exceed 5MB.");

            var fileName = $"avatar_{userId}_{DateTime.UtcNow:yyyyMMddHHmmss}_{Guid.NewGuid():N}{fileExtension}";
            var uploadsFolder = _uploads.GetFolderPath("avatars");
            var filePath = Path.Combine(uploadsFolder, fileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            return _uploads.BuildPublicUrl("avatars", fileName);
        }

        private void SetRefreshTokenCookie(string refreshToken)
        {
            var refreshLifetime = int.Parse(_configuration["Jwt:RefreshTokenLifetimeDays"] ?? "7");
            var cookieOptions = new CookieOptions
            {
                HttpOnly = true,
                Secure = !_environment.IsDevelopment(),
                SameSite = SameSiteMode.Lax,
                Expires = DateTime.UtcNow.AddDays(refreshLifetime),
                Path = "/",
            };

            Console.WriteLine($"Setting refresh token cookie. Secure: {cookieOptions.Secure}, SameSite: {cookieOptions.SameSite}");

            Response.Cookies.Append("RefreshToken", refreshToken, cookieOptions);
        }

        private void RemoveRefreshTokenCookie()
        {
            Response.Cookies.Delete("RefreshToken", new CookieOptions
            {
                HttpOnly = true,
                Secure = true,
                SameSite = SameSiteMode.Strict,
                Expires = DateTime.UtcNow.AddHours(-1)
            });
        }

        private async Task<string> GenerateUniqueSlug(string locationName)
        {
            var baseSlug = GenerateSlug(locationName);

            if (string.IsNullOrWhiteSpace(baseSlug) || baseSlug == "location")
            {
                baseSlug = $"location-{Guid.NewGuid():N}".Substring(0, 20);
            }

            var slug = baseSlug;
            var counter = 1;

            while (await _context.LocationSettings.AnyAsync(l => l.Slug == slug))
            {
                slug = $"{baseSlug}-{counter}";
                counter++;

                if (counter > 1000)
                {
                    slug = $"{baseSlug}-{Guid.NewGuid():N}".Substring(0, 30);
                    break;
                }
            }

            return slug;
        }

        private string GenerateSlug(string name)
        {
            if (string.IsNullOrWhiteSpace(name))
                return "location";

            name = name.ToLowerInvariant().Trim();
            name = Regex.Replace(name, @"\s+", "-");
            name = Regex.Replace(name, @"[^a-z0-9�-�����\s\-_]", "", RegexOptions.IgnoreCase);
            name = Regex.Replace(name, @"-+", "-");
            name = name.Trim('-', '_');

            if (string.IsNullOrWhiteSpace(name))
                return $"location-{DateTime.UtcNow.Ticks}";

            if (name.Length > 100)
                name = name.Substring(0, 100).Trim('-');

            return name;
        }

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
    }
}