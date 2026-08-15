using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Extensions;
using server.Models;
using server.Utils;

namespace server.Services
{
    public interface IClientService
    {
        Task<IEnumerable<Client>> GetAllClientsAsync(Guid? locationId);
        Task<Client> GetClientDetailsAsync(int id, Guid? locationId);
        Task<Client> CreateClientAsync(ClientCreateUpdateModel model, Guid locationId);
        Task<Client?> GetOrCreateClientByPhoneAsync(string customerName, string customerPhone, string? customerEmail, Guid locationId);
        Task<Client?> GetOrCreateClientForImportAsync(string customerName, string? customerPhone, string? customerEmail, Guid locationId);
        Task<Client> UpdateClientAsync(int id, ClientCreateUpdateModel model, Guid locationId);
        Task<bool> DeleteClientAsync(int id, Guid locationId);
        Task UpdateClientStatistics(int clientId);
    }

    public class ClientService : IClientService
    {
        private readonly ApplicationDbContext _context;

        public ClientService(ApplicationDbContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<Client>> GetAllClientsAsync(Guid? locationId = null)
        {
            var query = _context.Clients.AsQueryable();
            if (locationId.HasValue)
            {
                query = query.Where(c => c.LocationId == locationId.Value);
            }
            return await query
                .Select(c => new Client
                {
                    Id = c.Id,
                    FullName = c.FullName,
                    PhoneNumber = c.PhoneNumber,
                    Email = c.Email, // ������ email
                    BookingsCount = c.BookingsCount,
                    LastBookingDate = c.LastBookingDate,
                    LocationId = c.LocationId
                })
                .OrderBy(c => c.FullName)
                .ToListAsync();
        }

        public async Task<Client> GetClientDetailsAsync(int id, Guid? locationId = null)
        {
            try
            {
                Console.WriteLine($"=== DEBUG GetClientDetailsAsync ===");
                Console.WriteLine($"Client ID: {id}, LocationId: {locationId}");

                var client = await _context.Clients
                    .Where(c => c.Id == id && (!locationId.HasValue || c.LocationId == locationId.Value))
                    .FirstOrDefaultAsync();

                if (client == null)
                {
                    Console.WriteLine($"Client not found: {id}");
                    return null;
                }

                Console.WriteLine($"Found client: {client.FullName}");

                var bookings = await _context.Bookings
                    .Where(b => b.ClientId == id && (!locationId.HasValue || b.LocationId == locationId.Value))
                    .Include(b => b.Master)
                    .Include(b => b.BookingServices)
                        .ThenInclude(bs => bs.Service)
                    .Select(b => new Booking
                    {
                        Id = b.Id,
                        ClientId = b.ClientId,
                        StartTime = b.StartTime,
                        EndTime = b.EndTime,
                        MasterId = b.MasterId,
                        Master = b.Master != null ? new Master
                        {
                            Id = b.Master.Id,
                            Name = b.Master.Name,
                            AvatarUrl = b.Master.AvatarUrl,
                            IsActive = b.Master.IsActive,
                        } : null,
                        TotalPrice = b.TotalPrice,
                        Status = b.Status,
                        BookingServices = b.BookingServices.Select(bs => new Models.BookingService
                        {
                            Id = bs.Id,
                            BookingId = bs.BookingId,
                            ServiceId = bs.ServiceId,
                            Price = bs.Price,
                            Service = bs.Service != null ? new Service
                            {
                                Id = bs.Service.Id,
                                Name = bs.Service.Name,
                                Price = bs.Service.Price
                            } : null
                        }).ToList(),
                        PromoCode = b.PromoCode,
                        CreatedAt = b.CreatedAt,
                        UpdatedAt = b.UpdatedAt
                    })
                    .OrderByDescending(b => b.StartTime)
                    .ToListAsync();

                Console.WriteLine($"Found bookings: {bookings.Count}");

                // Update statistics if they don't match
                if (client.BookingsCount != bookings.Count ||
                    (bookings.Any() && client.LastBookingDate != bookings.First().StartTime) ||
                    (!bookings.Any() && client.LastBookingDate != null))
                {
                    client.BookingsCount = bookings.Count;
                    client.LastBookingDate = bookings.FirstOrDefault()?.StartTime;
                    await _context.SaveChangesAsync();
                    Console.WriteLine($"Updated client statistics: Count={client.BookingsCount}, LastDate={client.LastBookingDate}");
                }

                var result = new Client
                {
                    Id = client.Id,
                    FullName = client.FullName,
                    PhoneNumber = client.PhoneNumber,
                    Email = client.Email, // ������ email
                    BookingsCount = client.BookingsCount,
                    LastBookingDate = client.LastBookingDate,
                    LocationId = client.LocationId,
                    Bookings = bookings
                };

                return result;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error in GetClientDetailsAsync: {ex.Message}");
                throw;
            }
        }

        public async Task<Client> CreateClientAsync(ClientCreateUpdateModel model, Guid locationId)
        {
            var normalizedPhone = PhoneNumberHelper.NormalizeForStorage(model.PhoneNumber);
            var existing = await _context.Clients.FindByPhoneAsync(normalizedPhone, locationId)
                ?? await _context.Clients.FindByPhoneAsync(normalizedPhone);

            if (existing != null)
            {
                existing.FullName = model.FullName;
                existing.Email = model.Email;
                if (!PhoneNumberHelper.AreEquivalent(existing.PhoneNumber, normalizedPhone))
                    existing.PhoneNumber = normalizedPhone;
                await _context.SaveChangesAsync();
                return existing;
            }

            var client = new Client
            {
                FullName = model.FullName,
                PhoneNumber = normalizedPhone,
                Email = model.Email,
                BookingsCount = 0,
                LastBookingDate = null,
                LocationId = locationId,
                Bookings = new List<Booking>()
            };

            _context.Clients.Add(client);
            await _context.SaveChangesAsync();
            return client;
        }

        public async Task<Client?> GetOrCreateClientByPhoneAsync(
            string customerName,
            string customerPhone,
            string? customerEmail,
            Guid locationId)
        {
            if (string.IsNullOrWhiteSpace(customerName) || string.IsNullOrWhiteSpace(customerPhone))
                return null;

            var normalizedPhone = PhoneNumberHelper.NormalizeForStorage(customerPhone);
            var existing = await _context.Clients.FindByPhoneAsync(normalizedPhone, locationId)
                ?? await _context.Clients.FindByPhoneAsync(normalizedPhone);

            if (existing != null)
            {
                existing.FullName = customerName;
                if (!string.IsNullOrEmpty(customerEmail))
                    existing.Email = customerEmail;
                if (!PhoneNumberHelper.AreEquivalent(existing.PhoneNumber, normalizedPhone))
                    existing.PhoneNumber = normalizedPhone;
                await _context.SaveChangesAsync();
                return existing;
            }

            var locationExists = await _context.LocationSettings.AnyAsync(l => l.Id == locationId);
            if (!locationExists)
                return null;

            var client = new Client
            {
                FullName = customerName,
                PhoneNumber = normalizedPhone,
                Email = customerEmail,
                LocationId = locationId,
            };

            _context.Clients.Add(client);
            await _context.SaveChangesAsync();
            return client;
        }

        public async Task<Client?> GetOrCreateClientForImportAsync(
            string customerName,
            string? customerPhone,
            string? customerEmail,
            Guid locationId)
        {
            if (string.IsNullOrWhiteSpace(customerName))
                return null;

            if (!string.IsNullOrWhiteSpace(customerPhone))
                return await GetOrCreateClientByPhoneAsync(customerName, customerPhone, customerEmail, locationId);

            var trimmedName = customerName.Trim();
            var candidates = await _context.Clients
                .Where(c => c.LocationId == locationId)
                .ToListAsync();

            var existing = candidates.FirstOrDefault(c =>
                string.Equals(c.FullName?.Trim(), trimmedName, StringComparison.OrdinalIgnoreCase) &&
                PhoneNumberHelper.IsImportNoPhonePlaceholder(c.PhoneNumber));

            if (existing != null)
            {
                if (!string.IsNullOrEmpty(customerEmail))
                {
                    existing.Email = customerEmail;
                    await _context.SaveChangesAsync();
                }

                return existing;
            }

            var locationExists = await _context.LocationSettings.AnyAsync(l => l.Id == locationId);
            if (!locationExists)
                return null;

            var client = new Client
            {
                FullName = trimmedName,
                PhoneNumber = PhoneNumberHelper.CreateImportNoPhonePlaceholder(),
                Email = customerEmail,
                LocationId = locationId,
            };

            _context.Clients.Add(client);
            await _context.SaveChangesAsync();
            return client;
        }

        public async Task<Client> UpdateClientAsync(int id, ClientCreateUpdateModel model, Guid locationId)
        {
            var client = await _context.Clients
                .FirstOrDefaultAsync(c => c.Id == id && c.LocationId == locationId);
            if (client == null) return null;

            client.FullName = model.FullName;
            client.PhoneNumber = model.PhoneNumber;
            client.Email = model.Email; // ������ ��������� email

            await _context.SaveChangesAsync();
            return client;
        }

        public async Task<bool> DeleteClientAsync(int id, Guid locationId)
        {
            var client = await _context.Clients
                .FirstOrDefaultAsync(c => c.Id == id && c.LocationId == locationId);
            if (client == null) return false;

            _context.Clients.Remove(client);
            await _context.SaveChangesAsync();
            return true;
        }

        public async Task UpdateClientBookingsCount(int clientId)
        {
            var client = await _context.Clients.FindAsync(clientId);
            if (client == null)
                return;

            var completedBookingsCount = await _context.Bookings
                .CountAsync(b => b.ClientId == clientId &&
                                (b.Status == Booking.StatusType.Completed ||
                                 b.Status == Booking.StatusType.Confirmed));
            client.BookingsCount = completedBookingsCount;
            await _context.SaveChangesAsync();
        }

        public async Task UpdateClientStatistics(int clientId)
        {
            var client = await _context.Clients.FindAsync(clientId);
            if (client == null) return;

            var bookings = await _context.Bookings
                .Where(b => b.ClientId == clientId)
                .OrderByDescending(b => b.StartTime)
                .ToListAsync();

            client.BookingsCount = bookings.Count;
            client.LastBookingDate = bookings.FirstOrDefault()?.StartTime;

            await _context.SaveChangesAsync();
        }
    }
}