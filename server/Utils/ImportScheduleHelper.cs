using System.Globalization;
using System.Text.RegularExpressions;
using server.Models;

namespace server.Utils;

public static class ImportScheduleHelper
{
    private static readonly string[] DateOnlyFormats =
    [
        "yyyy-MM-dd",
        "MM/dd/yyyy",
        "M/d/yyyy",
        "dd/MM/yyyy",
        "d/M/yyyy",
    ];

    private static readonly Regex TimePattern = new(@"\d{1,2}:\d{2}", RegexOptions.Compiled);

    public static bool LooksLikeDateOnly(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return false;

        var trimmed = raw.Trim();

        if (TimePattern.IsMatch(trimmed))
            return false;

        if (trimmed.Contains("AM", StringComparison.OrdinalIgnoreCase) ||
            trimmed.Contains("PM", StringComparison.OrdinalIgnoreCase))
            return false;

        foreach (var format in DateOnlyFormats)
        {
            if (DateTime.TryParseExact(trimmed, format, CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
                return true;
        }

        return false;
    }

    public static string DayNameFromDateTime(DateTime dateTime) =>
        dateTime.DayOfWeek switch
        {
            DayOfWeek.Monday => "Monday",
            DayOfWeek.Tuesday => "Tuesday",
            DayOfWeek.Wednesday => "Wednesday",
            DayOfWeek.Thursday => "Thursday",
            DayOfWeek.Friday => "Friday",
            DayOfWeek.Saturday => "Saturday",
            _ => "Sunday",
        };

    public static bool IsTimeInWorkingHours(int timeMinutes, DaySchedule? daySchedule)
    {
        if (daySchedule is not { IsWorking: true } || daySchedule.Slots is not { Count: > 0 })
            return false;

        return daySchedule.Slots.Any(slot =>
        {
            if (string.IsNullOrWhiteSpace(slot.StartTime) || string.IsNullOrWhiteSpace(slot.EndTime))
                return false;

            var start = TimeToMinutes(slot.StartTime);
            var end = TimeToMinutes(slot.EndTime);
            return timeMinutes >= start && timeMinutes < end;
        });
    }

    public static IEnumerable<string> GetCalendarVisibilityWarnings(
        string rawBookingDateTime,
        DateTime parsedLocal,
        IReadOnlyList<DaySchedule> locationSchedule)
    {
        if (LooksLikeDateOnly(rawBookingDateTime))
        {
            yield return "Date has no time — will be saved as 12:00 AM; the appointment may not appear on the day schedule";
        }

        if (locationSchedule.Count == 0)
            yield break;

        var dayName = DayNameFromDateTime(parsedLocal);
        var daySchedule = locationSchedule.FirstOrDefault(d =>
            string.Equals(d.Day, dayName, StringComparison.OrdinalIgnoreCase));

        var timeMinutes = parsedLocal.Hour * 60 + parsedLocal.Minute;

        if (daySchedule is not { IsWorking: true })
        {
            yield return $"{dayName} is a non-working day — the appointment may not appear on the calendar";
            yield break;
        }

        if (!IsTimeInWorkingHours(timeMinutes, daySchedule))
        {
            yield return
                $"Time {parsedLocal:HH:mm} is outside location working hours — the appointment may not appear on the calendar";
        }
    }

    private static int TimeToMinutes(string time)
    {
        var parts = time.Split(':');
        if (parts.Length < 2)
            return 0;

        return int.Parse(parts[0], CultureInfo.InvariantCulture) * 60 +
               int.Parse(parts[1], CultureInfo.InvariantCulture);
    }
}
