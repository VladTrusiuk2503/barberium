using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging; 
using server.Data;
using System.Globalization;
using server.Models;
namespace server.Services
{
    public interface IHolidayService
    {
        Task<List<Master>> GetAvailableMastersAsync(Guid locationId);
        Task<List<Holiday>> GetHolidaysAsync(int? masterId, DateTime startDate, DateTime endDate, Guid locationId);
        Task<List<Holiday>> UpdateHolidaysAsync(UpdateHolidaysRequest request, Guid locationId);
        Task<List<Holiday>> GetLocationHolidaysAsync(Guid locationId, DateTime? startDate = null, DateTime? endDate = null);
        Task<bool> CopyHolidaysToLocationAsync(Guid sourceLocationId, Guid targetLocationId, int? masterId = null);
        Task<Holiday?> GetHolidayByIdAsync(int id, Guid locationId);
        Task<bool> DeleteHolidayAsync(int id, Guid locationId);
    }
    public class HolidayService : IHolidayService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<HolidayService> _logger; 
        public HolidayService(ApplicationDbContext context, ILogger<HolidayService> logger)
        {
            _context = context;
            _logger = logger;
        }
        public async Task<List<Master>> GetAvailableMastersAsync(Guid locationId)
        {
            _logger.LogInformation($"Getting available masters for location {locationId}");
            var locationExists = await _context.LocationSettings
                .AnyAsync(l => l.Id == locationId);
            if (!locationExists)
            {
                _logger.LogError($"Location {locationId} does not exist");
                throw new ArgumentException($"Location with ID {locationId} does not exist");
            }
            return await _context.Masters
                .Where(m => m.IsActive && m.LocationId == locationId)
                .OrderBy(m => m.Name)
                .ToListAsync();
        }
        public async Task<List<Holiday>> GetHolidaysAsync(int? masterId, DateTime startDate, DateTime endDate, Guid locationId)
        {
            _logger.LogInformation($"Getting holidays for location {locationId}, master: {masterId}, date range: {startDate} - {endDate}");

            // ˜˜˜˜˜˜˜˜˜˜ ˜ UTC ˜ ˜˜˜˜˜˜ ˜˜˜˜˜ ˜˜˜˜ ˜˜˜ ˜˜˜˜
            var startDateUtc = startDate.ToUniversalTime().Date;
            var endDateUtc = endDate.ToUniversalTime().Date;

            _logger.LogInformation($"Normalized date range (UTC): {startDateUtc:yyyy-MM-dd} to {endDateUtc:yyyy-MM-dd}");

            var query = _context.Holidays
                .Include(h => h.Master)
                .Where(h => h.LocationId == locationId &&
                           h.Date >= startDateUtc &&
                           h.Date <= endDateUtc);

            if (masterId.HasValue)
            {
                query = query.Where(h => h.MasterId == masterId.Value);
            }

            var result = await query
                .OrderBy(h => h.Date)
                .ToListAsync();

            _logger.LogInformation($"Found {result.Count} holidays for location {locationId}");

            // ˜˜˜˜˜˜ ˜˜˜˜˜˜˜˜ ˜˜˜˜˜
            foreach (var holiday in result.Take(10))
            {
                _logger.LogInformation($"Holiday found: Date={holiday.Date:yyyy-MM-dd}, MasterId={holiday.MasterId}");
            }

            return result;
        }
        public async Task<List<Holiday>> UpdateHolidaysAsync(UpdateHolidaysRequest request, Guid locationId)
        {
            _logger.LogInformation($"Updating holidays for location {locationId}, master: {request.MasterId}");

            if (request.LocationId != locationId)
            {
                throw new ArgumentException("LocationId does not match user's location");
            }

            // ˜˜˜˜˜˜˜˜ ˜˜˜˜˜˜˜ holidays ˜˜˜ ˜˜˜˜˜ master/location
            var currentHolidays = await _context.Holidays
                .Where(h => h.LocationId == locationId &&
                           (request.MasterId == null || h.MasterId == request.MasterId.Value))
                .ToListAsync();

            var currentDates = new HashSet<DateTime>(currentHolidays.Select(h => h.Date));
            var newDates = new HashSet<DateTime>(
                request.DatesToSetAsHoliday.Select(d => DateTime.ParseExact(d, "yyyy-MM-dd", CultureInfo.InvariantCulture).Date)
            );

            _logger.LogInformation($"Current dates: {string.Join(", ", currentDates.Select(d => d.ToString("yyyy-MM-dd")))}");
            _logger.LogInformation($"New dates: {string.Join(", ", newDates.Select(d => d.ToString("yyyy-MM-dd")))}");

            // ˜˜˜˜ ˜˜˜ ˜˜˜˜˜˜˜˜˜ (˜˜˜˜˜˜˜ ˜ current, ˜˜˜ ˜˜ ˜ new)
            var datesToRemove = currentDates.Except(newDates).ToList();
            // ˜˜˜˜ ˜˜˜ ˜˜˜˜˜˜˜˜˜ (˜˜˜˜˜˜˜ ˜ new, ˜˜˜ ˜˜ ˜ current)
            var datesToAdd = newDates.Except(currentDates).ToList();

            _logger.LogInformation($"Dates to remove: {string.Join(", ", datesToRemove.Select(d => d.ToString("yyyy-MM-dd")))}");
            _logger.LogInformation($"Dates to add: {string.Join(", ", datesToAdd.Select(d => d.ToString("yyyy-MM-dd")))}");

            // ˜˜˜˜˜˜˜˜˜
            if (datesToRemove.Any())
            {
                var holidaysToRemove = currentHolidays.Where(h => datesToRemove.Contains(h.Date)).ToList();
                _context.Holidays.RemoveRange(holidaysToRemove);
                _logger.LogInformation($"Removed {holidaysToRemove.Count} holidays");
            }

            // ˜˜˜˜˜˜
            if (datesToAdd.Any())
            {
                if (request.MasterId.HasValue)
                {
                    foreach (var date in datesToAdd)
                    {
                        _context.Holidays.Add(new Holiday
                        {
                            Date = date,
                            MasterId = request.MasterId.Value,
                            Reason = request.Reason ?? "Holiday",
                            LocationId = locationId
                        });
                    }
                }
                else
                {
                    var masters = await GetAvailableMastersAsync(locationId);
                    foreach (var master in masters)
                    {
                        foreach (var date in datesToAdd)
                        {
                            _context.Holidays.Add(new Holiday
                            {
                                Date = date,
                                MasterId = master.Id,
                                Reason = request.Reason ?? "Holiday",
                                LocationId = locationId
                            });
                        }
                    }
                }
                await _context.SaveChangesAsync();
                _logger.LogInformation($"Added {datesToAdd.Count * (request.MasterId.HasValue ? 1 : (await GetAvailableMastersAsync(locationId)).Count)} holidays");
            }

            await _context.SaveChangesAsync();

            // ˜˜˜˜˜˜˜˜˜ ˜˜ holidays ˜˜˜ ˜˜˜˜˜ ˜˜˜
            var result = await _context.Holidays
                .Where(h => h.LocationId == locationId && newDates.Contains(h.Date))
                .Include(h => h.Master)
                .ToListAsync();

            return result;
        }

        public async Task<List<Holiday>> GetLocationHolidaysAsync(Guid locationId, DateTime? startDate = null, DateTime? endDate = null)
        {
            _logger.LogInformation($"Getting all holidays for location {locationId}");
            var query = _context.Holidays
                .Include(h => h.Master)
                .Where(h => h.LocationId == locationId);
            if (startDate.HasValue)
            {
                query = query.Where(h => h.Date >= startDate.Value);
            }
            if (endDate.HasValue)
            {
                query = query.Where(h => h.Date <= endDate.Value);
            }
            return await query
                .OrderBy(h => h.Date)
                .ThenBy(h => h.Master != null ? h.Master.Name : "")
                .ToListAsync();
        }
        public async Task<bool> CopyHolidaysToLocationAsync(Guid sourceLocationId, Guid targetLocationId, int? masterId = null)
        {
            _logger.LogInformation($"Copying holidays from location {sourceLocationId} to {targetLocationId}, master: {masterId}");
            try
            {
                var sourceLocationExists = await _context.LocationSettings
                    .AnyAsync(l => l.Id == sourceLocationId);
                var targetLocationExists = await _context.LocationSettings
                    .AnyAsync(l => l.Id == targetLocationId);
                if (!sourceLocationExists || !targetLocationExists)
                {
                    _logger.LogError($"Source or target location does not exist");
                    return false;
                }
                var sourceHolidaysQuery = _context.Holidays
                    .Where(h => h.LocationId == sourceLocationId);
                if (masterId.HasValue)
                {
                    var sourceMasterExists = await _context.Masters
                        .AnyAsync(m => m.Id == masterId.Value && m.LocationId == sourceLocationId);
                    if (!sourceMasterExists)
                    {
                        _logger.LogError($"Master {masterId.Value} not found in source location {sourceLocationId}");
                        return false;
                    }
                    sourceHolidaysQuery = sourceHolidaysQuery.Where(h => h.MasterId == masterId.Value);
                }
                var sourceHolidays = await sourceHolidaysQuery.ToListAsync();
                var targetMasters = await _context.Masters
                    .Where(m => m.LocationId == targetLocationId && m.IsActive)
                    .ToListAsync();
                var newHolidays = new List<Holiday>();
                if (masterId.HasValue)
                {
                    var targetMasterExists = await _context.Masters
                        .AnyAsync(m => m.Id == masterId.Value && m.LocationId == targetLocationId);
                    if (!targetMasterExists)
                    {
                        _logger.LogError($"Master {masterId.Value} not found in target location {targetLocationId}");
                        return false;
                    }
                    foreach (var holiday in sourceHolidays)
                    {
                        var newHoliday = new Holiday
                        {
                            Date = holiday.Date,
                            MasterId = masterId.Value,
                            Reason = holiday.Reason ?? "Holiday",
                            LocationId = targetLocationId
                        };
                        newHolidays.Add(newHoliday);
                    }
                }
                else
                {
                    foreach (var targetMaster in targetMasters)
                    {
                        foreach (var holiday in sourceHolidays.Where(h => h.MasterId.HasValue))
                        {
                            var newHoliday = new Holiday
                            {
                                Date = holiday.Date,
                                MasterId = targetMaster.Id,
                                Reason = holiday.Reason ?? "Holiday",
                                LocationId = targetLocationId
                            };
                            newHolidays.Add(newHoliday);
                        }
                    }
                }
                if (sourceHolidays.Any())
                {
                    var minDate = sourceHolidays.Min(h => h.Date);
                    var maxDate = sourceHolidays.Max(h => h.Date);
                    var existingHolidays = await _context.Holidays
                        .Where(h => h.LocationId == targetLocationId &&
                                   h.Date >= minDate && h.Date <= maxDate)
                        .ToListAsync();
                    _context.Holidays.RemoveRange(existingHolidays);
                }
                await _context.Holidays.AddRangeAsync(newHolidays);
                await _context.SaveChangesAsync();
                _logger.LogInformation($"Successfully copied {newHolidays.Count} holidays to location {targetLocationId}");
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error copying holidays from {sourceLocationId} to {targetLocationId}");
                return false;
            }
        }
        public async Task<Holiday?> GetHolidayByIdAsync(int id, Guid locationId)
        {
            return await _context.Holidays
                .Include(h => h.Master)
                .FirstOrDefaultAsync(h => h.Id == id && h.LocationId == locationId);
        }
        public async Task<bool> DeleteHolidayAsync(int id, Guid locationId)
        {
            var holiday = await GetHolidayByIdAsync(id, locationId);
            if (holiday == null)
            {
                _logger.LogWarning($"Holiday {id} not found for location {locationId}");
                return false;
            }
            _context.Holidays.Remove(holiday);
            await _context.SaveChangesAsync();
            _logger.LogInformation($"Holiday {id} deleted successfully from location {locationId}");
            return true;
        }
    }
}