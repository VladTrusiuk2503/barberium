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
    public interface IMasterAuthService
    {
        Task<MasterAuthResult> QrLoginAsync(string qrIdentifier);
        Task<MasterAuthResult> MagicLoginAsync(string magicToken);
        Task<MasterAuthResult> PinLoginAsync(int masterId, string pin);
        Task SetPinAsync(int masterId, string pin);
        Task ClearPinAsync(int masterId);
        Task<bool> HasPinAsync(int masterId);
        Task<MasterQrInfo> GetMasterByQrIdentifierAsync(string identifier);
        Task<string> GenerateQrIdentifierAsync(int masterId);
        Task<string> RegenerateQrIdentifierAsync(int masterId);
        Task<bool> ValidateTokenAsync(string token);
        Task<MasterAuthResult> RefreshTokenAsync(string refreshToken);
    }
    public class MasterAuthService : IMasterAuthService
    {
        private readonly ApplicationDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly ILogger<MasterAuthService> _logger;
        public MasterAuthService(
            ApplicationDbContext context,
            IConfiguration configuration,
            ILogger<MasterAuthService> logger)
        {
            _context = context;
            _configuration = configuration;
            _logger = logger;
        }
        #region QR Login Methods
        public async Task<MasterAuthResult> QrLoginAsync(string qrIdentifier)
        {
            _logger.LogInformation($"=== QR LOGIN PROCESS START ===");
            _logger.LogInformation($"QR Identifier: {qrIdentifier}");

            var master = await _context.Masters
                .FirstOrDefaultAsync(m => m.QrIdentifier == qrIdentifier);

            if (master == null)
            {
                _logger.LogWarning($"Master not found for QR identifier: {qrIdentifier}");
                throw new UnauthorizedAccessException("Master not found");
            }

            if (!master.IsActive)
            {
                _logger.LogWarning($"Inactive master attempted QR login: {master.Id}");
                throw new UnauthorizedAccessException("Master is deactivated");
            }

            var magicToken = GenerateMagicToken();
            master.MagicLoginToken = magicToken;
            master.MagicLoginTokenExpiry = DateTime.UtcNow.AddMinutes(5);

            // Use eternal token instead of regular one
            var token = GenerateEternalJwtToken(master, "qr");
            var refreshToken = GenerateRefreshToken();

            master.RefreshToken = refreshToken;
            master.RefreshTokenExpiryTime = DateTime.UtcNow.AddYears(10); // 10 years instead of 7 days

            await _context.SaveChangesAsync();

            _logger.LogInformation($"QR login successful for master: {master.Name} (ID: {master.Id})");

            var result = CreateAuthResult(master, token, refreshToken);
            result.MagicToken = magicToken;
            return result;
        }
        public async Task<MasterAuthResult> MagicLoginAsync(string magicToken)
        {
            _logger.LogInformation($"=== MAGIC LOGIN PROCESS START ===");

            var master = await _context.Masters
                .FirstOrDefaultAsync(m => m.MagicLoginToken == magicToken);

            if (master == null || master.MagicLoginTokenExpiry < DateTime.UtcNow)
            {
                _logger.LogWarning("Invalid or expired magic token");
                throw new UnauthorizedAccessException("Invalid or expired token");
            }

            master.MagicLoginToken = null;
            master.MagicLoginTokenExpiry = null;

            // Use eternal token instead of regular one
            var token = GenerateEternalJwtToken(master, "magic");
            var refreshToken = GenerateRefreshToken();

            master.RefreshToken = refreshToken;
            master.RefreshTokenExpiryTime = DateTime.UtcNow.AddYears(10); // 10 years

            await _context.SaveChangesAsync();

            _logger.LogInformation($"Magic login successful for master: {master.Name} (ID: {master.Id})");
            return CreateAuthResult(master, token, refreshToken);
        }

        public async Task<MasterAuthResult> PinLoginAsync(int masterId, string pin)
        {
            var master = await _context.Masters.FirstOrDefaultAsync(m => m.Id == masterId);
            if (master == null || !master.IsActive)
                throw new UnauthorizedAccessException("Master not found");
            if (string.IsNullOrEmpty(master.PinHash))
                throw new UnauthorizedAccessException("PIN is not set");
            if (!BCrypt.Net.BCrypt.Verify(pin ?? string.Empty, master.PinHash))
                throw new UnauthorizedAccessException("Invalid PIN");

            var token = GenerateEternalJwtToken(master, "pin");
            var refreshToken = GenerateRefreshToken();
            master.RefreshToken = refreshToken;
            master.RefreshTokenExpiryTime = DateTime.UtcNow.AddYears(10);
            await _context.SaveChangesAsync();
            return CreateAuthResult(master, token, refreshToken);
        }

        public async Task SetPinAsync(int masterId, string pin)
        {
            ValidatePin(pin);
            var master = await _context.Masters.FirstOrDefaultAsync(m => m.Id == masterId)
                ?? throw new InvalidOperationException("Master not found");
            master.PinHash = BCrypt.Net.BCrypt.HashPassword(pin);
            await _context.SaveChangesAsync();
        }

        public async Task ClearPinAsync(int masterId)
        {
            var master = await _context.Masters.FirstOrDefaultAsync(m => m.Id == masterId);
            if (master == null) return;
            master.PinHash = null;
            await _context.SaveChangesAsync();
        }

        public async Task<bool> HasPinAsync(int masterId)
        {
            return await _context.Masters.AnyAsync(m => m.Id == masterId && m.PinHash != null && m.PinHash != "");
        }

        private static void ValidatePin(string pin)
        {
            if (string.IsNullOrWhiteSpace(pin) || pin.Length < 4 || pin.Length > 6 || !pin.All(char.IsDigit))
                throw new ArgumentException("PIN must be 4–6 digits");
        }
        #endregion
        #region Token Methods
        public string GenerateJwtToken(Master master, string loginMethod = "qr")
        {
            _logger.LogInformation($"=== GENERATING MASTER JWT TOKEN ===");
            _logger.LogInformation($"MasterId: {master.Id}");
            _logger.LogInformation($"LoginMethod: {loginMethod}");
            var jwtKey = _configuration["Jwt:MasterKey"] ?? _configuration["Jwt:Key"];
            var issuer = _configuration["Jwt:Issuer"];
            var audience = _configuration["Jwt:Audience"];
            var tokenLifetime = _configuration["Jwt:MasterTokenLifetimeMinutes"] ?? "480";
            var securityKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
            var credentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);
            var claims = new List<Claim>
            {
                new Claim(JwtRegisteredClaimNames.Sub, master.Id.ToString()),
                new Claim(JwtRegisteredClaimNames.Name, master.Name),
                new Claim(ClaimTypes.Role, "Master"),
                new Claim("MasterId", master.Id.ToString()),
                new Claim("LocationId", master.LocationId.ToString()),
                new Claim("DefaultLocationId", master.LocationId.ToString()),
                new Claim("LoginMethod", loginMethod),
                new Claim("AuthMethod", "qr"),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
                new Claim(JwtRegisteredClaimNames.Iat, DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString())
            };
            var tokenExpiry = DateTime.UtcNow.AddMinutes(int.Parse(tokenLifetime));
            var token = new JwtSecurityToken(
                issuer: issuer,
                audience: audience,
                claims: claims,
                expires: tokenExpiry,
                signingCredentials: credentials);
            var tokenString = new JwtSecurityTokenHandler().WriteToken(token);
            _logger.LogInformation($"Token expiry: {tokenExpiry:yyyy-MM-dd HH:mm:ss}");
            _logger.LogInformation($"=== MASTER JWT GENERATION COMPLETE ===");
            return tokenString;
        }
        public string GenerateRefreshToken()
        {
            var randomNumber = new byte[64];
            using var rng = RandomNumberGenerator.Create();
            rng.GetBytes(randomNumber);
            return Convert.ToBase64String(randomNumber);
        }
        private string GenerateMagicToken()
        {
            return Convert.ToBase64String(Guid.NewGuid().ToByteArray())
                .Replace("/", "_")
                .Replace("+", "-")
                .Substring(0, 22);
        }
        public async Task<bool> ValidateTokenAsync(string token)
        {
            try
            {
                var tokenHandler = new JwtSecurityTokenHandler();
                var jwtKey = _configuration["Jwt:MasterKey"] ?? _configuration["Jwt:Key"];
                var key = Encoding.UTF8.GetBytes(jwtKey);
                tokenHandler.ValidateToken(token, new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(key),
                    ValidateIssuer = true,
                    ValidIssuer = _configuration["Jwt:Issuer"],
                    ValidateAudience = true,
                    ValidAudience = _configuration["Jwt:Audience"],
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.Zero
                }, out _);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Token validation failed");
                return false;
            }
        }
        public async Task<MasterAuthResult> RefreshTokenAsync(string refreshToken)
        {
            _logger.LogInformation($"=== MASTER REFRESH TOKEN PROCESS ===");

            var master = await _context.Masters
                .FirstOrDefaultAsync(m =>
                    m.RefreshToken == refreshToken &&
                    m.RefreshTokenExpiryTime > DateTime.UtcNow);

            if (master == null)
            {
                _logger.LogWarning("Invalid or expired refresh token");
                throw new UnauthorizedAccessException("Invalid refresh token");
            }

            // Use eternal token for refresh as well
            var newToken = GenerateEternalJwtToken(master, "refresh");
            var newRefreshToken = GenerateRefreshToken();

            master.RefreshToken = newRefreshToken;
            master.RefreshTokenExpiryTime = DateTime.UtcNow.AddYears(10); // 10 years

            await _context.SaveChangesAsync();

            _logger.LogInformation($"=== MASTER REFRESH TOKEN SUCCESS ===");
            return CreateAuthResult(master, newToken, newRefreshToken);
        }
        public string GenerateEternalJwtToken(Master master, string loginMethod = "qr")
        {
            _logger.LogInformation($"=== GENERATING ETERNAL MASTER JWT TOKEN ===");
            _logger.LogInformation($"MasterId: {master.Id}");
            _logger.LogInformation($"LoginMethod: {loginMethod}");

            var jwtKey = _configuration["Jwt:MasterKey"] ?? _configuration["Jwt:Key"];
            var issuer = _configuration["Jwt:Issuer"];
            var audience = _configuration["Jwt:Audience"];

            // Set token to expire in 10 years (infinite for practical purposes)
            var tokenLifetime = 5256000; // 10 years in minutes (10 * 365 * 24 * 60)

            var securityKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
            var credentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);

            var claims = new List<Claim>
    {
        new Claim(JwtRegisteredClaimNames.Sub, master.Id.ToString()),
        new Claim(JwtRegisteredClaimNames.Name, master.Name),
        new Claim(ClaimTypes.Role, "Master"),
        new Claim("MasterId", master.Id.ToString()),
        new Claim("LocationId", master.LocationId.ToString()),
        new Claim("DefaultLocationId", master.LocationId.ToString()),
        new Claim("LoginMethod", loginMethod),
        new Claim("AuthMethod", "qr"),
        new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        new Claim(JwtRegisteredClaimNames.Iat, DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString())
    };

            

            var tokenExpiry = DateTime.UtcNow.AddMinutes(tokenLifetime);
            var token = new JwtSecurityToken(
                issuer: issuer,
                audience: audience,
                claims: claims,
                expires: tokenExpiry,
                signingCredentials: credentials);

            var tokenString = new JwtSecurityTokenHandler().WriteToken(token);
            _logger.LogInformation($"Token expiry: {tokenExpiry:yyyy-MM-dd HH:mm:ss}");
            _logger.LogInformation($"=== ETERNAL MASTER JWT GENERATION COMPLETE ===");
            return tokenString;
        }
        #endregion
        #region QR Code Methods
        public async Task<string> GenerateQrIdentifierAsync(int masterId)
        {
            var master = await _context.Masters.FindAsync(masterId);
            if (master == null)
                throw new ArgumentException($"Master with id {masterId} not found");
            master.QrIdentifier = Guid.NewGuid().ToString();
            await _context.SaveChangesAsync();
            _logger.LogInformation($"Generated QR identifier for master {masterId}: {master.QrIdentifier}");
            return master.QrIdentifier;
        }
        public async Task<string> RegenerateQrIdentifierAsync(int masterId)
        {
            var master = await _context.Masters.FindAsync(masterId);
            if (master == null)
                throw new ArgumentException($"Master with id {masterId} not found");
            var oldIdentifier = master.QrIdentifier;
            master.QrIdentifier = Guid.NewGuid().ToString();
            await _context.SaveChangesAsync();
            _logger.LogInformation($"Regenerated QR identifier for master {masterId}: {oldIdentifier} -> {master.QrIdentifier}");
            return master.QrIdentifier;
        }
        public async Task<MasterQrInfo> GetMasterByQrIdentifierAsync(string identifier)
        {
            var master = await _context.Masters
                .Where(m => m.QrIdentifier == identifier)
                .Select(m => new MasterQrInfo
                {
                    Id = m.Id,
                    Name = m.Name,
                    AvatarUrl = m.AvatarUrl,
                    IsActive = m.IsActive,
                    LocationId = m.LocationId,
                    QrLoginUrl = $"/master/qr-login/{identifier}"
                })
                .FirstOrDefaultAsync();
            return master;
        }
        #endregion
        #region Helper Methods
        private MasterAuthResult CreateAuthResult(Master master, string token, string refreshToken)
        {
            return new MasterAuthResult
            {
                Token = token,
                RefreshToken = refreshToken,
                Name = master.Name,
                Role = "Master",
                LocationId = master.LocationId,
                MasterId = master.Id,
                AvatarUrl = master.AvatarUrl,
                QrIdentifier = master.QrIdentifier
            };
        }
        #endregion
    }
    #region DTOs
    public class MasterAuthResult
    {
        public string Token { get; set; } = string.Empty;
        public string RefreshToken { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Role { get; set; } = string.Empty;
        public Guid LocationId { get; set; }
        public int MasterId { get; set; }
        public string? AvatarUrl { get; set; }
        public string? Email { get; set; }
        public string? PhoneNumber { get; set; }
        public string? QrIdentifier { get; set; }
        public string? MagicToken { get; set; }
    }
    public class MasterQrInfo
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? AvatarUrl { get; set; }
        public bool IsActive { get; set; }
        public Guid LocationId { get; set; }
        public string QrLoginUrl { get; set; } = string.Empty;
    }
    #endregion
}