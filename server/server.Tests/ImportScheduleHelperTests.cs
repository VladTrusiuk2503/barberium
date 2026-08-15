using server.Models;
using server.Utils;
using Xunit;

namespace server.Tests;

public class ImportScheduleHelperTests
{
    [Theory]
    [InlineData("2026-06-15", true)]
    [InlineData("06/15/2026", true)]
    [InlineData("2026-06-15 10:00:00", false)]
    [InlineData("6/15/2026 2:30 PM", false)]
    [InlineData("10:00", false)]
    public void LooksLikeDateOnly_DetectsDateWithoutTime(string raw, bool expected)
    {
        Assert.Equal(expected, ImportScheduleHelper.LooksLikeDateOnly(raw));
    }

    [Fact]
    public void GetCalendarVisibilityWarnings_FlagsDateOnly()
    {
        var schedule = WorkingWeekdaysNineToFive();

        var warnings = ImportScheduleHelper
            .GetCalendarVisibilityWarnings("2026-06-15", new DateTime(2026, 6, 15), schedule)
            .ToList();

        Assert.Contains(warnings, w => w.Contains("no time", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void GetCalendarVisibilityWarnings_FlagsTimeOutsideWorkingHours()
    {
        var schedule = WorkingWeekdaysNineToFive();
        var parsed = new DateTime(2026, 6, 15, 7, 0, 0);

        var warnings = ImportScheduleHelper
            .GetCalendarVisibilityWarnings("2026-06-15 07:00:00", parsed, schedule)
            .ToList();

        Assert.Contains(warnings, w => w.Contains("outside location working hours", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void GetCalendarVisibilityWarnings_FlagsNonWorkingDay()
    {
        var schedule = WorkingWeekdaysNineToFive();
        var parsed = new DateTime(2026, 6, 14, 10, 0, 0);

        var warnings = ImportScheduleHelper
            .GetCalendarVisibilityWarnings("2026-06-14 10:00:00", parsed, schedule)
            .ToList();

        Assert.Contains(warnings, w => w.Contains("non-working day", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void GetCalendarVisibilityWarnings_NoWarningForValidSlot()
    {
        var schedule = WorkingWeekdaysNineToFive();
        var parsed = new DateTime(2026, 6, 15, 10, 0, 0);

        var warnings = ImportScheduleHelper
            .GetCalendarVisibilityWarnings("2026-06-15 10:00:00", parsed, schedule)
            .ToList();

        Assert.Empty(warnings);
    }

    private static List<DaySchedule> WorkingWeekdaysNineToFive() =>
    [
        new DaySchedule
        {
            Day = "Monday",
            IsWorking = true,
            Slots = [new TimeSlot { StartTime = "09:00", EndTime = "17:00" }],
        },
        new DaySchedule
        {
            Day = "Tuesday",
            IsWorking = true,
            Slots = [new TimeSlot { StartTime = "09:00", EndTime = "17:00" }],
        },
        new DaySchedule
        {
            Day = "Wednesday",
            IsWorking = true,
            Slots = [new TimeSlot { StartTime = "09:00", EndTime = "17:00" }],
        },
        new DaySchedule
        {
            Day = "Thursday",
            IsWorking = true,
            Slots = [new TimeSlot { StartTime = "09:00", EndTime = "17:00" }],
        },
        new DaySchedule
        {
            Day = "Friday",
            IsWorking = true,
            Slots = [new TimeSlot { StartTime = "09:00", EndTime = "17:00" }],
        },
        new DaySchedule { Day = "Saturday", IsWorking = false, Slots = [] },
        new DaySchedule { Day = "Sunday", IsWorking = false, Slots = [] },
    ];
}
