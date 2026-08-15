using System.Data;
using System.Text;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
namespace server.Services
{
    public interface IExportService
    {
        Task<byte[]> ExportDataAsync(string dataType, Guid locationId);
        Task<byte[]> ExportDataWithFiltersAsync(ExportRequest request);
        Task<bool> ValidateLocationAccessAsync(Guid userId, Guid locationId);
    }
    public class ExportService : IExportService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<ExportService> _logger;
        public ExportService(ApplicationDbContext context, ILogger<ExportService> logger)
        {
            _context = context;
            _logger = logger;
        }
        public async Task<byte[]> ExportDataAsync(string dataType, Guid locationId)
        {
            var locationExists = await _context.LocationSettings
                .AnyAsync(l => l.Id == locationId);
            if (!locationExists)
            {
                _logger.LogError($"Location {locationId} does not exist");
                throw new ArgumentException($"Location with ID {locationId} does not exist");
            }
            return dataType.ToLower() switch
            {
                "clients" => await ExportClientsAsync(locationId),
                "services" => await ExportServicesAsync(locationId),
                "masters" => await ExportMastersAsync(locationId),
                "bookings" => await ExportBookingsAsync(locationId),
                _ => throw new ArgumentException($"Unknown data type: {dataType}")
            };
        }
        public async Task<byte[]> ExportDataWithFiltersAsync(ExportRequest request)
        {
            _logger.LogInformation($"Exporting {request.DataType} with filters for location {request.LocationId}");
            return await ExportDataAsync(request.DataType, request.LocationId);
        }
        private async Task<byte[]> ExportClientsAsync(Guid locationId)
        {
            _logger.LogInformation($"Exporting clients for location {locationId}");
            var clients = await _context.Clients
                .Where(c => c.LocationId == locationId)
                .OrderBy(c => c.Id)
                .Select(c => new
                {
                    c.Id,
                    c.FullName,
                    c.Email,
                    Phone = c.PhoneNumber,
                    LocationName = c.Location != null ? c.Location.Name : "Unknown",
                    LastVisitDate = c.LastBookingDate
                })
                .ToListAsync();
            var headers = new[] { "ID", "Full Name", "Email", "Phone", "Location", "Last Visit Date" };
            var data = clients.Select(c => new List<string>
                {
                    c.Id.ToString(),
                    c.FullName ?? "",
                    c.Email ?? "",
                    c.Phone ?? "",
                    c.LocationName ?? "",
                    c.LastVisitDate?.ToString("yyyy-MM-dd") ?? ""
                }).ToList();
            return GenerateCsv(headers, data);
        }
        private async Task<byte[]> ExportServicesAsync(Guid locationId)
        {
            _logger.LogInformation($"Exporting services for location {locationId}");
            var services = await _context.Services
                .Where(s => s.LocationId == locationId)
                .OrderBy(s => s.Id)
                .Select(s => new
                {
                    s.Id,
                    s.Name,
                    s.Description,
                    s.Price,
                    s.DurationMinutes,
                    LocationName = s.Location != null ? s.Location.Name : "Unknown"
                })
                .ToListAsync();
            var headers = new[] { "ID", "Name", "Description", "Price", "Duration (minutes)", "Location" };
            var data = services.Select(s => new List<string>
            {
                s.Id.ToString(),
                s.Name ?? "",
                s.Description ?? "",
                s.Price.ToString("F2"),
                s.DurationMinutes.ToString(),
                s.LocationName ?? ""
            }).ToList();
            return GenerateCsv(headers, data);
        }
        private async Task<byte[]> ExportMastersAsync(Guid locationId)
        {
            _logger.LogInformation($"Exporting masters for location {locationId}");
            var masters = await _context.Masters
                .Where(m => m.LocationId == locationId)
                .OrderBy(m => m.Id)
                .Select(m => new
                {
                    m.Id,
                    FullName = m.Name,
                    Specialization = "General",
                    LocationName = m.Location != null ? m.Location.Name : "Unknown",
                    m.IsActive
                })
                .ToListAsync();
            var headers = new[] { "ID", "Full Name", "Specialization", "Location", "Active" };
            var data = masters.Select(m => new List<string>
            {
                m.Id.ToString(),
                m.FullName ?? "",
                m.Specialization ?? "",
                m.LocationName ?? "",
                m.IsActive ? "Yes" : "No"
            }).ToList();
            return GenerateCsv(headers, data);
        }
        private async Task<byte[]> ExportBookingsAsync(Guid locationId)
        {
            _logger.LogInformation($"Exporting bookings for location {locationId}");
            var oneYearAgo = DateTime.UtcNow.AddYears(-1);
            var bookings = await _context.Bookings
                .Where(b => b.LocationId == locationId && b.StartTime >= oneYearAgo)
                .Include(b => b.Client)
                .Include(b => b.Master)
                .Include(b => b.BookingServices)
                    .ThenInclude(bs => bs.Service)
                .OrderByDescending(b => b.StartTime)
                .Select(b => new
                {
                    b.Id,
                    ClientName = b.Client != null ? b.Client.FullName : "",
                    ServiceName = string.Join(", ", b.BookingServices.Select(bs => bs.Service.Name)),
                    MasterName = b.Master != null ? b.Master.Name : "Unknown",
                    BookingDateTime = b.StartTime.ToString("yyyy-MM-dd HH:mm:ss"),
                    b.Status,
                    b.TotalPrice,
                    LocationName = b.Location != null ? b.Location.Name : "Unknown"
                })
                .ToListAsync();
            var headers = new[] { "ID", "Client Name", "Service Name", "Master Name", "Booking Date/Time", "Status", "Total Price", "Location" };
            var data = bookings.Select(b => new List<string>
            {
                b.Id.ToString(),
                b.ClientName ?? "",
                b.ServiceName ?? "",
                b.MasterName ?? "",
                b.BookingDateTime,
                b.Status.ToString(),
                b.TotalPrice.ToString("F2"),
                b.LocationName ?? ""
            }).ToList();
            return GenerateCsv(headers, data);
        }
        public async Task<bool> ValidateLocationAccessAsync(Guid userId, Guid locationId)
        {
            try
            {
                var hasAccess = await _context.UserLocations
                    .AnyAsync(ul => ul.UserId == userId && ul.LocationId == locationId);
                _logger.LogInformation($"User {userId} access to location {locationId}: {hasAccess}");
                return hasAccess;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error checking access for user {userId} to location {locationId}");
                return false;
            }
        }
        private byte[] GenerateCsv(string[] headers, List<List<string>> data)
        {
            var sb = new StringBuilder();
            sb.AppendLine(string.Join(",", headers.Select(h => EscapeCsvField(h))));
            foreach (var row in data)
            {
                sb.AppendLine(string.Join(",", row.Select(field => EscapeCsvField(field))));
            }
            return Encoding.UTF8.GetBytes(sb.ToString());
        }
        private string EscapeCsvField(string field)
        {
            if (string.IsNullOrEmpty(field))
                return "\"\"";
            if (field.Contains(",") || field.Contains("\"") || field.Contains("\n") || field.Contains("\r"))
            {
                return $"\"{field.Replace("\"", "\"\"")}\"";
            }
            return field;
        }
    }
}