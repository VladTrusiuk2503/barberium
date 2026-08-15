using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Services;

public interface IPaymentLogService
{
    Task LogPaymentEventAsync(Guid userId, string eventType, object metadata);
}

public class PaymentLogService : IPaymentLogService
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<PaymentLogService> _logger;

    public PaymentLogService(ApplicationDbContext context, ILogger<PaymentLogService> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task LogPaymentEventAsync(Guid userId, string eventType, object metadata)
    {
        try
        {
            var log = new PaymentLog
            {
                UserId = userId,
                EventType = eventType,
                Metadata = JsonSerializer.Serialize(metadata),
                CreatedAt = DateTime.UtcNow,
            };

            _context.PaymentLogs.Add(log);
            await _context.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to log payment event {EventType} for user {UserId}", eventType, userId);
        }
    }
}
