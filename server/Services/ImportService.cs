using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Utils;

namespace server.Services
{
    public interface IImportService
    {
        Task<ImportPreviewResponse> PreviewAsync(Stream csvStream, Guid locationId, Dictionary<string, string?>? columnMapping);
        Task<ImportConfirmResponse> ImportAsync(Stream csvStream, Guid locationId, Dictionary<string, string?>? columnMapping);
    }

    public class ImportService : IImportService
    {
        private const int MaxRows = 500;
        private const int PreviewLimit = 50;

        private static readonly List<ImportTargetFieldInfo> TargetFields =
        [
            new() { Key = "clientName", Label = "Client name", Required = true },
            new() { Key = "clientPhone", Label = "Phone (optional)", Required = false },
            new() { Key = "serviceName", Label = "Service name", Required = true },
            new() { Key = "masterName", Label = "Master name", Required = true },
            new() { Key = "bookingDateTime", Label = "Date & time", Required = true },
            new() { Key = "status", Label = "Status (optional)", Required = false },
            new() { Key = "totalPrice", Label = "Total price (optional)", Required = false },
        ];

        private static readonly Dictionary<string, string[]> FieldAliases = new(StringComparer.OrdinalIgnoreCase)
        {
            ["clientName"] = ["client name", "customer name", "name", "full name"],
            ["clientPhone"] = ["phone", "customer phone", "client phone", "phone number", "mobile", "tel", "telephone", "cell"],
            ["serviceName"] = ["service name", "service", "services"],
            ["masterName"] = ["master name", "master", "barber", "staff", "employee"],
            ["bookingDateTime"] = ["booking date/time", "booking datetime", "date time", "datetime", "start time", "appointment", "appointment time", "date"],
            ["status"] = ["status"],
            ["totalPrice"] = ["total price", "service price", "price", "amount", "cost", "fee", "total", "service cost"],
        };

        private const int DefaultServiceDurationMinutes = 30;

        private readonly ApplicationDbContext _context;
        private readonly IClientService _clientService;
        private readonly IMasterService _masterService;
        private readonly IServiceService _serviceService;
        private readonly ILocationService _locationService;
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly ILogger<ImportService> _logger;

        public ImportService(
            ApplicationDbContext context,
            IClientService clientService,
            IMasterService masterService,
            IServiceService serviceService,
            ILocationService locationService,
            ITimeZoneHelper timeZoneHelper,
            ILogger<ImportService> logger)
        {
            _context = context;
            _clientService = clientService;
            _masterService = masterService;
            _serviceService = serviceService;
            _locationService = locationService;
            _timeZoneHelper = timeZoneHelper;
            _logger = logger;
        }

        public async Task<ImportPreviewResponse> PreviewAsync(
            Stream csvStream,
            Guid locationId,
            Dictionary<string, string?>? columnMapping)
        {
            var (columns, rows) = ParseCsv(csvStream);
            var mapping = columnMapping ?? ImportMappingHelper.SuggestMapping(
                TargetFields.Select(f => (f.Key, (string?)null)),
                FieldAliases,
                columns);
            var location = await _context.LocationSettings.FindAsync(locationId)
                ?? throw new ArgumentException($"Location {locationId} not found");

            var masters = await _context.Masters
                .Where(m => m.LocationId == locationId)
                .ToListAsync();
            var services = await _context.Services
                .Where(s => s.LocationId == locationId)
                .ToListAsync();
            var locationSchedule = await _locationService.GetLocationScheduleAsync(locationId);

            var previews = new List<ImportRowPreview>();
            var validCount = 0;

            for (var i = 0; i < rows.Count; i++)
            {
                var preview = BuildRowPreview(i + 2, rows[i], columns, mapping, masters, services, locationSchedule);
                if (preview.IsValid) validCount++;
                if (previews.Count < PreviewLimit)
                    previews.Add(preview);
            }

            return new ImportPreviewResponse
            {
                Columns = columns,
                SuggestedMapping = mapping,
                TargetFields = TargetFields,
                Rows = previews,
                TotalRows = rows.Count,
                ValidRows = validCount,
                PreviewLimit = PreviewLimit,
            };
        }

        public async Task<ImportConfirmResponse> ImportAsync(
            Stream csvStream,
            Guid locationId,
            Dictionary<string, string?>? columnMapping)
        {
            var (columns, rows) = ParseCsv(csvStream);
            if (rows.Count > MaxRows)
                throw new ArgumentException($"CSV contains {rows.Count} rows. Maximum is {MaxRows}.");

            var mapping = ImportMappingHelper.MergeMapping(
                TargetFields.Select(f => (f.Key, (string?)null)),
                FieldAliases,
                columns,
                columnMapping);

            var location = await _context.LocationSettings.FindAsync(locationId)
                ?? throw new ArgumentException($"Location {locationId} not found");

            var masters = await _context.Masters
                .Where(m => m.LocationId == locationId)
                .ToListAsync();
            var services = await _context.Services
                .Where(s => s.LocationId == locationId)
                .ToListAsync();
            var locationSchedule = await _locationService.GetLocationScheduleAsync(locationId);

            var imported = 0;
            var failed = new List<ImportRowPreview>();

            for (var i = 0; i < rows.Count; i++)
            {
                var preview = BuildRowPreview(i + 2, rows[i], columns, mapping, masters, services, locationSchedule);
                if (!preview.IsValid)
                {
                    failed.Add(preview);
                    continue;
                }

                try
                {
                    await CreateBookingFromPreviewAsync(preview, locationId, location.TimeZone, masters, services);
                    imported++;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Import failed for row {Row}", preview.RowNumber);
                    preview.IsValid = false;
                    preview.Errors.Add(ex.Message);
                    failed.Add(preview);
                }
            }

            return new ImportConfirmResponse
            {
                ImportedCount = imported,
                SkippedCount = failed.Count,
                FailedRows = failed.Take(20).ToList(),
            };
        }

        private async Task CreateBookingFromPreviewAsync(
            ImportRowPreview preview,
            Guid locationId,
            string timeZone,
            List<Master> masters,
            List<Service> services)
        {
            var master = await GetOrCreateMasterAsync(preview.MasterName, locationId, masters);

            var serviceNames = preview.ServiceName
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

            decimal? pricePerService = null;
            if (ImportValueParser.TryParsePrice(preview.TotalPrice, out var parsedRowPrice) && serviceNames.Length > 0)
                pricePerService = Math.Round(parsedRowPrice / serviceNames.Length, 2, MidpointRounding.AwayFromZero);

            var matchedServices = new List<Service>();
            foreach (var name in serviceNames)
            {
                var svc = await GetOrCreateServiceAsync(name, locationId, master.Id, services, pricePerService);
                if (!matchedServices.Any(ms => ms.Id == svc.Id))
                    matchedServices.Add(svc);
            }

            if (!TryParseDateTime(preview.BookingDateTime, out var startLocal))
                throw new InvalidOperationException($"Invalid date/time: {preview.BookingDateTime}");

            var startUtc = startLocal.Kind == DateTimeKind.Utc
                ? startLocal
                : _timeZoneHelper.ConvertToUtc(startLocal, timeZone);

            var duration = matchedServices.Sum(s => s.DurationMinutes);
            var location = await _context.LocationSettings.FindAsync(locationId);
            var buffer = location?.BufferTime ?? 0;
            var endUtc = startUtc.AddMinutes(duration + buffer);

            decimal totalPrice;
            if (ImportValueParser.TryParsePrice(preview.TotalPrice, out var parsed))
                totalPrice = parsed;
            else
                totalPrice = matchedServices.Sum(s => s.Price);

            var status = ParseStatus(preview.Status);

            var client = await _clientService.GetOrCreateClientForImportAsync(
                preview.ClientName.Trim(),
                preview.ClientPhone,
                null,
                locationId);

            var booking = new Booking
            {
                StartTime = startUtc,
                EndTime = endUtc,
                MasterId = master.Id,
                ClientId = client?.Id,
                LocationId = locationId,
                TotalPrice = totalPrice,
                Status = status,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow,
                BookingServices = matchedServices.Select(s => new Models.BookingService
                {
                    ServiceId = s.Id,
                    CreatedAt = DateTime.UtcNow,
                }).ToList(),
            };

            _context.Bookings.Add(booking);
            await _context.SaveChangesAsync();

            if (client != null)
                await _clientService.UpdateClientStatistics(client.Id);
        }

        private ImportRowPreview BuildRowPreview(
            int rowNumber,
            List<string> row,
            List<string> columns,
            Dictionary<string, string?> mapping,
            List<Master> masters,
            List<Service> services,
            List<DaySchedule> locationSchedule)
        {
            var preview = new ImportRowPreview { RowNumber = rowNumber };
            var errors = new List<string>();
            var warnings = new List<string>();

            string GetValue(string fieldKey)
            {
                if (!mapping.TryGetValue(fieldKey, out var column) || string.IsNullOrWhiteSpace(column))
                    return string.Empty;
                var idx = columns.FindIndex(c => string.Equals(c, column, StringComparison.OrdinalIgnoreCase));
                return idx >= 0 && idx < row.Count ? row[idx].Trim() : string.Empty;
            }

            preview.ClientName = GetValue("clientName");
            var rawPhone = GetValue("clientPhone");
            preview.ClientPhone = string.IsNullOrWhiteSpace(rawPhone)
                ? null
                : ImportValueParser.NormalizePhoneForImport(rawPhone);
            preview.ServiceName = GetValue("serviceName");
            preview.MasterName = GetValue("masterName");
            preview.BookingDateTime = GetValue("bookingDateTime");
            preview.Status = GetValue("status");
            preview.TotalPrice = GetValue("totalPrice");

            if (string.IsNullOrWhiteSpace(preview.ClientName))
                errors.Add("Client name is required");
            if (string.IsNullOrWhiteSpace(preview.ServiceName))
                errors.Add("Service name is required");
            if (string.IsNullOrWhiteSpace(preview.MasterName))
                errors.Add("Master name is required");
            if (string.IsNullOrWhiteSpace(preview.BookingDateTime))
                errors.Add("Date & time is required");
            else if (!TryParseDateTime(preview.BookingDateTime, out var parsedDateTime))
                errors.Add($"Cannot parse date/time: {preview.BookingDateTime}");
            else
            {
                foreach (var scheduleWarning in ImportScheduleHelper.GetCalendarVisibilityWarnings(
                             preview.BookingDateTime, parsedDateTime, locationSchedule))
                {
                    warnings.Add(scheduleWarning);
                }
            }

            if (!string.IsNullOrWhiteSpace(preview.MasterName) &&
                !masters.Any(m => string.Equals(m.Name?.Trim(), preview.MasterName.Trim(), StringComparison.OrdinalIgnoreCase)))
            {
                warnings.Add($"Master \"{preview.MasterName.Trim()}\" will be created automatically");
            }

            if (!string.IsNullOrWhiteSpace(preview.ServiceName))
            {
                var names = preview.ServiceName.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                foreach (var name in names)
                {
                    var found = services.Any(s =>
                        string.Equals(s.Name?.Trim(), name, StringComparison.OrdinalIgnoreCase) ||
                        (s.Name != null && s.Name.Contains(name, StringComparison.OrdinalIgnoreCase)));
                    if (!found)
                        warnings.Add($"Service \"{name}\" will be created with default {DefaultServiceDurationMinutes} min duration — calendar slot height may be inaccurate");
                }
            }

            if (string.IsNullOrWhiteSpace(preview.ClientPhone))
                warnings.Add("No phone — client will be saved without a phone number");
            else if (!string.IsNullOrWhiteSpace(rawPhone) &&
                     !string.Equals(rawPhone.Trim(), preview.ClientPhone, StringComparison.Ordinal))
                warnings.Add($"Phone \"{rawPhone.Trim()}\" will be stored as {preview.ClientPhone}");

            if (!string.IsNullOrWhiteSpace(preview.TotalPrice) &&
                !ImportValueParser.TryParsePrice(preview.TotalPrice, out _))
                warnings.Add($"Cannot parse price \"{preview.TotalPrice}\" — service/booking price may be 0");

            if (!string.IsNullOrWhiteSpace(preview.Status) && !IsKnownStatus(preview.Status))
                warnings.Add($"Unknown status \"{preview.Status}\" — will use Confirmed");

            preview.Errors = errors;
            preview.Warnings = warnings;
            preview.IsValid = errors.Count == 0;
            return preview;
        }

        private async Task<Master> GetOrCreateMasterAsync(string masterName, Guid locationId, List<Master> masters)
        {
            var trimmed = masterName.Trim();
            var existing = masters.FirstOrDefault(m =>
                string.Equals(m.Name?.Trim(), trimmed, StringComparison.OrdinalIgnoreCase));
            if (existing != null)
                return existing;

            _logger.LogInformation("Import: creating master \"{MasterName}\" for location {LocationId}", trimmed, locationId);
            var created = await _masterService.CreateMasterAsync(new MasterCreateUpdateModel
            {
                Name = trimmed,
                LocationId = locationId,
                IsActive = true,
            });
            masters.Add(created);
            return created;
        }

        private async Task<Service> GetOrCreateServiceAsync(
            string serviceName,
            Guid locationId,
            int masterId,
            List<Service> services,
            decimal? suggestedPrice)
        {
            var trimmed = serviceName.Trim();
            var existing = services.FirstOrDefault(s =>
                string.Equals(s.Name?.Trim(), trimmed, StringComparison.OrdinalIgnoreCase))
                ?? services.FirstOrDefault(s =>
                    s.Name != null && s.Name.Contains(trimmed, StringComparison.OrdinalIgnoreCase));
            if (existing != null)
            {
                if (suggestedPrice is > 0 && existing.Price == 0)
                {
                    existing.Price = suggestedPrice.Value;
                    await _context.SaveChangesAsync();
                }
                return existing;
            }

            _logger.LogInformation("Import: creating service \"{ServiceName}\" for location {LocationId}", trimmed, locationId);
            var created = await _serviceService.CreateServiceAsync(new ServiceCreateUpdateModel
            {
                Name = trimmed,
                LocationId = locationId,
                Price = suggestedPrice ?? 0,
                DurationMinutes = DefaultServiceDurationMinutes,
                IsActive = true,
                MasterIds = [masterId],
            }, locationId);
            services.Add(created);
            return created;
        }

        private static bool IsKnownStatus(string status) =>
            status.Trim().ToLowerInvariant() switch
            {
                "pending" or "confirmed" or "completed" or "cancelled" or "canceled"
                    or "noshow" or "no-show" or "no show" => true,
                _ => false,
            };

        private static Booking.StatusType ParseStatus(string? status)
        {
            if (string.IsNullOrWhiteSpace(status))
                return Booking.StatusType.Confirmed;

            return status.Trim().ToLowerInvariant() switch
            {
                "pending" => Booking.StatusType.Pending,
                "confirmed" => Booking.StatusType.Confirmed,
                "completed" => Booking.StatusType.Completed,
                "cancelled" or "canceled" => Booking.StatusType.Cancelled,
                "noshow" or "no-show" or "no show" => Booking.StatusType.NoShow,
                _ => Booking.StatusType.Confirmed,
            };
        }

        private static bool TryParseDateTime(string value, out DateTime result)
        {
            var formats = new[]
            {
                "yyyy-MM-dd HH:mm:ss",
                "yyyy-MM-dd HH:mm",
                "yyyy-MM-dd",
                "MM/dd/yyyy HH:mm",
                "MM/dd/yyyy",
                "M/d/yyyy h:mm tt",
                "M/d/yyyy",
            };

            if (DateTime.TryParseExact(value, formats, CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeLocal | DateTimeStyles.AllowWhiteSpaces, out result))
                return true;

            return DateTime.TryParse(value, CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeLocal | DateTimeStyles.AllowWhiteSpaces, out result);
        }

        private static Dictionary<string, string?> SuggestMapping(List<string> columns) =>
            ImportMappingHelper.SuggestMapping(
                TargetFields.Select(f => (f.Key, (string?)null)),
                FieldAliases,
                columns);

        private static (List<string> Columns, List<List<string>> Rows) ParseCsv(Stream stream)
        {
            using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
            var lines = new List<string>();
            while (!reader.EndOfStream)
            {
                var line = reader.ReadLine();
                if (line != null)
                    lines.Add(line);
            }

            if (lines.Count == 0)
                throw new ArgumentException("CSV file is empty");

            var columns = ParseCsvLine(lines[0]);
            var rows = new List<List<string>>();
            for (var i = 1; i < lines.Count; i++)
            {
                if (string.IsNullOrWhiteSpace(lines[i]))
                    continue;
                rows.Add(ParseCsvLine(lines[i]));
            }

            if (rows.Count > MaxRows)
                throw new ArgumentException($"CSV contains {rows.Count} data rows. Maximum is {MaxRows}.");

            return (columns, rows);
        }

        private static List<string> ParseCsvLine(string line)
        {
            var fields = new List<string>();
            var current = new StringBuilder();
            var inQuotes = false;

            for (var i = 0; i < line.Length; i++)
            {
                var c = line[i];
                if (c == '"')
                {
                    if (inQuotes && i + 1 < line.Length && line[i + 1] == '"')
                    {
                        current.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = !inQuotes;
                    }
                }
                else if (c == ',' && !inQuotes)
                {
                    fields.Add(current.ToString().Trim());
                    current.Clear();
                }
                else
                {
                    current.Append(c);
                }
            }

            fields.Add(current.ToString().Trim());
            return fields;
        }
    }
}
