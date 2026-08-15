using server.Models;
using server.Services;
using Xunit;

namespace server.Tests;

public class ReportServiceTests
{
    [Theory]
    [InlineData(100, 80, ReportTrend.Positive)]
    [InlineData(50, 100, ReportTrend.Negative)]
    [InlineData(100, 100, ReportTrend.Neutral)]
    public void CalculateTrendIndicator_DecimalValues_ReturnsExpectedTrend(
        decimal current,
        decimal previous,
        ReportTrend expected)
    {
        var trend = ReportService.CalculateTrendIndicator(current, previous);
        Assert.Equal(expected, trend.Trend);
    }

    [Fact]
    public void CalculateTrendIndicator_ZeroPrevious_ReturnsNeutral()
    {
        var trend = ReportService.CalculateTrendIndicator(10, 0);
        Assert.Equal(ReportTrend.Neutral, trend.Trend);
        Assert.Contains("no data", trend.ComparisonText, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void CalculatePreviousPeriod_ShiftsBySameDuration()
    {
        var start = new DateTime(2026, 5, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(2026, 5, 7, 23, 59, 59, DateTimeKind.Utc);
        var duration = end - start;

        var (prevStart, prevEnd) = ReportService.CalculatePreviousPeriod(start, end);

        Assert.Equal(start - duration, prevStart);
        Assert.Equal(end - duration, prevEnd);
    }

    [Fact]
    public void CalculateDateRange_CustomPeriod_UsesInclusiveEndOfDay()
    {
        var start = new DateTime(2026, 5, 1);
        var end = new DateTime(2026, 5, 3);

        var (rangeStart, rangeEnd) = ReportService.CalculateDateRange(
            ReportPeriod.Custom,
            start,
            end);

        Assert.Equal(start.Date, rangeStart);
        Assert.Equal(end.Date.AddDays(1).AddTicks(-1), rangeEnd);
    }

    [Fact]
    public void BuildChartBuckets_SevenDayPeriod_ReturnsDailyBuckets()
    {
        var start = new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(2026, 6, 7, 23, 59, 59, DateTimeKind.Utc);

        var buckets = ReportService.BuildChartBuckets(start, end);

        Assert.Equal(7, buckets.Count);
        Assert.Equal("Jun 1", buckets[0].Label);
        Assert.Equal("Jun 7", buckets[6].Label);
    }

    [Fact]
    public void BuildChartBuckets_LongPeriod_UsesWeeklyOrLargerBuckets()
    {
        var start = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

        var buckets = ReportService.BuildChartBuckets(start, end);

        Assert.True(buckets.Count <= 14);
        Assert.True(buckets.Count >= 10);
    }
}
