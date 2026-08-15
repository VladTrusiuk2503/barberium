using Resend;
using server.Data;
using server.Models;
using System.Text.Json;

namespace server.Services
{
    public interface IResendService
    {
        Task<EmailSendingResult> SendEmailWithTrackingAsync(
            string toEmail,
            string subject,
            string textBody,
            string notificationType,
            int clientId,
            Guid locationId,
            string? fromDisplayName = null);
    }

    public class EmailSendingResult
    {
        public bool IsSuccess { get; set; }
        public string? MessageId { get; set; }
        public string? ErrorMessage { get; set; }
    }

    public class ResendService : IResendService
    {
        private readonly IResend _resend;
        private readonly ApplicationDbContext _context;
        private readonly ILogger<ResendService> _logger;
        private readonly string _fromEmail;

        public ResendService(
            IResend resend,
            ApplicationDbContext context,
            ILogger<ResendService> logger,
            ResendConfig resendConfig)
        {
            _resend = resend;
            _context = context;
            _logger = logger;
            _fromEmail = resendConfig?.FromEmail ?? Environment.GetEnvironmentVariable("RESEND_FROM_EMAIL") ?? "appointments@reminder.barberium.app";
            
            _logger.LogInformation("ResendService initialized - FromEmail: {FromEmail}, HasResendClient: {HasClient}", 
                _fromEmail, _resend != null);
        }

        internal static string FormatFromAddress(string? displayName, string email)
        {
            if (string.IsNullOrWhiteSpace(displayName))
                return email;

            var name = displayName.Trim().Replace("\r", "").Replace("\n", "");
            if (name.Length > 78)
                name = name[..78].TrimEnd();

            if (name.Length == 0)
                return email;

            var needsQuotes = name.IndexOfAny(['"', ',', '<', '>']) >= 0;
            if (needsQuotes)
                name = name.Replace("\"", "\\\"");

            var formattedName = needsQuotes ? $"\"{name}\"" : name;
            return $"{formattedName} <{email.Trim()}>";
        }

     public async Task<EmailSendingResult> SendEmailWithTrackingAsync(
    string toEmail,
    string subject,
    string textBody,
    string notificationType,
    int clientId,
    Guid locationId,
    string? fromDisplayName = null)
{
    try
    {
        var fromAddress = FormatFromAddress(fromDisplayName, _fromEmail);
        _logger.LogInformation("========== RESEND EMAIL SEND START ==========");
        _logger.LogInformation("To: {ToEmail}", toEmail);
        _logger.LogInformation("From: {FromAddress}", fromAddress);
        
        // Перевіряємо що email валідний
        if (string.IsNullOrEmpty(toEmail) || !toEmail.Contains("@"))
        {
            var error = $"Invalid to email: {toEmail}";
            _logger.LogError(error);
            return new EmailSendingResult
            {
                IsSuccess = false,
                ErrorMessage = error
            };
        }
        
        // ВИПРАВЛЕНО: Додаємо email в правильному форматі
        var message = new EmailMessage
        {
            From = fromAddress,
            Subject = subject,
            TextBody = textBody,
            HtmlBody = textBody?.Replace("\n", "<br/>")
        };
        
        // Додаємо email як рядок, не як об'єкт
        message.To.Add(toEmail.Trim());
        
        _logger.LogInformation("Message created. To: {To}", string.Join(", ", message.To));
        _logger.LogInformation("Calling Resend API...");
        
        try
        {
            var result = await _resend.EmailSendAsync(message);
            
// Замініть блок отримання messageId на це:
string? messageId = null;
if (result != null)
{
    // Спосіб 1: через рефлексію отримуємо Content
    var contentProperty = result.GetType().GetProperty("Content");
    if (contentProperty != null)
    {
        var contentValue = contentProperty.GetValue(result);
        if (contentValue is Guid guidValue && guidValue != Guid.Empty)
        {
            messageId = guidValue.ToString();
            _logger.LogInformation("MessageId from Content property: {MessageId}", messageId);
        }
    }
    
    // Спосіб 2: якщо result має властивість Value або Id яка є Guid
    if (string.IsNullOrEmpty(messageId))
    {
        var valueProp = result.GetType().GetProperty("Value") ?? result.GetType().GetProperty("Id");
        if (valueProp != null)
        {
            var val = valueProp.GetValue(result);
            if (val is Guid guidVal && guidVal != Guid.Empty)
            {
                messageId = guidVal.ToString();
            }
        }
    }
    
    // Спосіб 3: парсимо з рядка
    if (string.IsNullOrEmpty(messageId))
    {
        var resultString = result.ToString();
        var guidMatch = System.Text.RegularExpressions.Regex.Match(resultString, 
            @"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", 
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        
        if (guidMatch.Success)
        {
            messageId = guidMatch.Value;
        }
    }
}

            if (!string.IsNullOrEmpty(messageId))
            {
                _logger.LogInformation("Email sent successfully. MessageId: {MessageId}", messageId);
                await SaveEmailLog(messageId, toEmail, subject, notificationType, clientId, locationId, "sent", null);
                return new EmailSendingResult
                {
                    IsSuccess = true,
                    MessageId = messageId
                };
            }

            _logger.LogWarning("No valid MessageId received");
            return new EmailSendingResult
            {
                IsSuccess = false,
                ErrorMessage = "No valid MessageId received"
            };
        }
        catch (Exception apiEx)
        {
            _logger.LogError(apiEx, "Resend API error: {Message}", apiEx.Message);
            await SaveEmailLog("failed", toEmail, subject, notificationType, clientId, locationId, "failed", apiEx.Message);
            
            return new EmailSendingResult
            {
                IsSuccess = false,
                ErrorMessage = apiEx.Message
            };
        }
    }
    catch (Exception ex)
    {
        _logger.LogError(ex, "Critical error in SendEmailWithTrackingAsync");
        return new EmailSendingResult
        {
            IsSuccess = false,
            ErrorMessage = ex.Message
        };
    }
}
        
        private async Task SaveEmailLog(string messageId, string toEmail, string subject, string notificationType, int clientId, Guid locationId, string status, string? errorMessage)
        {
            try
            {
                if (_context.EmailLogs != null)
                {
                    _context.EmailLogs.Add(new EmailLog
                    {
                        MessageId = messageId,
                        ToEmail = toEmail,
                        Subject = subject,
                        NotificationType = notificationType,
                        ClientId = clientId,
                        LocationId = locationId,
                        SentAt = DateTime.UtcNow,
                        Status = status,
                        ErrorMessage = errorMessage
                    });
                    await _context.SaveChangesAsync();
                    _logger.LogInformation("Email log saved to database. Status: {Status}", status);
                }
            }
            catch (Exception dbEx)
            {
                _logger.LogError(dbEx, "Failed to save email log to database");
            }
        }
    }
}