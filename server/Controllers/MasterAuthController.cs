using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using server.Data;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class MasterAuthController : ControllerBase
    {
        private readonly IMasterAuthService _authService;
        private readonly ILogger<MasterAuthController> _logger;
        private readonly ApplicationDbContext _context;
        private readonly IWebHostEnvironment _environment;
        private readonly IMediaUrlResolver _mediaUrl;

        public MasterAuthController(
            IMasterAuthService authService,
            ILogger<MasterAuthController> logger,
            ApplicationDbContext context, IWebHostEnvironment environment,
            IMediaUrlResolver mediaUrl
            )
        {
            _authService = authService;
            _logger = logger;
            _context = context;
            _environment = environment;
            _mediaUrl = mediaUrl;
        }
        [HttpPost("qr-login")]
        public async Task<IActionResult> QrLogin([FromBody] QrLoginRequest request)
        {
            try
            {
                var result = await _authService.QrLoginAsync(request.QrIdentifier);

                // Set refresh token in HTTP-only cookie
                SetInfiniteSessionCookie(result.RefreshToken);

                // Return token without refresh token in body (for security)
                return Ok(new
                {
                    token = result.Token,
                    name = result.Name,
                    role = result.Role,
                    locationId = result.LocationId,
                    masterId = result.MasterId,
                    avatarUrl = _mediaUrl.ResolvePublicUrl(result.AvatarUrl),
                    email = result.Email,
                    phoneNumber = result.PhoneNumber,
                    qrIdentifier = result.QrIdentifier,
                    magicToken = result.MagicToken
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during QR login");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }
        [HttpPost("magic-login")]
        public async Task<IActionResult> MagicLogin([FromBody] MagicLoginRequest request)
        {
            try
            {
                var result = await _authService.MagicLoginAsync(request.MagicToken);
                SetInfiniteSessionCookie(result.RefreshToken);

                return Ok(new
                {
                    token = result.Token,
                    name = result.Name,
                    role = result.Role,
                    locationId = result.LocationId,
                    masterId = result.MasterId,
                    avatarUrl = _mediaUrl.ResolvePublicUrl(result.AvatarUrl),
                    email = result.Email,
                    phoneNumber = result.PhoneNumber,
                    qrIdentifier = result.QrIdentifier
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during magic login");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpGet("qr/{identifier}")]
        public async Task<IActionResult> GetMasterByQr(string identifier)
        {
            try
            {
                var master = await _authService.GetMasterByQrIdentifierAsync(identifier);
                if (master == null)
                {
                    return NotFound(new { message = "Master not found" });
                }
                return Ok(new
                {
                    master.Id,
                    master.Name,
                    avatarUrl = _mediaUrl.ResolvePublicUrl(master.AvatarUrl),
                    master.IsActive,
                    master.LocationId,
                    master.QrLoginUrl
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting master by QR");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }
        [HttpPost("refresh")]
        public async Task<IActionResult> Refresh()
        {
            var refreshToken = Request.Cookies["MasterRefreshToken"];
            if (string.IsNullOrEmpty(refreshToken))
            {
                return Unauthorized(new { message = "No refresh token" });
            }

            try
            {
                var result = await _authService.RefreshTokenAsync(refreshToken);
                SetInfiniteSessionCookie(result.RefreshToken);

                return Ok(new
                {
                    token = result.Token,
                    name = result.Name,
                    role = result.Role,
                    locationId = result.LocationId,
                    masterId = result.MasterId,
                    avatarUrl = _mediaUrl.ResolvePublicUrl(result.AvatarUrl),
                    email = result.Email,
                    phoneNumber = result.PhoneNumber,
                    qrIdentifier = result.QrIdentifier
                });
            }
            catch (UnauthorizedAccessException)
            {
                RemoveRefreshTokenCookie();
                return Unauthorized(new { message = "Session expired" });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during token refresh");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }
        [HttpPost("logout")]
        public IActionResult Logout()
        {
            RemoveRefreshTokenCookie();
            return Ok(new { message = "Logged out successfully." });
        }
        [HttpGet("me")]
        [Authorize(Roles = "Master")]
        public async Task<IActionResult> GetCurrentMaster()
        {
            try
            {
                var masterIdClaim = User.FindFirst("MasterId")?.Value;
                if (string.IsNullOrEmpty(masterIdClaim))
                {
                    return Unauthorized(new { message = "Not authorized" });
                }

                var masterId = int.Parse(masterIdClaim);
                var master = await _context.Masters
                    .Where(m => m.Id == masterId)
                    .Select(m => new
                    {
                        m.Id,
                        m.Name,
                        avatarUrl = _mediaUrl.ResolvePublicUrl(m.AvatarUrl),
                        m.LocationId,
                        m.QrIdentifier,
                        m.IsActive
                    })
                    .FirstOrDefaultAsync();

                if (master == null)
                {
                    return NotFound(new { message = "Master not found" });
                }

                return Ok(master);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting current master");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpPost("pin-login")]
        public async Task<IActionResult> PinLogin([FromBody] PinLoginRequest request)
        {
            try
            {
                var result = await _authService.PinLoginAsync(request.MasterId, request.Pin);
                SetInfiniteSessionCookie(result.RefreshToken);
                return Ok(new
                {
                    token = result.Token,
                    name = result.Name,
                    role = result.Role,
                    locationId = result.LocationId,
                    masterId = result.MasterId,
                    avatarUrl = _mediaUrl.ResolvePublicUrl(result.AvatarUrl),
                    email = result.Email,
                    phoneNumber = result.PhoneNumber,
                    qrIdentifier = result.QrIdentifier
                });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during PIN login");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpPost("set-pin")]
        [Authorize(Roles = "Master")]
        public async Task<IActionResult> SetPin([FromBody] SetPinRequest request)
        {
            try
            {
                var masterIdClaim = User.FindFirst("MasterId")?.Value;
                if (string.IsNullOrEmpty(masterIdClaim) || !int.TryParse(masterIdClaim, out var masterId))
                    return Unauthorized(new { message = "Not authorized" });

                await _authService.SetPinAsync(masterId, request.Pin);
                return Ok(new { success = true });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error setting PIN");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpPost("clear-pin")]
        [Authorize(Roles = "Master")]
        public async Task<IActionResult> ClearPin()
        {
            var masterIdClaim = User.FindFirst("MasterId")?.Value;
            if (string.IsNullOrEmpty(masterIdClaim) || !int.TryParse(masterIdClaim, out var masterId))
                return Unauthorized(new { message = "Not authorized" });

            await _authService.ClearPinAsync(masterId);
            return Ok(new { success = true });
        }

        [HttpGet("has-pin")]
        [Authorize(Roles = "Master")]
        public async Task<IActionResult> HasPin()
        {
            var masterIdClaim = User.FindFirst("MasterId")?.Value;
            if (string.IsNullOrEmpty(masterIdClaim) || !int.TryParse(masterIdClaim, out var masterId))
                return Unauthorized(new { message = "Not authorized" });

            var hasPin = await _authService.HasPinAsync(masterId);
            return Ok(new { hasPin });
        }

        [Authorize(Roles = "Master")]
        [HttpGet("location")]
        public async Task<IActionResult> GetMasterLocation()
        {
            var locationIdClaim = User.FindFirst("LocationId")?.Value;
            if (!Guid.TryParse(locationIdClaim, out var locationId))
            {
                return Unauthorized(new { message = "Location not defined" });
            }

            var location = await _context.LocationSettings
                .AsNoTracking()
                .Where(l => l.Id == locationId)
                .Select(l => new { l.Id, l.Name, l.TimeZone })
                .FirstOrDefaultAsync();

            if (location == null)
            {
                return NotFound(new { message = "Location not found" });
            }

            return Ok(location);
        }
        private void SetInfiniteSessionCookie(string refreshToken)
        {
            var cookieOptions = new CookieOptions
            {
                HttpOnly = true,
                Secure = !_environment.IsDevelopment(),
                SameSite = SameSiteMode.Lax,
                Expires = DateTime.UtcNow.AddYears(10), // 10 years
                Path = "/"
            };

            Response.Cookies.Append("MasterRefreshToken", refreshToken, cookieOptions);
        }

        private void RemoveRefreshTokenCookie()
        {
            Response.Cookies.Delete("MasterRefreshToken", new CookieOptions
            {
                HttpOnly = true,
                Secure = true,
                SameSite = SameSiteMode.Strict,
                Expires = DateTime.UtcNow.AddHours(-1)
            });
        }
    }

    public class QrLoginRequest
    {
        public string QrIdentifier { get; set; } = string.Empty;
    }

    public class MagicLoginRequest
    {
        public string MagicToken { get; set; } = string.Empty;
    }

    public class PinLoginRequest
    {
        public int MasterId { get; set; }
        public string Pin { get; set; } = string.Empty;
    }

    public class SetPinRequest
    {
        public string Pin { get; set; } = string.Empty;
    }

    public class RefreshTokenRequest
    {
        public string RefreshToken { get; set; } = string.Empty;
    }
}