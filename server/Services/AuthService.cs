using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using server.Data;
using server.Models;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace server.Services
{
    public interface IAuthService
    {
        Task<AuthResult> LoginAsync(Models.LoginRequest request);
        Task<AuthResult> RefreshTokenAsync(string refreshToken);
        Task<RegisterResponse> RegisterUserAsync(Models.RegisterRequest request);
        Task<bool> ResetPasswordAsync(string token, string newPassword);
        Task<bool> ForgotPasswordAsync(string emailOrUsername);
        string GenerateJwtToken(User user, Guid? defaultLocationId = null, Guid? impersonatedBy = null);
        Task<string> IssueAccessTokenAsync(Guid userId, Guid locationId, Guid? impersonatedBy = null);
        string GenerateRefreshToken();
        Task<AuthResult> ImpersonateAsync(Guid superAdminId, User targetUser);
    }

    public class AuthService : IAuthService
    {
        private readonly ApplicationDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _environment;
        private readonly IEmailService _emailService;

        public AuthService(ApplicationDbContext context, IConfiguration configuration,
         IWebHostEnvironment environment, IEmailService emailService)
        {
            _context = context;
            _configuration = configuration;
            _environment = environment;
            _emailService = emailService;
        }

        public async Task<AuthResult> LoginAsync(Models.LoginRequest request)
        {
            Console.WriteLine($"=== LOGIN PROCESS START ===");
            var user = await _context.Users
                .Include(u => u.UserLocations)
                    .ThenInclude(ul => ul.Location)
                .FirstOrDefaultAsync(u => u.Username == request.Username);

            if (user == null || !PasswordHasher.VerifyPassword(request.Password, user.Password))
                throw new UnauthorizedAccessException("Invalid username or password");

            if (PasswordHasher.NeedsRehash(user.Password))
            {
                user.Password = PasswordHasher.HashPassword(request.Password);
            }

            var defaultLocationId = user.UserLocations
                .Where(ul => ul.IsDefault)
                .Select(ul => (Guid?)ul.LocationId)
                .FirstOrDefault()
                ?? user.UserLocations.Select(ul => (Guid?)ul.LocationId).FirstOrDefault();

            var token = GenerateJwtToken(user, defaultLocationId);
            var refreshToken = GenerateRefreshToken();

            user.RefreshToken = refreshToken;
            user.LastActivityDate = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            return new AuthResult
            {
                Token = token,
                RefreshToken = refreshToken,
                Username = user.Username,
                Role = user.Role
            };
        }

        public async Task<AuthResult> RefreshTokenAsync(string refreshToken)
        {
            Console.WriteLine($"=== REFRESH TOKEN PROCESS ===");
            var user = await _context.Users
                .Include(u => u.UserLocations)
                    .ThenInclude(ul => ul.Location)
                .FirstOrDefaultAsync(u => u.RefreshToken == refreshToken);

            if (user == null)
            {
                throw new UnauthorizedAccessException("Invalid refresh token");
            }

            user.LastActivityDate = DateTime.UtcNow;

            var defaultLocationId = user.UserLocations?
                .Where(ul => ul.IsDefault)
                .Select(ul => (Guid?)ul.LocationId)
                .FirstOrDefault()
                ?? user.UserLocations?.Select(ul => (Guid?)ul.LocationId).FirstOrDefault();

            var newRefreshToken = GenerateRefreshToken();
            user.RefreshToken = newRefreshToken;

            var newToken = GenerateJwtToken(user, defaultLocationId);

            await _context.SaveChangesAsync();

            return new AuthResult
            {
                Token = newToken,
                RefreshToken = newRefreshToken,
                Username = user.Username,
                Role = user.Role
            };
        }

        public async Task<bool> ValidateTokenAsync(string token)
        {
            try
            {
                var tokenHandler = new JwtSecurityTokenHandler();
                var key = Encoding.UTF8.GetBytes(_configuration["Jwt:Key"]);

                tokenHandler.ValidateToken(token, new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(key),
                    ValidateIssuer = true,
                    ValidIssuer = _configuration["Jwt:Issuer"],
                    ValidateAudience = true,
                    ValidAudience = _configuration["Jwt:Audience"],
                    ValidateLifetime = false,
                    ClockSkew = TimeSpan.Zero
                }, out _);

                return true;
            }
            catch
            {
                return false;
            }
        }

        public async Task<RegisterResponse> RegisterUserAsync(Models.RegisterRequest request)
        {
            try
            {
                var now = DateTime.UtcNow;

                var newUser = new User
                {
                    Username = request.Username,
                    Role = "Owner",
                    CreatedAt = now,
                    TrialEndDate = now.AddDays(14),
                    RefreshTokens = new List<RefreshToken>()
                };

               newUser.Password = PasswordHasher.HashPassword(request.Password);

                var token = GenerateJwtToken(newUser);
                var refreshToken = GenerateRefreshToken();

                newUser.RefreshToken = refreshToken;
                newUser.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(
                    int.Parse(_configuration["Jwt:RefreshTokenLifetimeDays"] ?? "7"));

                var locationSettings = new LocationSettings
                {
                    Name = request.ShopName,
                    Address = request.Address,
                    Status = LocationStatus.Active,
                };

                var userLocation = new UserLocation
                {
                    User = newUser,
                    Location = locationSettings,
                };

                await _context.Users.AddAsync(newUser);
                await _context.LocationSettings.AddAsync(locationSettings);
                await _context.UserLocations.AddAsync(userLocation);

                await _context.SaveChangesAsync();

                var refreshLifetime = int.Parse(_configuration["Jwt:RefreshTokenLifetimeDays"] ?? "7");

                return new RegisterResponse
                {
                    Success = true,
                    Message = "User successfully created",
                    Token = token,
                    RefreshToken = refreshToken,
                    Username = newUser.Username,
                    Role = newUser.Role
                };
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error during registration: {ex.Message}");
                return new RegisterResponse
                {
                    Success = false,
                    Message = $"Error during registration: {ex.Message}"
                };
            }
        }

        public async Task<User> GetUserByUsernameAsync(string username)
        {
            return await _context.Users
                .FirstOrDefaultAsync(u => u.Username == username);
        }

        public async Task<AuthResult> ImpersonateAsync(Guid superAdminId, User targetUser)
        {
            var defaultLocationId = targetUser.UserLocations?
                .FirstOrDefault(ul => ul.IsDefault)?.LocationId
                ?? targetUser.UserLocations?.FirstOrDefault()?.LocationId;

            if (!defaultLocationId.HasValue)
                throw new InvalidOperationException("Target user has no locations.");

            var token = GenerateJwtToken(targetUser, defaultLocationId, superAdminId);
            var refreshToken = GenerateRefreshToken();

            targetUser.RefreshToken = refreshToken;
            targetUser.LastActivityDate = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            return new AuthResult
            {
                Token = token,
                RefreshToken = refreshToken,
                Username = targetUser.Username,
                Role = targetUser.Role
            };
        }

        public string GenerateJwtToken(User user, Guid? defaultLocationId = null, Guid? impersonatedBy = null)
        {
            var jwtKey = _configuration["Jwt:Key"];
            var issuer = _configuration["Jwt:Issuer"];
            var audience = _configuration["Jwt:Audience"];
            var tokenLifetime = 525600;

            var securityKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
            var credentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);

            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, user.Username),
                new Claim(ClaimTypes.Role, user.Role),
                new Claim("UserId", user.Id.ToString()),
                new Claim("SessionId", Guid.NewGuid().ToString()),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
            };

            if (impersonatedBy.HasValue && impersonatedBy.Value != Guid.Empty)
            {
                claims.Add(new Claim("ImpersonatedBy", impersonatedBy.Value.ToString()));
                claims.Add(new Claim("IsImpersonating", "true"));
            }

            if (defaultLocationId.HasValue && defaultLocationId.Value != Guid.Empty)
            {
                claims.Add(new Claim("DefaultLocationId", defaultLocationId.Value.ToString()));
            }

            var token = new JwtSecurityToken(
                issuer: issuer,
                audience: audience,
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(tokenLifetime),
                signingCredentials: credentials);

            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        public async Task<string> IssueAccessTokenAsync(
            Guid userId,
            Guid locationId,
            Guid? impersonatedBy = null)
        {
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId)
                ?? throw new UnauthorizedAccessException("User not found");

            return GenerateJwtToken(user, locationId, impersonatedBy);
        }

        public string GenerateRefreshToken()
        {
            Console.WriteLine($"=== GENERATING REFRESH TOKEN ===");
            Console.WriteLine($"Time: {DateTime.UtcNow:yyyy-MM-dd HH:mm:ss}");

            var randomNumber = new byte[32];
            using var rng = RandomNumberGenerator.Create();
            rng.GetBytes(randomNumber);

            var refreshToken = Convert.ToBase64String(randomNumber);

            Console.WriteLine($"Refresh token generated. Length: {refreshToken.Length}");
            Console.WriteLine($"First 10 chars: {refreshToken.Substring(0, Math.Min(10, refreshToken.Length))}...");
            Console.WriteLine($"=== REFRESH TOKEN GENERATION COMPLETE ===\n");

            return refreshToken;
        }
        // Add these methods to your AuthService class

        public async Task<bool> ForgotPasswordAsync(string emailOrUsername)
        {
            var normalized = emailOrUsername.Trim();
            var user = await _context.Users.FirstOrDefaultAsync(u =>
                u.Email == normalized || u.Username == normalized);

            if (user == null)
            {
                // Don't reveal that the user doesn't exist for security reasons
                return true;
            }

            // Generate password reset token
            var resetToken = GeneratePasswordResetToken();

            // Save token to database with expiration (1 hour)
            user.PasswordResetToken = resetToken;
            user.PasswordResetTokenExpiry = DateTime.UtcNow.AddHours(1);
            await _context.SaveChangesAsync();

            // Send email with reset link
            var emailService = _emailService ?? throw new InvalidOperationException("Email service not configured");
            return await emailService.SendPasswordResetEmailAsync(user.Email, resetToken, user.Username);
        }

       public async Task<bool> ResetPasswordAsync(string token, string newPassword)
{
    var user = await _context.Users.FirstOrDefaultAsync(u =>
        u.PasswordResetToken == token &&
        u.PasswordResetTokenExpiry > DateTime.UtcNow);

    if (user == null)
    {
        return false;
    }
if (PasswordHasher.VerifyPassword(newPassword, user.Password))
{
    throw new InvalidOperationException("New password cannot be the same as the old password.");
}
user.Password = PasswordHasher.HashPassword(newPassword);
    user.PasswordResetToken = null;
    user.PasswordResetTokenExpiry = null;
    user.UpdatedAt = DateTime.UtcNow;

    if (user.RefreshTokens != null && user.RefreshTokens.Any())
    {
        foreach (var refreshToken in user.RefreshTokens)
        {
            refreshToken.IsRevoked = true;
        }
    }

    await _context.SaveChangesAsync();
    return true;
}

        private string GeneratePasswordResetToken()
        {
            var randomNumber = new byte[32];
            using var rng = RandomNumberGenerator.Create();
            rng.GetBytes(randomNumber);
            return Convert.ToBase64String(randomNumber)
                .Replace('+', '-')
                .Replace('/', '_')
                .TrimEnd('=');
        }
    }
}