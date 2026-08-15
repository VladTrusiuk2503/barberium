using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
namespace server.Services
{
    public interface IMasterService
    {
        Task<IEnumerable<Master>> GetAllMastersAsync();
        Task<IEnumerable<Master>> GetMastersByLocationIdsAsync(List<Guid> locationIds);
        Task<Master> GetMasterByIdAsync(int id);    
        Task<Master> CreateMasterAsync(MasterCreateUpdateModel model);
        Task<Master> UpdateMasterAsync(int id, MasterCreateUpdateModel model);
        Task<bool> DeleteMasterAsync(int id);
        Task<string> UploadAvatarAsync(int masterId, IFormFile file);
        Task<byte[]> GetQrCodeBytesAsync(int masterId);
    }
    public class MasterService : IMasterService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<MasterService> _logger;
        private readonly IConfiguration _configuration;
        private readonly IUploadsPathProvider _uploads;
        private readonly IMediaUrlResolver _mediaUrl;

        public MasterService(
            ApplicationDbContext context,
            ILogger<MasterService> logger,
            IConfiguration configuration,
            IUploadsPathProvider uploads,
            IMediaUrlResolver mediaUrl)
        {
            _context = context;
            _logger = logger;
            _configuration = configuration;
            _uploads = uploads;
            _mediaUrl = mediaUrl;
        }
        public async Task<IEnumerable<Master>> GetAllMastersAsync()
        {
            try
            {
                return await _context.Masters
                    .AsNoTracking()
                    .Include(m => m.WorkSchedule)
                    .Include(m => m.MasterServicePricings)
                    .ToListAsync();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting all masters");
                throw;
            }
        }
        public async Task<Master> CreateMasterAsync(MasterCreateUpdateModel model)
        {
            const string methodName = nameof(CreateMasterAsync);
            var startTime = DateTime.UtcNow;
            try
            {
                var master = new Master
                {
                    Name = model.Name,
                    AvatarUrl = ResolveAvatarForStorage(model.AvatarUrl),
                    IsActive = model.IsActive,
                    LocationId = model.LocationId,
                    QrIdentifier = Guid.NewGuid().ToString(),
                    WorkSchedule = model.WorkSchedule?.Select(ws => new WorkingDay
                    {
                        Day = ws.Day,
                        DayName = ws.DayName,
                        IsWorking = ws.IsWorking,
                        Slots = ws.Slots?.Select(s => new WorkingTimeSlot
                        {
                            StartTime = s.StartTime,
                            EndTime = s.EndTime
                        }).ToList() ?? new List<WorkingTimeSlot>()
                    }).ToList() ?? new List<WorkingDay>(),
                    MasterServicePricings = model.ServicePricing?.Select(sp => new MasterServicePricing
                    {
                        ServiceId = sp.ServiceId,
                        CustomPrice = sp.CustomPrice
                    }).ToList() ?? new List<MasterServicePricing>()
                };
                _context.Masters.Add(master);
                await _context.SaveChangesAsync();
                master.QrCodeUrl = await GenerateQrCodeAsync(master.Id, master.QrIdentifier);
                await _context.SaveChangesAsync();
                _logger.LogInformation($"Master created with QR: {master.Name}, ID: {master.Id}");
                return master;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating master");
                throw;
            }
        }
        private string BuildQrLoginUrl(string qrIdentifier)
        {
            var frontendBase = (_configuration["FrontendUrl"] ?? "http://localhost:3000").TrimEnd('/');
            return $"{frontendBase}/qr-login/{qrIdentifier}";
        }

        public async Task<string> GenerateQrCodeAsync(int masterId, string qrIdentifier)
        {
            try
            {
                var qrCodeBytes = QrCodeImageGenerator.CreatePngBytes(BuildQrLoginUrl(qrIdentifier));
                var fileName = $"qr_{masterId}_{Guid.NewGuid()}.png";
                var uploadsFolder = _uploads.GetFolderPath("qrcodes");
                var filePath = Path.Combine(uploadsFolder, fileName);
                await System.IO.File.WriteAllBytesAsync(filePath, qrCodeBytes);
                return _uploads.BuildPublicUrl("qrcodes", fileName);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error generating QR code for master {MasterId}", masterId);
                return string.Empty;
            }
        }

        public async Task<byte[]> GetQrCodeBytesAsync(int masterId)
        {
            var master = await _context.Masters.FindAsync(masterId);
            if (master == null)
            {
                return null;
            }

            if (string.IsNullOrEmpty(master.QrIdentifier))
            {
                master.QrIdentifier = Guid.NewGuid().ToString();
                await _context.SaveChangesAsync();
            }

            if (!string.IsNullOrEmpty(master.QrCodeUrl))
            {
                var existingPath = _uploads.TryResolvePhysicalPath(master.QrCodeUrl);
                if (existingPath != null)
                {
                    return await System.IO.File.ReadAllBytesAsync(existingPath);
                }
            }

            try
            {
                var bytes = QrCodeImageGenerator.CreatePngBytes(BuildQrLoginUrl(master.QrIdentifier));
                _logger.LogInformation("Serving in-memory QR for master {MasterId}", masterId);

                try
                {
                    var persistedUrl = await GenerateQrCodeAsync(master.Id, master.QrIdentifier);
                    if (!string.IsNullOrEmpty(persistedUrl) && master.QrCodeUrl != persistedUrl)
                    {
                        master.QrCodeUrl = persistedUrl;
                        await _context.SaveChangesAsync();
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Could not persist QR file for master {MasterId}", masterId);
                }

                return bytes;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error generating in-memory QR for master {MasterId}", masterId);
                return null;
            }
        }
        public async Task<Master> UpdateMasterAsync(int id, MasterCreateUpdateModel model)
        {
            try
            {
                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .Include(m => m.MasterServicePricings)
                    .FirstOrDefaultAsync(m => m.Id == id);
                if (master == null)
                    return null;
                master.Name = model.Name;
                ApplyAvatarUpdate(master, model.AvatarUrl);
                master.IsActive = model.IsActive;
                master.LocationId = model.LocationId;
                master.WorkSchedule.Clear();
                if (model.WorkSchedule != null)
                {
                    foreach (var ws in model.WorkSchedule)
                    {
                        var day = new WorkingDay
                        {
                            Day = ws.Day,
                            DayName = ws.DayName,
                            IsWorking = ws.IsWorking
                        };
                        if (ws.Slots != null)
                        {
                            foreach (var slot in ws.Slots)
                            {
                                day.Slots.Add(new WorkingTimeSlot
                                {
                                    StartTime = slot.StartTime,
                                    EndTime = slot.EndTime
                                });
                            }
                        }
                        master.WorkSchedule.Add(day);
                    }
                }
                master.MasterServicePricings.Clear();
                if (model.ServicePricing != null)
                {
                    foreach (var sp in model.ServicePricing)
                    {
                        master.MasterServicePricings.Add(new MasterServicePricing
                        {
                            ServiceId = sp.ServiceId,
                            CustomPrice = sp.CustomPrice
                        });
                    }
                }
                await _context.SaveChangesAsync();
                return master;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating master {Id}", id);
                throw;
            }
        }
        public async Task<bool> DeleteMasterAsync(int id)
        {
            try
            {
                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .Include(m => m.MasterServicePricings)
                    .FirstOrDefaultAsync(m => m.Id == id);

                if (master == null)
                    return false;

                // Delete related bookings directly from the Bookings DbSet
                var relatedBookings = _context.Bookings.Where(b => b.MasterId == id);
                if (relatedBookings.Any())
                {
                    _context.Bookings.RemoveRange(relatedBookings);
                }

                // Clear other related collections
                if (master.WorkSchedule != null)
                {
                    foreach (var workDay in master.WorkSchedule)
                    {
                        workDay.Slots?.Clear();
                    }
                }

                master.MasterServicePricings?.Clear();

                _context.Masters.Remove(master);
                await _context.SaveChangesAsync();
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting master {Id}", id);
                throw;
            }
        }

        private string ResolveAvatarForStorage(string? avatarUrl)
        {
            return _mediaUrl.NormalizeStoredPath(avatarUrl) ?? string.Empty;
        }

        private void ApplyAvatarUpdate(Master master, string? requestedAvatarUrl)
        {
            if (_mediaUrl.IsPlaceholder(requestedAvatarUrl) || string.IsNullOrWhiteSpace(requestedAvatarUrl))
                return;

            var normalized = _mediaUrl.NormalizeStoredPath(requestedAvatarUrl);
            if (!string.IsNullOrEmpty(normalized))
                master.AvatarUrl = normalized;
        }

        public async Task<string> UploadAvatarAsync(int masterId, IFormFile file)
        {
            try
            {
                var master = await _context.Masters.FindAsync(masterId);
                if (master == null)
                    throw new ArgumentException($"Master with id {masterId} not found");
                var fileName = $"avatar_{masterId}_{Guid.NewGuid()}{Path.GetExtension(file.FileName)}";
                var uploadsFolder = _uploads.GetFolderPath("avatars");
                var filePath = Path.Combine(uploadsFolder, fileName);
                using (var stream = new FileStream(filePath, FileMode.Create))
                {
                    await file.CopyToAsync(stream);
                }
                var avatarUrl = _uploads.BuildPublicUrl("avatars", fileName);
                master.AvatarUrl = avatarUrl;
                await _context.SaveChangesAsync();
                return avatarUrl;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error uploading avatar for master {MasterId}", masterId);
                throw;
            }
        }
        public async Task<IEnumerable<Master>> GetMastersByLocationIdsAsync(List<Guid> locationIds)
        {
            try
            {
                return await _context.Masters
                    .AsNoTracking()
                    .Where(m => locationIds.Contains(m.LocationId)) 
                    .Include(m => m.WorkSchedule)
                    .Include(m => m.MasterServicePricings)
                    .ToListAsync();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting masters by location ids");
                throw;
            }
        }
        public async Task<Master> GetMasterByIdAsync(int id)
        {
            try
            {
                return await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .Include(m => m.MasterServicePricings)
                    .Include(m => m.Location) 
                    .FirstOrDefaultAsync(m => m.Id == id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting master by id {Id}", id);
                throw;
            }
        }
    }
}