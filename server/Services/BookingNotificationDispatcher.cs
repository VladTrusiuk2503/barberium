using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Services
{
    public interface IBookingNotificationDispatcher
    {
        void EnqueueCreationEmail(Guid bookingId);
        void EnqueueCancellationEmail(Guid bookingId);
        void EnqueueCompletionEmail(Guid bookingId);
    }

    public class BookingNotificationDispatcher : IBookingNotificationDispatcher
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<BookingNotificationDispatcher> _logger;

        public BookingNotificationDispatcher(
            IServiceScopeFactory scopeFactory,
            ILogger<BookingNotificationDispatcher> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        public void EnqueueCreationEmail(Guid bookingId) =>
            Enqueue(bookingId, (ns, booking, client) => ns.SendCreationNotification(booking, client));

        public void EnqueueCancellationEmail(Guid bookingId) =>
            Enqueue(bookingId, (ns, booking, client) => ns.SendCancellationNotification(booking, client));

        public void EnqueueCompletionEmail(Guid bookingId) =>
            Enqueue(bookingId, (ns, booking, client) => ns.SendCompletionNotification(booking, client));

        private void Enqueue(
            Guid bookingId,
            Func<INotificationService, Booking, Client, Task> send)
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                    var notificationService = scope.ServiceProvider.GetRequiredService<INotificationService>();

                    var booking = await db.Bookings
                        .Include(b => b.Client)
                        .Include(b => b.Master)
                        .Include(b => b.Location)
                        .Include(b => b.BookingServices)
                            .ThenInclude(bs => bs.Service)
                        .FirstOrDefaultAsync(b => b.Id == bookingId);

                    if (booking?.Client == null || string.IsNullOrWhiteSpace(booking.Client.Email))
                    {
                        _logger.LogDebug(
                            "Email notification skipped for booking {BookingId}: client or email missing",
                            bookingId);
                        return;
                    }

                    await send(notificationService, booking, booking.Client);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Failed to send email notification for booking {BookingId}", bookingId);
                }
            });
        }
    }
}
