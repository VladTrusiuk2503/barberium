using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Services
{
    public interface IPublicApiService
    {
        Task<bool> LocationExistsAsync(Guid locationId);
        Task<object?> GetLocationInfoAsync(Guid locationId);
        Task<object> GetBookingsAsync(Guid locationId, PublicBookingsQuery query);
        Task<object?> GetBookingByIdAsync(Guid locationId, Guid bookingId);
        Task<object> GetClientsAsync(Guid locationId, PublicClientsQuery query);
        Task<List<object>> GetServicesAsync(Guid locationId);
        Task<List<object>> GetMastersAsync(Guid locationId);
    }

    public class PublicApiService : IPublicApiService
    {
        private const int MaxPageSize = 200;

        private readonly ApplicationDbContext _context;

        public PublicApiService(ApplicationDbContext context)
        {
            _context = context;
        }

        public Task<bool> LocationExistsAsync(Guid locationId) =>
            _context.LocationSettings.AnyAsync(l => l.Id == locationId);

        public async Task<object?> GetLocationInfoAsync(Guid locationId)
        {
            var location = await _context.LocationSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == locationId);

            if (location == null)
                return null;

            return new
            {
                location.Id,
                location.Name,
                location.Address,
                location.Phone,
                location.Email,
                location.TimeZone,
                location.Slug,
                Status = location.Status.ToString(),
                location.BufferTime,
            };
        }

        public async Task<object> GetBookingsAsync(Guid locationId, PublicBookingsQuery query)
        {
            var bookingsQuery = _context.Bookings
                .AsNoTracking()
                .Where(b => b.LocationId == locationId);

            if (query.StartDate.HasValue)
            {
                var start = DateTime.SpecifyKind(query.StartDate.Value, DateTimeKind.Utc);
                bookingsQuery = bookingsQuery.Where(b => b.EndTime > start);
            }

            if (query.EndDate.HasValue)
            {
                var end = DateTime.SpecifyKind(query.EndDate.Value, DateTimeKind.Utc);
                bookingsQuery = bookingsQuery.Where(b => b.StartTime < end);
            }

            if (!string.IsNullOrWhiteSpace(query.Status) &&
                Enum.TryParse<Booking.StatusType>(query.Status, true, out var status))
            {
                bookingsQuery = bookingsQuery.Where(b => b.Status == status);
            }

            if (query.MasterId.HasValue)
                bookingsQuery = bookingsQuery.Where(b => b.MasterId == query.MasterId.Value);

            if (query.UpdatedSince.HasValue)
            {
                var since = DateTime.SpecifyKind(query.UpdatedSince.Value, DateTimeKind.Utc);
                bookingsQuery = bookingsQuery.Where(b => b.UpdatedAt >= since);
            }

            bookingsQuery = bookingsQuery.OrderByDescending(b => b.StartTime);

            var usePagination = query.PageSize > 0;
            if (usePagination)
            {
                var page = Math.Max(1, query.Page);
                var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);
                var totalCount = await bookingsQuery.CountAsync();
                var items = await ProjectBookings(bookingsQuery
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize))
                    .ToListAsync();

                return new
                {
                    items,
                    totalCount,
                    page,
                    pageSize,
                    totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
                };
            }

            return await ProjectBookings(bookingsQuery).ToListAsync();
        }

        public async Task<object?> GetBookingByIdAsync(Guid locationId, Guid bookingId)
        {
            var booking = await ProjectBookings(
                _context.Bookings.AsNoTracking().Where(b => b.LocationId == locationId && b.Id == bookingId))
                .FirstOrDefaultAsync();

            return booking;
        }

        public async Task<object> GetClientsAsync(Guid locationId, PublicClientsQuery query)
        {
            var clientsQuery = _context.Clients
                .AsNoTracking()
                .Where(c => c.LocationId == locationId);

            if (!string.IsNullOrWhiteSpace(query.Search))
            {
                var search = query.Search.Trim().ToLower();
                clientsQuery = clientsQuery.Where(c =>
                    c.FullName.ToLower().Contains(search) ||
                    c.PhoneNumber.Contains(search) ||
                    (c.Email != null && c.Email.ToLower().Contains(search)));
            }

            if (query.UpdatedSince.HasValue)
            {
                var since = DateTime.SpecifyKind(query.UpdatedSince.Value, DateTimeKind.Utc);
                clientsQuery = clientsQuery.Where(c =>
                    (c.LastBookingDate != null && c.LastBookingDate >= since) ||
                    c.Bookings.Any(b => b.UpdatedAt >= since));
            }

            clientsQuery = clientsQuery.OrderByDescending(c => c.LastBookingDate ?? DateTime.MinValue);

            var projection = clientsQuery.Select(c => new
            {
                c.Id,
                c.FullName,
                c.PhoneNumber,
                c.Email,
                c.BookingsCount,
                c.LastBookingDate,
                c.LocationId,
            });

            var usePagination = query.PageSize > 0;
            if (usePagination)
            {
                var page = Math.Max(1, query.Page);
                var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);
                var totalCount = await projection.CountAsync();
                var items = await projection
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize)
                    .ToListAsync();

                return new
                {
                    items,
                    totalCount,
                    page,
                    pageSize,
                    totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
                };
            }

            return await projection.Take(MaxPageSize).ToListAsync();
        }

        public async Task<List<object>> GetServicesAsync(Guid locationId)
        {
            return await _context.Services
                .AsNoTracking()
                .Where(s => s.LocationId == locationId && s.IsActive)
                .OrderBy(s => s.Name)
                .Select(s => (object)new
                {
                    s.Id,
                    s.Name,
                    s.Description,
                    s.Price,
                    s.DurationMinutes,
                    s.IsActive,
                    s.CreatedAt,
                    s.UpdatedAt,
                    MasterIds = s.ServiceMasters.Select(sm => sm.MasterId).ToList(),
                })
                .ToListAsync();
        }

        public async Task<List<object>> GetMastersAsync(Guid locationId)
        {
            return await _context.Masters
                .AsNoTracking()
                .Where(m => m.LocationId == locationId && m.IsActive)
                .OrderBy(m => m.Name)
                .Select(m => (object)new
                {
                    m.Id,
                    m.Name,
                    m.AvatarUrl,
                    m.IsActive,
                    ServiceIds = m.ServiceMasters.Select(sm => sm.ServiceId).ToList(),
                })
                .ToListAsync();
        }

        private static IQueryable<PublicBookingDto> ProjectBookings(IQueryable<Booking> query) =>
            query.Select(b => new PublicBookingDto
            {
                Id = b.Id,
                StartTime = b.StartTime,
                EndTime = b.EndTime,
                Status = b.Status.ToString(),
                TotalPrice = b.TotalPrice,
                ClientId = b.ClientId,
                Client = b.Client == null ? null : new PublicBookingClientDto
                {
                    Id = b.Client.Id,
                    FullName = b.Client.FullName,
                    PhoneNumber = b.Client.PhoneNumber,
                    Email = b.Client.Email,
                },
                MasterId = b.MasterId,
                MasterName = b.Master != null ? b.Master.Name : null,
                PromoCode = b.PromoCode,
                CreatedAt = b.CreatedAt,
                UpdatedAt = b.UpdatedAt,
                Services = b.BookingServices.Select(bs => new PublicBookingServiceDto
                {
                    ServiceId = bs.ServiceId,
                    ServiceName = bs.Service != null ? bs.Service.Name : null,
                    Price = bs.Price,
                    DurationMinutes = bs.Service != null ? bs.Service.DurationMinutes : 0,
                }).ToList(),
            });
    }

    public class PublicBookingDto
    {
        public Guid Id { get; set; }
        public DateTime StartTime { get; set; }
        public DateTime EndTime { get; set; }
        public string Status { get; set; } = string.Empty;
        public decimal TotalPrice { get; set; }
        public int? ClientId { get; set; }
        public PublicBookingClientDto? Client { get; set; }
        public int MasterId { get; set; }
        public string? MasterName { get; set; }
        public string? PromoCode { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
        public List<PublicBookingServiceDto> Services { get; set; } = new();
    }

    public class PublicBookingClientDto
    {
        public int Id { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string PhoneNumber { get; set; } = string.Empty;
        public string? Email { get; set; }
    }

    public class PublicBookingServiceDto
    {
        public int ServiceId { get; set; }
        public string? ServiceName { get; set; }
        public decimal Price { get; set; }
        public int DurationMinutes { get; set; }
    }
}
