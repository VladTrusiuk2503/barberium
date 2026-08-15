using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;
using System.Security.Claims;
using System.Text.RegularExpressions;
namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class SidebarController : ControllerBase
    {
        private readonly ISidebarService _service;
        private readonly ApplicationDbContext _context;
        public SidebarController(ISidebarService service, ApplicationDbContext context)
        {
            _service = service;
            _context = context;
        }
        [HttpGet("data")]
        public async Task<ActionResult<SidebarData>> GetSidebarData()
        {
            try
            {
                var data = await _service.GetSidebarDataAsync();
                if (string.IsNullOrEmpty(data.LogoUrl))
                {
                    data.LogoUrl = "/default-logo.svg";
                }
                return Ok(data);
            }
            catch (Exception ex)
            {
                return Ok(new SidebarData
                {
                    LogoUrl = "/default-logo.svg",
                    Locations = new List<SimpleLocation>()
                });
            }
        }

        [HttpPut("booking-button-color")]
        public async Task<ActionResult<SidebarData>> UpdateBookingButtonColor(
            [FromBody] UpdateBookingButtonColorRequest request)
        {
            var username = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrEmpty(username))
            {
                return Unauthorized();
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Username == username);
            if (user == null)
            {
                return NotFound();
            }

            var color = request.BookingButtonColor?.Trim();
            if (string.IsNullOrEmpty(color))
            {
                user.BookingButtonColor = null;
            }
            else if (!Regex.IsMatch(color, "^#[0-9A-Fa-f]{6}$"))
            {
                return BadRequest(new { message = "Invalid color format. Use #RRGGBB." });
            }
            else
            {
                user.BookingButtonColor = color.ToUpperInvariant();
            }

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var data = await _service.GetSidebarDataAsync();
            if (string.IsNullOrEmpty(data.LogoUrl))
            {
                data.LogoUrl = "/default-logo.svg";
            }

            return Ok(data);
        }

        private static readonly HashSet<string> AllowedBookingFonts = new(StringComparer.OrdinalIgnoreCase)
        {
            "classic",
            "clean",
            "heritage",
            "urban",
            "refined",
            "minimal",
        };

        [HttpPut("booking-font")]
        public async Task<ActionResult<SidebarData>> UpdateBookingFont(
            [FromBody] UpdateBookingFontRequest request)
        {
            var username = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (string.IsNullOrEmpty(username))
            {
                return Unauthorized();
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Username == username);
            if (user == null)
            {
                return NotFound();
            }

            var font = request.BookingFont?.Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(font) || font == "classic")
            {
                user.BookingFont = null;
            }
            else if (!AllowedBookingFonts.Contains(font))
            {
                return BadRequest(new { message = "Invalid font selection." });
            }
            else
            {
                user.BookingFont = font;
            }

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var data = await _service.GetSidebarDataAsync();
            if (string.IsNullOrEmpty(data.LogoUrl))
            {
                data.LogoUrl = "/default-logo.svg";
            }

            return Ok(data);
        }
    }
}