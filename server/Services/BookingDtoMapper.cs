using server.Models;

namespace server.Services
{
    public static class BookingDtoMapper
    {
        public static object ToListDto(Booking b, ITimeZoneHelper timeZoneHelper, IMediaUrlResolver? mediaUrl = null)
        {
            var locationTimeZone = b.Location?.TimeZone ?? "America/New_York";
            var startTimeLocal = timeZoneHelper.ConvertToLocationTime(b.StartTime, locationTimeZone);
            var endTimeLocal = timeZoneHelper.ConvertToLocationTime(b.EndTime, locationTimeZone);

            return new
            {
                b.Id,
                b.ClientId,
                LocationId = b.LocationId,
                Client = b.Client != null ? new
                {
                    b.Client.Id,
                    b.Client.FullName,
                    b.Client.PhoneNumber,
                    b.Client.Email,
                } : null,
                CustomerName = b.Client?.FullName ?? string.Empty,
                CustomerPhone = b.Client?.PhoneNumber ?? string.Empty,
                CustomerEmail = b.Client?.Email ?? string.Empty,
                StartTime = startTimeLocal,
                EndTime = endTimeLocal,
                TimeZone = locationTimeZone,
                b.MasterId,
                Master = b.Master != null ? new
                {
                    b.Master.Id,
                    b.Master.Name,
                    AvatarUrl = mediaUrl?.ResolvePublicUrl(b.Master.AvatarUrl) ?? b.Master.AvatarUrl,
                    b.Master.IsActive
                } : null,
                b.TotalPrice,
                Status = b.Status.ToString(),
                BookingServices = b.BookingServices.Select(bs => new
                {
                    bs.Id,
                    bs.ServiceId,
                    bs.Price,
                    ServiceName = bs.Service?.Name ?? "Unknown",
                    DurationMinutes = bs.Service?.DurationMinutes ?? 0,
                    Service = bs.Service != null ? new
                    {
                        bs.Service.Id,
                        bs.Service.Name,
                        bs.Service.DurationMinutes,
                        bs.Service.Price,
                        bs.Service.Description
                    } : null
                }).ToList(),
                b.PromoCode,
                b.CreatedAt,
                b.UpdatedAt,
                LocationName = b.Location?.Name,
                LocationTimeZone = locationTimeZone
            };
        }
    }
}
