using System;
using System.Collections.Generic;
using System.Linq;

namespace server.Services
{
    public interface ITimeZoneHelper
    {
        DateTime ConvertToLocationTime(DateTime utcDateTime, string locationTimeZoneId);
        DateTime ConvertToUtc(DateTime locationDateTime, string locationTimeZoneId);
        bool IsValidTimeZone(string timeZoneId);
        List<string> GetAvailableTimeZones();
        TimeZoneInfo GetTimeZoneInfo(string timeZoneId);
        DateTime GetCurrentLocationTime(string locationTimeZoneId);
        TimeSpan GetOffsetFromUtc(string locationTimeZoneId);
        DateTime GetStartOfDayInLocation(DateTime date, string locationTimeZoneId);
        DateTime GetEndOfDayInLocation(DateTime date, string locationTimeZoneId);
    }

    public class TimeZoneHelper : ITimeZoneHelper
    {
        private readonly ILogger<TimeZoneHelper> _logger;

        public TimeZoneHelper(ILogger<TimeZoneHelper> logger)
        {
            _logger = logger;
        }

        public DateTime ConvertToLocationTime(DateTime utcDateTime, string locationTimeZoneId)
        {
            try
            {
                var utcDateTimeSpecified = DateTime.SpecifyKind(utcDateTime, DateTimeKind.Utc);
                var timeZone = GetTimeZoneInfo(locationTimeZoneId);
                var result = TimeZoneInfo.ConvertTimeFromUtc(utcDateTimeSpecified, timeZone);

                _logger.LogInformation(
                    "TimeZone conversion: UTC={Utc}, Tz={Tz}, Result={Result}, ResultKind={Kind}",
                    utcDateTimeSpecified, locationTimeZoneId, result, result.Kind);

                return result;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error converting time");
                return utcDateTime;
            }
        }

        public DateTime ConvertToUtc(DateTime locationDateTime, string locationTimeZoneId)
        {
            try
            {
                var timeZone = GetTimeZoneInfo(locationTimeZoneId);
                var locationDateTimeUnspecified = DateTime.SpecifyKind(locationDateTime, DateTimeKind.Unspecified);
                return TimeZoneInfo.ConvertTimeToUtc(locationDateTimeUnspecified, timeZone);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error converting location time to UTC for timezone {TimeZone}", locationTimeZoneId);
                return locationDateTime;
            }
        }

        public bool IsValidTimeZone(string timeZoneId)
        {
            return TryResolveTimeZoneInfo(timeZoneId, out _);
        }

        public List<string> GetAvailableTimeZones()
        {
            return TimeZoneInfo.GetSystemTimeZones()
                .Select(tz =>
                {
                    if (TimeZoneInfo.TryConvertWindowsIdToIanaId(tz.Id, out var ianaId))
                        return ianaId;
                    return tz.Id;
                })
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(id => id)
                .ToList();
        }

        public TimeZoneInfo GetTimeZoneInfo(string timeZoneId)
        {
            if (TryResolveTimeZoneInfo(timeZoneId, out var timeZoneInfo))
                return timeZoneInfo;

            _logger.LogWarning("TimeZone {TimeZoneId} not found, falling back to UTC", timeZoneId);
            return TimeZoneInfo.Utc;
        }

        public DateTime GetCurrentLocationTime(string locationTimeZoneId)
        {
            return ConvertToLocationTime(DateTime.UtcNow, locationTimeZoneId);
        }

        public TimeSpan GetOffsetFromUtc(string locationTimeZoneId)
        {
            var timeZone = GetTimeZoneInfo(locationTimeZoneId);
            return timeZone.GetUtcOffset(DateTime.UtcNow);
        }

        public DateTime GetStartOfDayInLocation(DateTime date, string locationTimeZoneId)
        {
            var locationDate = date.Kind == DateTimeKind.Utc
                ? ConvertToLocationTime(date, locationTimeZoneId)
                : date;
            var startOfDay = locationDate.Date;
            return startOfDay.Kind == DateTimeKind.Utc
                ? startOfDay
                : ConvertToUtc(startOfDay, locationTimeZoneId);
        }

        public DateTime GetEndOfDayInLocation(DateTime date, string locationTimeZoneId)
        {
            var nextDay = GetStartOfDayInLocation(date.AddDays(1), locationTimeZoneId);
            return nextDay.AddTicks(-1);
        }

        private static bool TryResolveTimeZoneInfo(string timeZoneId, out TimeZoneInfo timeZoneInfo)
        {
            timeZoneInfo = null!;

            if (string.IsNullOrWhiteSpace(timeZoneId))
                return false;

            try
            {
                timeZoneInfo = TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
                return true;
            }
            catch (TimeZoneNotFoundException)
            {
                if (TimeZoneInfo.TryConvertIanaIdToWindowsId(timeZoneId, out var windowsId))
                {
                    try
                    {
                        timeZoneInfo = TimeZoneInfo.FindSystemTimeZoneById(windowsId);
                        return true;
                    }
                    catch (TimeZoneNotFoundException)
                    {
                        return false;
                    }
                }

                return false;
            }
        }
    }
}
