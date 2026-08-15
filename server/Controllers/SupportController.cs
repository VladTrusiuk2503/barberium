using System.Net;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class SupportController : ControllerBase
    {
        private static readonly HashSet<string> AllowedCategories = new(StringComparer.OrdinalIgnoreCase)
        {
            "Billing",
            "Booking",
            "Account",
            "Bug",
            "Other"
        };

        private const int MaxMessageLength = 4000;
        private const int MaxPageUrlLength = 500;
        private const int MaxLocationNameLength = 200;

        private readonly IEmailService _emailService;
        private readonly IConfiguration _configuration;
        private readonly ILogger<SupportController> _logger;

        public SupportController(
            IEmailService emailService,
            IConfiguration configuration,
            ILogger<SupportController> logger)
        {
            _emailService = emailService;
            _configuration = configuration;
            _logger = logger;
        }

        [HttpPost("contact")]
        public async Task<IActionResult> Contact([FromBody] SupportContactRequest request)
        {
            if (request == null || string.IsNullOrWhiteSpace(request.Message))
            {
                return BadRequest(new { success = false, message = "Please describe your issue." });
            }

            var message = request.Message.Trim();
            if (message.Length > MaxMessageLength)
            {
                return BadRequest(new { success = false, message = $"Message must be at most {MaxMessageLength} characters." });
            }

            var category = string.IsNullOrWhiteSpace(request.Category) ? "Other" : request.Category.Trim();
            if (!AllowedCategories.Contains(category))
            {
                return BadRequest(new { success = false, message = "Invalid category." });
            }

            var userId = User.FindFirst("UserId")?.Value
                ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
                ?? "unknown";
            var username = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            var userEmail = User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value;
            if (string.IsNullOrWhiteSpace(userEmail) && !string.IsNullOrWhiteSpace(username) && username.Contains('@'))
            {
                userEmail = username;
            }
            var pageUrl = Truncate(request.PageUrl?.Trim(), MaxPageUrlLength);
            var locationName = Truncate(request.LocationName?.Trim(), MaxLocationNameLength);

            var supportEmail = (_configuration["SupportEmail"]
                ?? _configuration["DeveloperEmail"]
                ?? "support@barberium.app").Trim();

            var subject = $"[Support] {category} — {userEmail ?? userId}";
            var htmlBody = BuildHtmlBody(category, message, userId, userEmail, locationName, pageUrl);
            var textBody = BuildTextBody(category, message, userId, userEmail, locationName, pageUrl);

            try
            {
                var sent = await _emailService.SendSupportNotificationAsync(
                    subject,
                    htmlBody,
                    textBody,
                    replyToEmail: userEmail);

                if (!sent)
                {
                    return StatusCode(500, new
                    {
                        success = false,
                        message = $"Failed to send your message. Please email {supportEmail} directly."
                    });
                }

                _logger.LogInformation(
                    "Support request sent. Category={Category}, User={UserId}, Email={UserEmail}",
                    category,
                    userId,
                    userEmail);

                return Ok(new
                {
                    success = true,
                    message = "Your message has been sent. We'll get back to you soon.",
                    supportEmail
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending support contact request for user {UserId}", userId);
                return StatusCode(500, new
                {
                    success = false,
                    message = $"Failed to send your message. Please email {supportEmail} directly."
                });
            }
        }

        private static string BuildHtmlBody(
            string category,
            string message,
            string userId,
            string? userEmail,
            string? locationName,
            string? pageUrl)
        {
            var body = new StringBuilder();
            body.AppendLine("<h2>New Support Request</h2>");
            body.AppendLine($"<p><strong>Category:</strong> {Encode(category)}</p>");
            body.AppendLine($"<p><strong>User ID:</strong> {Encode(userId)}</p>");
            body.AppendLine($"<p><strong>Email:</strong> {Encode(userEmail ?? "unknown")}</p>");
            if (!string.IsNullOrEmpty(locationName))
            {
                body.AppendLine($"<p><strong>Location:</strong> {Encode(locationName)}</p>");
            }
            if (!string.IsNullOrEmpty(pageUrl))
            {
                body.AppendLine($"<p><strong>Page:</strong> {Encode(pageUrl)}</p>");
            }
            body.AppendLine($"<p><strong>Sent at (UTC):</strong> {DateTime.UtcNow:yyyy-MM-dd HH:mm:ss}</p>");
            body.AppendLine("<hr/>");
            body.AppendLine("<h3>Message</h3>");
            body.AppendLine($"<pre style=\"white-space:pre-wrap;font-family:inherit;\">{Encode(message)}</pre>");
            return body.ToString();
        }

        private static string BuildTextBody(
            string category,
            string message,
            string userId,
            string? userEmail,
            string? locationName,
            string? pageUrl)
        {
            var body = new StringBuilder();
            body.AppendLine("New Support Request");
            body.AppendLine();
            body.AppendLine($"Category: {category}");
            body.AppendLine($"User ID: {userId}");
            body.AppendLine($"Email: {userEmail ?? "unknown"}");
            if (!string.IsNullOrEmpty(locationName))
            {
                body.AppendLine($"Location: {locationName}");
            }
            if (!string.IsNullOrEmpty(pageUrl))
            {
                body.AppendLine($"Page: {pageUrl}");
            }
            body.AppendLine($"Sent at (UTC): {DateTime.UtcNow:yyyy-MM-dd HH:mm:ss}");
            body.AppendLine();
            body.AppendLine("Message:");
            body.AppendLine(message);
            return body.ToString();
        }

        private static string Encode(string value) => WebUtility.HtmlEncode(value);

        private static string? Truncate(string? value, int maxLength)
        {
            if (string.IsNullOrEmpty(value)) return value;
            return value.Length <= maxLength ? value : value[..maxLength];
        }
    }

    public class SupportContactRequest
    {
        public string? Category { get; set; }
        public string? Message { get; set; }
        public string? PageUrl { get; set; }
        public string? LocationName { get; set; }
    }
}
