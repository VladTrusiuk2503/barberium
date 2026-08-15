using Resend;

namespace server.Services
{
    public interface IEmailService
    {
        Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string userName);
        Task<bool> SendSupportNotificationAsync(
            string subject,
            string htmlBody,
            string? textBody = null,
            string? replyToEmail = null);
    }

    public class EmailService : IEmailService
    {
        private readonly IResend _resend;
        private readonly ResendConfig _resendConfig;
        private readonly IConfiguration _configuration;
        private readonly ILogger<EmailService> _logger;

        public EmailService(
            IResend resend,
            ResendConfig resendConfig,
            IConfiguration configuration,
            ILogger<EmailService> logger)
        {
            _resend = resend;
            _resendConfig = resendConfig;
            _configuration = configuration;
            _logger = logger;
        }

        public async Task<bool> SendPasswordResetEmailAsync(string email, string resetToken, string userName)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
                {
                    _logger.LogError("Invalid email address for password reset: {Email}", email);
                    return false;
                }

                if (string.IsNullOrEmpty(_resendConfig.ApiKey))
                {
                    _logger.LogError("Resend API key is not configured; cannot send password reset email");
                    return false;
                }

                var frontendUrl = (_configuration["FrontendUrl"] ?? "https://barberium.app").TrimEnd('/');
                var resetLink = $"{frontendUrl}/reset-password?token={resetToken}";
                var fromEmail = string.IsNullOrWhiteSpace(_resendConfig.FromEmail)
                    ? "appointments@reminder.barberium.app"
                    : _resendConfig.FromEmail;

                var htmlBody = $@"
                    <html>
                    <body style='font-family: Arial, sans-serif;'>
                        <h2>Password Reset Request</h2>
                        <p>Hello {userName},</p>
                        <p>We received a request to reset your password. Click the link below to create a new password:</p>
                        <p><a href='{resetLink}' style='display: inline-block; padding: 10px 20px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px;'>Reset Password</a></p>
                        <p>Or copy and paste this link into your browser:</p>
                        <p>{resetLink}</p>
                        <p>This link will expire in 1 hour.</p>
                        <p>If you didn't request this, please ignore this email.</p>
                        <hr />
                        <p style='font-size: 12px; color: #666;'>This is an automated message, please do not reply.</p>
                    </body>
                    </html>
                ";

                var message = new EmailMessage
                {
                    From = ResendService.FormatFromAddress("Barberium", fromEmail),
                    Subject = "Password Reset Request",
                    HtmlBody = htmlBody,
                    TextBody = $"""
                        Hello {userName},

                        We received a request to reset your password. Visit this link to create a new password:
                        {resetLink}

                        This link will expire in 1 hour.

                        If you didn't request this, please ignore this email.
                        """
                };
                message.To.Add(email.Trim());

                await _resend.EmailSendAsync(message);
                _logger.LogInformation("Password reset email sent to {Email}", email);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send password reset email to {Email}", email);
                return false;
            }
        }

        public async Task<bool> SendSupportNotificationAsync(
            string subject,
            string htmlBody,
            string? textBody = null,
            string? replyToEmail = null)
        {
            try
            {
                if (string.IsNullOrEmpty(_resendConfig.ApiKey))
                {
                    _logger.LogError("Resend API key is not configured; cannot send support notification");
                    return false;
                }

                var supportEmail = (_configuration["SupportEmail"]
                    ?? _configuration["DeveloperEmail"]
                    ?? "support@barberium.app").Trim();

                if (string.IsNullOrEmpty(supportEmail) || !supportEmail.Contains('@'))
                {
                    _logger.LogError("Invalid support email address: {SupportEmail}", supportEmail);
                    return false;
                }

                var fromEmail = string.IsNullOrWhiteSpace(_resendConfig.FromEmail)
                    ? "appointments@reminder.barberium.app"
                    : _resendConfig.FromEmail;

                var message = new EmailMessage
                {
                    From = ResendService.FormatFromAddress("Barberium Support", fromEmail),
                    Subject = subject,
                    HtmlBody = htmlBody,
                    TextBody = textBody ?? StripHtml(htmlBody)
                };
                message.To.Add(supportEmail);

                if (!string.IsNullOrWhiteSpace(replyToEmail) && replyToEmail.Contains('@'))
                {
                    message.ReplyTo = replyToEmail.Trim();
                }

                await _resend.EmailSendAsync(message);
                _logger.LogInformation("Support notification sent to {SupportEmail}. Subject: {Subject}", supportEmail, subject);
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send support notification. Subject: {Subject}", subject);
                return false;
            }
        }

        private static string StripHtml(string html)
        {
            return System.Text.RegularExpressions.Regex.Replace(html, "<[^>]+>", string.Empty)
                .Replace("&nbsp;", " ")
                .Trim();
        }
    }
}
