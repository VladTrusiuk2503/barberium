using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using server.Data;
using server.Models;
using WebPush;

namespace server.Services
{
    public class VapidSettings
    {
        public string PublicKey { get; set; } = string.Empty;
        public string PrivateKey { get; set; } = string.Empty;
        public string Subject { get; set; } = "mailto:support@barberium.app";
    }

    public interface IWebPushService
    {
        string GetPublicKey();
        Task SaveSubscriptionAsync(int masterId, string endpoint, string p256dh, string auth);
        Task RemoveSubscriptionAsync(int masterId, string endpoint);
        Task NotifyMasterAsync(int masterId, string title, string body, string? url = null);
    }

    public class WebPushService : IWebPushService
    {
        private readonly ApplicationDbContext _context;
        private readonly VapidSettings _vapid;
        private readonly ILogger<WebPushService> _logger;
        private readonly VapidDetails _vapidDetails;

        public WebPushService(
            ApplicationDbContext context,
            IOptions<VapidSettings> vapidOptions,
            ILogger<WebPushService> logger)
        {
            _context = context;
            _vapid = vapidOptions.Value;
            _logger = logger;
            _vapidDetails = new VapidDetails(
                string.IsNullOrWhiteSpace(_vapid.Subject) ? "mailto:support@barberium.app" : _vapid.Subject,
                _vapid.PublicKey,
                _vapid.PrivateKey);
        }

        public string GetPublicKey() => _vapid.PublicKey;

        public async Task SaveSubscriptionAsync(int masterId, string endpoint, string p256dh, string auth)
        {
            var existing = await _context.MasterPushSubscriptions
                .FirstOrDefaultAsync(s => s.MasterId == masterId && s.Endpoint == endpoint);

            if (existing != null)
            {
                existing.P256dh = p256dh;
                existing.Auth = auth;
                existing.LastUsedAt = DateTime.UtcNow;
            }
            else
            {
                _context.MasterPushSubscriptions.Add(new MasterPushSubscription
                {
                    MasterId = masterId,
                    Endpoint = endpoint,
                    P256dh = p256dh,
                    Auth = auth,
                    CreatedAt = DateTime.UtcNow,
                    LastUsedAt = DateTime.UtcNow
                });
            }

            await _context.SaveChangesAsync();
        }

        public async Task RemoveSubscriptionAsync(int masterId, string endpoint)
        {
            var rows = await _context.MasterPushSubscriptions
                .Where(s => s.MasterId == masterId && s.Endpoint == endpoint)
                .ToListAsync();
            if (rows.Count == 0) return;
            _context.MasterPushSubscriptions.RemoveRange(rows);
            await _context.SaveChangesAsync();
        }

        public async Task NotifyMasterAsync(int masterId, string title, string body, string? url = null)
        {
            if (string.IsNullOrWhiteSpace(_vapid.PublicKey) || string.IsNullOrWhiteSpace(_vapid.PrivateKey))
            {
                return;
            }

            var subscriptions = await _context.MasterPushSubscriptions
                .Where(s => s.MasterId == masterId)
                .ToListAsync();

            if (subscriptions.Count == 0) return;

            var payload = JsonSerializer.Serialize(new
            {
                title,
                body,
                url = url ?? "/master/dashboard",
                tag = $"master-{masterId}"
            });

            var client = new WebPushClient();
            var stale = new List<MasterPushSubscription>();

            foreach (var sub in subscriptions)
            {
                try
                {
                    var pushSub = new PushSubscription(sub.Endpoint, sub.P256dh, sub.Auth);
                    await client.SendNotificationAsync(pushSub, payload, _vapidDetails);
                    sub.LastUsedAt = DateTime.UtcNow;
                }
                catch (WebPushException ex) when (ex.StatusCode is System.Net.HttpStatusCode.Gone
                    or System.Net.HttpStatusCode.NotFound)
                {
                    stale.Add(sub);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to send web push to master {MasterId}", masterId);
                }
            }

            if (stale.Count > 0)
            {
                _context.MasterPushSubscriptions.RemoveRange(stale);
            }

            await _context.SaveChangesAsync();
        }
    }
}
