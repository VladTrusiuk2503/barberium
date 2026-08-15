using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using Microsoft.Extensions.Logging;
namespace server.Services
{
    public interface IServiceService
    {
        Task<IEnumerable<Service>> GetServicesByLocationAsync(Guid locationId);
        Task<Service?> GetServiceByIdAsync(int id, Guid locationId);
        Task<Service> CreateServiceAsync(ServiceCreateUpdateModel model, Guid locationId);
        Task<Service?> UpdateServiceAsync(int id, ServiceCreateUpdateModel model, Guid locationId);
        Task<bool> DeleteServiceAsync(int id, Guid locationId);
        Task<IEnumerable<Service>> GetServicesByMasterIdAsync(int masterId, Guid locationId);
    }
    public class ServiceService : IServiceService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<ServiceService> _logger;
        public ServiceService(ApplicationDbContext context, ILogger<ServiceService> logger)
        {
            _context = context;
            _logger = logger;
        }
        public async Task<IEnumerable<Service>> GetServicesByLocationAsync(Guid locationId)
        {
            _logger.LogInformation($"Getting services for location {locationId}");

            var services = await _context.Services
                .Include(s => s.ServiceMasters)
                    .ThenInclude(sm => sm.Master)
                .Include(s => s.ServiceDiscounts)
                    .ThenInclude(sd => sd.Discount)
                .Include(s => s.Location)
                .Where(s => s.LocationId == locationId && s.IsActive)
                .OrderBy(s => s.Name)
                .ToListAsync();

            // Додайте логування для першої послуги
            if (services.Any())
            {
                var firstService = services.First();
                _logger.LogInformation($"First service ID: {firstService.Id}, Name: {firstService.Name}");
                _logger.LogInformation($"ServiceDiscounts count: {firstService.ServiceDiscounts?.Count ?? 0}");

                if (firstService.ServiceDiscounts != null && firstService.ServiceDiscounts.Any())
                {
                    foreach (var sd in firstService.ServiceDiscounts)
                    {
                        _logger.LogInformation($"  Discount ID: {sd.DiscountId}, Discount exists: {sd.Discount != null}, Discount name: {sd.Discount?.Name}");
                    }
                }
                else
                {
                    _logger.LogWarning("No ServiceDiscounts found for first service!");
                }
            }

            return services;
        }
        public async Task<Service?> GetServiceByIdAsync(int id, Guid locationId)
        {
            _logger.LogInformation($"Getting service {id} for location {locationId}");
            return await _context.Services
                .Include(s => s.ServiceMasters)
                    .ThenInclude(sm => sm.Master)
                .Include(s => s.ServiceDiscounts)
                    .ThenInclude(sd => sd.Discount)
                .Include(s => s.Location)
                .FirstOrDefaultAsync(s => s.Id == id && s.LocationId == locationId && s.IsActive);
        }
        public async Task<Service> CreateServiceAsync(ServiceCreateUpdateModel model, Guid locationId)
        {
            _logger.LogInformation($"Creating service '{model.Name}' for location {locationId}");
            var locationExists = await _context.LocationSettings
                .AnyAsync(l => l.Id == locationId);
            if (!locationExists)
            {
                _logger.LogError($"Location {locationId} does not exist");
                throw new ArgumentException($"Location with ID {locationId} does not exist");
            }
            if (model.LocationId != locationId)
            {
                _logger.LogError($"LocationId mismatch: model={model.LocationId}, token={locationId}");
                throw new ArgumentException("LocationId does not match user's location");
            }
            var service = new Service
            {
                Name = model.Name,
                Description = model.Description ?? string.Empty,
                Price = model.Price,
                DurationMinutes = model.DurationMinutes,
                IsActive = model.IsActive,
                LocationId = locationId,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            if (model.MasterIds != null && model.MasterIds.Any())
            {
                var masters = await _context.Masters
                    .Where(m => model.MasterIds.Contains(m.Id) && m.LocationId == locationId)
                    .ToListAsync();
                if (masters.Count != model.MasterIds.Count)
                {
                    _logger.LogWarning($"Some masters not found or belong to different location");
                }
                foreach (var master in masters)
                {
                    service.ServiceMasters.Add(new ServiceMaster
                    {
                        Master = master,
                        Service = service
                    });
                }
            }
            if (model.DiscountIds != null && model.DiscountIds.Any())
            {
                var discounts = await _context.Discounts
                    .Where(d => model.DiscountIds.Contains(d.Id) && d.LocationId == locationId)
                    .ToListAsync();
                if (discounts.Count != model.DiscountIds.Count)
                {
                    _logger.LogWarning($"Some discounts not found or belong to different location");
                }
                foreach (var discount in discounts)
                {
                    service.ServiceDiscounts.Add(new ServiceDiscount
                    {
                        Discount = discount,
                        Service = service
                    });
                }
            }
            _context.Services.Add(service);
            await _context.SaveChangesAsync();
            _logger.LogInformation($"Service created with ID: {service.Id}");
            return service;
        }
        public async Task<Service?> UpdateServiceAsync(int id, ServiceCreateUpdateModel model, Guid locationId)
        {
            _logger.LogInformation($"Updating service {id} for location {locationId}");
            var service = await _context.Services
                .Include(s => s.ServiceMasters)
                .Include(s => s.ServiceDiscounts)
                .FirstOrDefaultAsync(s => s.Id == id && s.LocationId == locationId);
            if (service == null)
            {
                _logger.LogWarning($"Service {id} not found for location {locationId}");
                return null;
            }
            if (model.LocationId != locationId)
            {
                _logger.LogError($"LocationId mismatch: model={model.LocationId}, token={locationId}");
                throw new ArgumentException("LocationId does not match user's location");
            }
            service.Name = model.Name;
            service.Description = model.Description ?? string.Empty;
            service.Price = model.Price;
            service.DurationMinutes = model.DurationMinutes;
            service.IsActive = model.IsActive;
            service.LocationId = locationId; 
            service.UpdatedAt = DateTime.UtcNow;
            await UpdateServiceMasters(service, model.MasterIds, locationId);
            await UpdateServiceDiscounts(service, model.DiscountIds, locationId);
            await _context.SaveChangesAsync();
            _logger.LogInformation($"Service {id} updated successfully");
            return service;
        }
        private async Task UpdateServiceMasters(Service service, List<int>? newMasterIds, Guid locationId)
        {
            if (newMasterIds == null)
                return;
            var existingMasterIds = service.ServiceMasters.Select(sm => sm.MasterId).ToList();
            var mastersToRemove = service.ServiceMasters
                .Where(sm => !newMasterIds.Contains(sm.MasterId))
                .ToList();
            foreach (var masterToRemove in mastersToRemove)
            {
                _context.ServiceMasters.Remove(masterToRemove);
            }
            var mastersToAdd = newMasterIds
                .Where(masterId => !existingMasterIds.Contains(masterId))
                .ToList();
            if (mastersToAdd.Any())
            {
                var masters = await _context.Masters
                    .Where(m => mastersToAdd.Contains(m.Id) && m.LocationId == locationId)
                    .ToListAsync();
                foreach (var master in masters)
                {
                    service.ServiceMasters.Add(new ServiceMaster
                    {
                        MasterId = master.Id,
                        ServiceId = service.Id
                    });
                }
            }
        }
        private async Task UpdateServiceDiscounts(Service service, List<int>? newDiscountIds, Guid locationId)
        {
            if (newDiscountIds == null)
                return;
            var existingDiscountIds = service.ServiceDiscounts.Select(sd => sd.DiscountId).ToList();
            var discountsToRemove = service.ServiceDiscounts
                .Where(sd => !newDiscountIds.Contains(sd.DiscountId))
                .ToList();
            foreach (var discountToRemove in discountsToRemove)
            {
                _context.ServiceDiscounts.Remove(discountToRemove);
            }
            var discountsToAdd = newDiscountIds
                .Where(discountId => !existingDiscountIds.Contains(discountId))
                .ToList();
            if (discountsToAdd.Any())
            {
                var discounts = await _context.Discounts
                    .Where(d => discountsToAdd.Contains(d.Id) && d.LocationId == locationId)
                    .ToListAsync();
                foreach (var discount in discounts)
                {
                    service.ServiceDiscounts.Add(new ServiceDiscount
                    {
                        DiscountId = discount.Id,
                        ServiceId = service.Id
                    });
                }
            }
        }
        public async Task<bool> DeleteServiceAsync(int id, Guid locationId)
        {
            _logger.LogInformation($"Deleting service {id} for location {locationId}");
            var service = await _context.Services
                .FirstOrDefaultAsync(s => s.Id == id && s.LocationId == locationId);
            if (service == null)
            {
                _logger.LogWarning($"Service {id} not found for location {locationId}");
                return false;
            }
            service.IsActive = false;
            service.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            _logger.LogInformation($"Service {id} deactivated successfully");
            return true;
        }
        public async Task<IEnumerable<Service>> GetServicesByMasterIdAsync(int masterId, Guid locationId)
        {
            _logger.LogInformation($"Getting services for master {masterId} in location {locationId}");
            return await _context.Services
                .Include(s => s.ServiceMasters)
                    .ThenInclude(sm => sm.Master)
                .Include(s => s.ServiceDiscounts)
                    .ThenInclude(sd => sd.Discount)
                .Where(s => s.LocationId == locationId &&
                           s.IsActive &&
                           s.ServiceMasters.Any(sm => sm.MasterId == masterId))
                .OrderBy(s => s.Name)
                .ToListAsync();
        }
    }
}