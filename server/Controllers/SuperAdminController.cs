using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Constants;
using server.Data;
using server.Models;
using server.Services;

namespace server.Controllers;

[Route("api/superadmin")]
[ApiController]
[Authorize(Roles = UserRoles.SuperAdmin)]
public class SuperAdminController : ControllerBase
{
    private const int MaxImportRows = 500;
    private const int DefaultDiscountPercent = 0;
    private const int InviteValidDays = 90;

    private static readonly string[] ShopNameHeaders =
        ["barbershopname", "barbershop_name", "shopname", "shop_name", "name", "businessname", "business_name"];
    private static readonly string[] AddressHeaders =
        ["fulladdress", "full_address", "address", "street", "location"];
    private static readonly string[] TimeZoneHeaders =
        ["timezone", "time_zone", "tz", "iana"];

    private readonly ApplicationDbContext _context;
    private readonly IAuthService _authService;
    private readonly IWebHostEnvironment _environment;
    private readonly IConfiguration _configuration;
    private readonly ITimeZoneHelper _timeZoneHelper;

    public SuperAdminController(
        ApplicationDbContext context,
        IAuthService authService,
        IWebHostEnvironment environment,
        IConfiguration configuration,
        ITimeZoneHelper timeZoneHelper)
    {
        _context = context;
        _authService = authService;
        _environment = environment;
        _configuration = configuration;
        _timeZoneHelper = timeZoneHelper;
    }

    [HttpGet("users")]
    public async Task<ActionResult<IEnumerable<SuperAdminUserListItem>>> ListUsers(
        [FromQuery] string? search = null,
        [FromQuery] int limit = 50)
    {
        limit = Math.Clamp(limit, 1, 100);
        var query = _context.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(u =>
                u.Username.ToLower().Contains(term) ||
                u.Email.ToLower().Contains(term));
        }

        var users = await query
            .OrderByDescending(u => u.LastActivityDate ?? u.CreatedAt)
            .Take(limit)
            .Select(u => new SuperAdminUserListItem
            {
                Id = u.Id,
                Username = u.Username,
                Email = u.Email,
                Role = u.Role,
                SubscriptionStatus = u.SubscriptionStatus,
                TrialEndDate = u.TrialEndDate,
                LocationCount = u.UserLocations.Count,
                LastActivityDate = u.LastActivityDate
            })
            .ToListAsync();

        return Ok(users);
    }

    [HttpPost("impersonate")]
    public async Task<ActionResult<AuthResponse>> Impersonate([FromBody] ImpersonateRequest request)
    {
        var superAdminId = GetCurrentUserId();
        if (superAdminId == Guid.Empty)
            return Unauthorized();

        User? target = null;
        if (request.UserId.HasValue && request.UserId.Value != Guid.Empty)
        {
            target = await _context.Users
                .Include(u => u.UserLocations)
                .FirstOrDefaultAsync(u => u.Id == request.UserId.Value);
        }
        else if (!string.IsNullOrWhiteSpace(request.Username))
        {
            var username = request.Username.Trim();
            target = await _context.Users
                .Include(u => u.UserLocations)
                .FirstOrDefaultAsync(u => u.Username == username);
        }
        else if (!string.IsNullOrWhiteSpace(request.Email))
        {
            var email = request.Email.Trim().ToLowerInvariant();
            target = await _context.Users
                .Include(u => u.UserLocations)
                .FirstOrDefaultAsync(u => u.Email == email);
        }

        if (target == null)
            return NotFound(new { message = "User not found." });

        if (target.Role == UserRoles.SuperAdmin)
            return BadRequest(new { message = "Cannot impersonate another SuperAdmin." });

        if (target.UserLocations == null || !target.UserLocations.Any())
            return BadRequest(new { message = "User has no locations. Complete onboarding first." });

        var authResult = await _authService.ImpersonateAsync(superAdminId, target);
        SetSessionCookie(authResult.RefreshToken);

        return Ok(new AuthResponse
        {
            Token = authResult.Token,
            Username = authResult.Username,
            Role = authResult.Role
        });
    }

    [HttpGet("lead-invites")]
    public async Task<ActionResult<IEnumerable<LeadInviteListItem>>> ListLeadInvites(
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        [FromQuery] int limit = 200)
    {
        limit = Math.Clamp(limit, 1, 500);
        var now = DateTime.UtcNow;
        var invites = await _context.LeadInvites.AsNoTracking()
            .OrderByDescending(i => i.CreatedAt)
            .Take(2000)
            .ToListAsync();

        var filter = string.IsNullOrWhiteSpace(status) ? "all" : status.Trim();
        IEnumerable<LeadInvite> filtered = filter.ToLowerInvariant() switch
        {
            "pending" => invites.Where(i =>
                i.Status == LeadInviteStatuses.Pending && i.ExpiresAt >= now),
            "expired" => invites.Where(i =>
                i.Status != LeadInviteStatuses.Claimed && i.ExpiresAt < now),
            "claimed" => invites.Where(i => i.Status == LeadInviteStatuses.Claimed),
            _ => invites
        };

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            filtered = filtered.Where(i =>
                i.ShopName.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                i.Address.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                i.Token.Contains(term, StringComparison.OrdinalIgnoreCase));
        }

        var frontendBase = GetFrontendBaseUrl();
        return Ok(filtered.Take(limit).Select(i => ToListItem(i, frontendBase, now)));
    }

    [HttpDelete("lead-invites/cleanup")]
    public async Task<ActionResult<object>> CleanupLeadInvites()
    {
        var now = DateTime.UtcNow;
        var toDelete = await _context.LeadInvites
            .Where(i =>
                i.Status == LeadInviteStatuses.Claimed ||
                i.ExpiresAt < now)
            .ToListAsync();

        if (toDelete.Count > 0)
        {
            _context.LeadInvites.RemoveRange(toDelete);
            await _context.SaveChangesAsync();
        }

        return Ok(new { deleted = toDelete.Count });
    }

    [HttpDelete("lead-invites/{id:guid}")]
    public async Task<ActionResult> DeleteLeadInvite(Guid id)
    {
        var invite = await _context.LeadInvites.FindAsync(id);
        if (invite == null)
            return NotFound(new { message = "Invite not found." });

        _context.LeadInvites.Remove(invite);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("lead-invites/import")]
    [RequestSizeLimit(2_000_000)]
    public async Task<ActionResult<LeadInviteImportResult>> ImportLeadInvites(IFormFile file)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "Upload a CSV file." });

        if (!file.FileName.EndsWith(".csv", StringComparison.OrdinalIgnoreCase) &&
            file.ContentType is not ("text/csv" or "application/vnd.ms-excel" or "text/plain" or "application/octet-stream"))
        {
            return BadRequest(new { message = "File must be a .csv" });
        }

        await using var stream = file.OpenReadStream();
        List<string> columns;
        List<List<string>> rows;
        try
        {
            (columns, rows) = ParseCsv(stream);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        var shopIdx = FindColumnIndex(columns, ShopNameHeaders);
        var addressIdx = FindColumnIndex(columns, AddressHeaders);
        var tzIdx = FindColumnIndex(columns, TimeZoneHeaders);

        if (shopIdx < 0 || addressIdx < 0 || tzIdx < 0)
        {
            return BadRequest(new
            {
                message = "CSV must include columns: BarbershopName, FullAddress, TimeZone " +
                          "(headers are flexible: shop_name, address, timezone, etc.)."
            });
        }

        var result = new LeadInviteImportResult();
        var now = DateTime.UtcNow;
        var expiresAt = now.AddDays(InviteValidDays);
        var frontendBase = GetFrontendBaseUrl();
        var toInsert = new List<LeadInvite>();

        for (var i = 0; i < rows.Count; i++)
        {
            var row = rows[i];
            var rowNum = i + 2;

            string GetCell(int idx) =>
                idx >= 0 && idx < row.Count ? row[idx].Trim() : string.Empty;

            var shopName = GetCell(shopIdx);
            var address = GetCell(addressIdx);
            var timeZone = GetCell(tzIdx);

            if (string.IsNullOrWhiteSpace(shopName) &&
                string.IsNullOrWhiteSpace(address) &&
                string.IsNullOrWhiteSpace(timeZone))
            {
                result.Skipped++;
                continue;
            }

            if (string.IsNullOrWhiteSpace(shopName) ||
                string.IsNullOrWhiteSpace(address) ||
                string.IsNullOrWhiteSpace(timeZone))
            {
                result.Skipped++;
                result.Errors.Add($"Row {rowNum}: missing BarbershopName, FullAddress, or TimeZone.");
                continue;
            }

            if (!_timeZoneHelper.IsValidTimeZone(timeZone))
            {
                result.Skipped++;
                result.Errors.Add($"Row {rowNum}: invalid TimeZone '{timeZone}'.");
                continue;
            }

            toInsert.Add(new LeadInvite
            {
                Id = Guid.NewGuid(),
                Token = GenerateToken(),
                ShopName = shopName.Length > 200 ? shopName[..200] : shopName,
                Address = address.Length > 500 ? address[..500] : address,
                TimeZone = timeZone,
                DiscountPercent = DefaultDiscountPercent,
                Status = LeadInviteStatuses.Pending,
                ExpiresAt = expiresAt,
                CreatedAt = now
            });
        }

        if (toInsert.Count > 0)
        {
            _context.LeadInvites.AddRange(toInsert);
            await _context.SaveChangesAsync();
            result.Created = toInsert.Count;
            result.Invites = toInsert.Select(i => ToListItem(i, frontendBase, now)).ToList();
        }

        return Ok(result);
    }

    [HttpGet("lead-invites/export")]
    public async Task<IActionResult> ExportLeadInvites([FromQuery] string? status = "Pending")
    {
        var now = DateTime.UtcNow;
        var invites = await _context.LeadInvites.AsNoTracking()
            .OrderByDescending(i => i.CreatedAt)
            .Take(2000)
            .ToListAsync();

        var filter = string.IsNullOrWhiteSpace(status) ? "Pending" : status.Trim();
        IEnumerable<LeadInvite> filtered = filter.ToLowerInvariant() switch
        {
            "pending" => invites.Where(i =>
                i.Status == LeadInviteStatuses.Pending && i.ExpiresAt >= now),
            "expired" => invites.Where(i =>
                i.Status != LeadInviteStatuses.Claimed && i.ExpiresAt < now),
            "claimed" => invites.Where(i => i.Status == LeadInviteStatuses.Claimed),
            "all" => invites,
            _ => invites.Where(i =>
                i.Status == LeadInviteStatuses.Pending && i.ExpiresAt >= now)
        };

        var frontendBase = GetFrontendBaseUrl();
        var sb = new StringBuilder();
        sb.AppendLine("BarbershopName,FullAddress,TimeZone,Status,ClaimUrl,ExpiresAt");

        foreach (var invite in filtered)
        {
            var effective = ResolveStatus(invite, now);
            sb.Append(CsvEscape(invite.ShopName)).Append(',');
            sb.Append(CsvEscape(invite.Address)).Append(',');
            sb.Append(CsvEscape(invite.TimeZone)).Append(',');
            sb.Append(CsvEscape(effective)).Append(',');
            sb.Append(CsvEscape($"{frontendBase}/claim/{invite.Token}")).Append(',');
            sb.AppendLine(CsvEscape(invite.ExpiresAt.ToString("yyyy-MM-dd")));
        }

        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
        return File(bytes, "text/csv", $"lead-invites-{DateTime.UtcNow:yyyyMMdd}.csv");
    }

    private string GetFrontendBaseUrl() =>
        (_configuration["FrontendUrl"] ?? "https://barberium.app").TrimEnd('/');

    private static string ResolveStatus(LeadInvite invite, DateTime nowUtc)
    {
        if (invite.Status == LeadInviteStatuses.Claimed)
            return LeadInviteStatuses.Claimed;
        if (invite.ExpiresAt < nowUtc)
            return LeadInviteStatuses.Expired;
        return LeadInviteStatuses.Pending;
    }

    private static LeadInviteListItem ToListItem(LeadInvite invite, string frontendBase, DateTime nowUtc) => new()
    {
        Id = invite.Id,
        ShopName = invite.ShopName,
        Address = invite.Address,
        TimeZone = invite.TimeZone,
        DiscountPercent = invite.DiscountPercent,
        Status = ResolveStatus(invite, nowUtc),
        ClaimUrl = $"{frontendBase}/claim/{invite.Token}",
        ExpiresAt = invite.ExpiresAt,
        CreatedAt = invite.CreatedAt,
        ClaimedAt = invite.ClaimedAt
    };

    private static string GenerateToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(24);
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static int FindColumnIndex(List<string> columns, string[] aliases)
    {
        for (var i = 0; i < columns.Count; i++)
        {
            var normalized = columns[i].Trim().ToLowerInvariant().Replace(" ", "").Replace("-", "_");
            // also try without underscores for BarbershopName style
            var compact = normalized.Replace("_", "");
            foreach (var alias in aliases)
            {
                var a = alias.Replace("_", "");
                if (compact == a || normalized == alias)
                    return i;
            }
        }
        return -1;
    }

    private static (List<string> Columns, List<List<string>> Rows) ParseCsv(Stream stream)
    {
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
        var lines = new List<string>();
        while (!reader.EndOfStream)
        {
            var line = reader.ReadLine();
            if (line != null)
                lines.Add(line);
        }

        if (lines.Count == 0)
            throw new ArgumentException("CSV file is empty.");

        var columns = ParseCsvLine(lines[0]);
        var rows = new List<List<string>>();
        for (var i = 1; i < lines.Count; i++)
        {
            if (string.IsNullOrWhiteSpace(lines[i]))
                continue;
            rows.Add(ParseCsvLine(lines[i]));
        }

        if (rows.Count == 0)
            throw new ArgumentException("CSV has a header but no data rows.");

        if (rows.Count > MaxImportRows)
            throw new ArgumentException($"CSV has {rows.Count} rows. Maximum is {MaxImportRows}.");

        return (columns, rows);
    }

    private static List<string> ParseCsvLine(string line)
    {
        var fields = new List<string>();
        var current = new StringBuilder();
        var inQuotes = false;

        for (var i = 0; i < line.Length; i++)
        {
            var c = line[i];
            if (c == '"')
            {
                if (inQuotes && i + 1 < line.Length && line[i + 1] == '"')
                {
                    current.Append('"');
                    i++;
                }
                else
                {
                    inQuotes = !inQuotes;
                }
            }
            else if (c == ',' && !inQuotes)
            {
                fields.Add(current.ToString().Trim());
                current.Clear();
            }
            else
            {
                current.Append(c);
            }
        }

        fields.Add(current.ToString().Trim());
        return fields;
    }

    private static string CsvEscape(string value)
    {
        if (value.Contains('"') || value.Contains(',') || value.Contains('\n') || value.Contains('\r'))
            return $"\"{value.Replace("\"", "\"\"")}\"";
        return value;
    }

    private Guid GetCurrentUserId()
    {
        var claim = User.FindFirst("UserId")?.Value;
        return Guid.TryParse(claim, out var id) ? id : Guid.Empty;
    }

    private void SetSessionCookie(string refreshToken)
    {
        Response.Cookies.Append("RefreshToken", refreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = !_environment.IsDevelopment(),
            SameSite = SameSiteMode.Lax,
            Expires = DateTime.UtcNow.AddYears(10),
            Path = "/"
        });
    }
}
