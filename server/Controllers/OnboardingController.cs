// Controllers/OnboardingController.cs
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.Services;
using System.Text;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class OnboardingController : ControllerBase
    {
        private readonly IEmailService _emailService;
        private readonly ILogger<OnboardingController> _logger;

        public OnboardingController(
            IEmailService emailService,
            ILogger<OnboardingController> logger)
        {
            _emailService = emailService;
            _logger = logger;
        }

        [Authorize]
        [HttpPost("send-onboarding-data")]
        public async Task<IActionResult> SendOnboardingData([FromBody] OnboardingDataRequest request)
        {
            try
            {
                var username = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                var userEmail = User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value ?? request.UserEmail;

                var subject = $"New Onboarding Data from {request.UserName ?? username}";
                var body = new StringBuilder();
                body.AppendLine("<h2>New Onboarding Request</h2>");
                body.AppendLine($"<p><strong>User:</strong> {request.UserName ?? username}</p>");
                body.AppendLine($"<p><strong>Email:</strong> {userEmail}</p>");
                body.AppendLine($"<p><strong>Timestamp:</strong> {request.Timestamp}</p>");
                body.AppendLine("<hr/>");
                body.AppendLine("<h3>Barbers Information:</h3>");
                body.AppendLine($"<pre>{request.Barbers ?? "Not provided"}</pre>");
                body.AppendLine("<h3>Services Information:</h3>");
                body.AppendLine($"<pre>{request.Services ?? "Not provided"}</pre>");
                body.AppendLine("<h3>Additional Notes:</h3>");
                body.AppendLine($"<pre>{request.Notes ?? "None"}</pre>");

                var sent = await _emailService.SendSupportNotificationAsync(
                    subject,
                    body.ToString(),
                    replyToEmail: userEmail);

                if (!sent)
                {
                    return StatusCode(500, new { success = false, message = "Failed to send data" });
                }

                _logger.LogInformation("Onboarding data sent for user {UserEmail}", userEmail);

                return Ok(new { success = true, message = "Data sent successfully" });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error sending onboarding data");
                return StatusCode(500, new { success = false, message = "Failed to send data" });
            }
        }
    }

    public class OnboardingDataRequest
    {
        public string? UserName { get; set; }
        public string? UserEmail { get; set; }
        public string? Barbers { get; set; }
        public string? Services { get; set; }
        public string? Notes { get; set; }
        public string? Timestamp { get; set; }
    }
}
