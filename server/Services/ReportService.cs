using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using System.Globalization;

namespace server.Services
{
    public interface IReportService
    {
        Task<ReportDashboard> GetDashboardDataAsync(
            ReportPeriod period,
            DateTime? startDate,
            DateTime? endDate,
            Guid locationId,
            int? masterId = null);
    }

    public class ReportService : IReportService
    {
        private static readonly CultureInfo UsCurrency = CultureInfo.CreateSpecificCulture("en-US");

        private readonly ApplicationDbContext _context;
        private readonly ILogger<ReportService> _logger;

        public ReportService(ApplicationDbContext context, ILogger<ReportService> logger)
        {
            _context = context;
            _logger = logger;
        }

        public async Task<ReportDashboard> GetDashboardDataAsync(
            ReportPeriod period,
            DateTime? startDate,
            DateTime? endDate,
            Guid locationId,
            int? masterId = null)
        {
            if (masterId.HasValue)
            {
                var masterExists = await _context.Masters
                    .AsNoTracking()
                    .AnyAsync(m => m.Id == masterId.Value && m.LocationId == locationId);
                if (!masterExists)
                {
                    throw new ArgumentException("Barber not found for this location.");
                }
            }

            var (periodStart, periodEnd) = CalculateDateRange(period, startDate, endDate);
            periodStart = periodStart.ToUniversalTime();
            periodEnd = periodEnd.ToUniversalTime();

            var (previousPeriodStart, previousPeriodEnd) = CalculatePreviousPeriod(periodStart, periodEnd);
            previousPeriodStart = previousPeriodStart.ToUniversalTime();
            previousPeriodEnd = previousPeriodEnd.ToUniversalTime();

            _logger.LogInformation(
                "Report dashboard period={Period} location={LocationId} master={MasterId} range={Start:u}..{End:u}",
                period, locationId, masterId, periodStart, periodEnd);

            var current = await GetPeriodBookingStatsAsync(periodStart, periodEnd, locationId, masterId);
            var previous = await GetPeriodBookingStatsAsync(previousPeriodStart, previousPeriodEnd, locationId, masterId);

            var revenueTrend = await GetRevenueTrendAsync(periodStart, periodEnd, locationId, masterId);
            var serviceBreakdown = masterId.HasValue
                ? await GetServiceBreakdownAsync(periodStart, periodEnd, locationId, masterId.Value)
                : [];

            var noShowPercentage = current.BookingsCount > 0
                ? Math.Round((double)current.NoShowCount / current.BookingsCount * 100, 1)
                : 0;
            var previousNoShowPercentage = previous.BookingsCount > 0
                ? Math.Round((double)previous.NoShowCount / previous.BookingsCount * 100, 1)
                : 0;

            return new ReportDashboard
            {
                Cards =
                [
                    new DashboardCard
                    {
                        Title = "Total Revenue",
                        MainValue = current.Revenue.ToString("C", UsCurrency),
                        Trend = CalculateTrendIndicator(current.Revenue, previous.Revenue)
                    },
                    new DashboardCard
                    {
                        Title = "Number of Bookings",
                        MainValue = current.BookingsCount.ToString(),
                        Trend = CalculateTrendIndicator(current.BookingsCount, previous.BookingsCount)
                    },
                    new DashboardCard
                    {
                        Title = "Number of Clients",
                        MainValue = current.ClientsCount.ToString(),
                        Trend = new TrendIndicator
                        {
                            Trend = current.ClientsCount > previous.ClientsCount ? ReportTrend.Positive
                                   : current.ClientsCount < previous.ClientsCount ? ReportTrend.Negative
                                   : ReportTrend.Neutral,
                            ComparisonValue = Math.Abs(current.ClientsCount - previous.ClientsCount).ToString(),
                            ComparisonText = "clients"
                        }
                    },
                    new DashboardCard
                    {
                        Title = "No-Show Percentage",
                        MainValue = $"{noShowPercentage}%",
                        Trend = new TrendIndicator
                        {
                            Trend = noShowPercentage < previousNoShowPercentage ? ReportTrend.Positive
                                   : noShowPercentage > previousNoShowPercentage ? ReportTrend.Negative
                                   : ReportTrend.Neutral,
                            ComparisonValue = $"{Math.Abs(noShowPercentage - previousNoShowPercentage):0.0} p.p.",
                            ComparisonText = noShowPercentage < previousNoShowPercentage ? "improvement" : "deterioration"
                        }
                    }
                ],
                RevenueTrend = revenueTrend,
                ServiceBreakdown = serviceBreakdown
            };
        }

        private IQueryable<Booking> GetPeriodBookingsQuery(
            DateTime periodStart,
            DateTime periodEnd,
            Guid locationId,
            int? masterId)
        {
            var query = _context.Bookings
                .AsNoTracking()
                .Where(b => b.LocationId == locationId
                    && b.StartTime >= periodStart
                    && b.StartTime <= periodEnd);

            if (masterId.HasValue)
            {
                query = query.Where(b => b.MasterId == masterId.Value);
            }

            return query;
        }

        private sealed class PeriodBookingStats
        {
            public decimal Revenue { get; init; }
            public int BookingsCount { get; init; }
            public int ClientsCount { get; init; }
            public int NoShowCount { get; init; }
            public int CompletedCount { get; init; }
        }

        private async Task<PeriodBookingStats> GetPeriodBookingStatsAsync(
            DateTime periodStart,
            DateTime periodEnd,
            Guid locationId,
            int? masterId)
        {
            var completed = Booking.StatusType.Completed;
            var cancelled = Booking.StatusType.Cancelled;
            var noShow = Booking.StatusType.NoShow;

            var periodBookings = GetPeriodBookingsQuery(periodStart, periodEnd, locationId, masterId);

            var aggregates = await periodBookings
                .GroupBy(_ => 1)
                .Select(g => new PeriodBookingStats
                {
                    Revenue = g.Where(b => b.Status == completed).Sum(b => (decimal?)b.TotalPrice) ?? 0m,
                    BookingsCount = g.Count(b => b.Status != cancelled),
                    NoShowCount = g.Count(b => b.Status == noShow),
                    CompletedCount = g.Count(b => b.Status == completed),
                    ClientsCount = 0
                })
                .FirstOrDefaultAsync() ?? new PeriodBookingStats();

            var clientsCount = await periodBookings
                .Where(b => b.Status == completed && b.ClientId != null)
                .Select(b => b.ClientId!.Value)
                .Distinct()
                .CountAsync();

            return new PeriodBookingStats
            {
                Revenue = aggregates.Revenue,
                BookingsCount = aggregates.BookingsCount,
                NoShowCount = aggregates.NoShowCount,
                CompletedCount = aggregates.CompletedCount,
                ClientsCount = clientsCount
            };
        }

        private async Task<List<ReportChartPoint>> GetRevenueTrendAsync(
            DateTime periodStart,
            DateTime periodEnd,
            Guid locationId,
            int? masterId)
        {
            var completed = Booking.StatusType.Completed;
            var cancelled = Booking.StatusType.Cancelled;

            var bookingsQuery = GetPeriodBookingsQuery(periodStart, periodEnd, locationId, masterId)
                .Where(b => b.Status != cancelled);

            var bookings = await bookingsQuery
                .Select(b => new { b.StartTime, b.TotalPrice, b.Status })
                .ToListAsync();

            var buckets = BuildChartBuckets(periodStart, periodEnd);
            var points = new List<ReportChartPoint>(buckets.Count);

            foreach (var bucket in buckets)
            {
                var inBucket = bookings
                    .Where(b => b.StartTime >= bucket.Start && b.StartTime <= bucket.End)
                    .ToList();

                points.Add(new ReportChartPoint
                {
                    Label = bucket.Label,
                    Revenue = inBucket
                        .Where(b => b.Status == completed)
                        .Sum(b => b.TotalPrice),
                    Bookings = inBucket.Count
                });
            }

            return points;
        }

        private async Task<List<ServiceBreakdown>> GetServiceBreakdownAsync(
            DateTime periodStart,
            DateTime periodEnd,
            Guid locationId,
            int masterId)
        {
            var completed = Booking.StatusType.Completed;

            var serviceRevenues = await _context.BookingServices
                .AsNoTracking()
                .Where(bs => bs.Booking.LocationId == locationId
                    && bs.Booking.MasterId == masterId
                    && bs.Booking.StartTime >= periodStart
                    && bs.Booking.StartTime <= periodEnd
                    && bs.Booking.Status == completed)
                .GroupBy(bs => bs.Service.Name)
                .Select(g => new { ServiceName = g.Key, Revenue = g.Sum(bs => bs.Price) })
                .OrderByDescending(x => x.Revenue)
                .Take(8)
                .ToListAsync();

            var totalRevenue = serviceRevenues.Sum(s => s.Revenue);

            return serviceRevenues
                .Select(s => new ServiceBreakdown
                {
                    ServiceName = s.ServiceName,
                    Revenue = s.Revenue,
                    Percentage = totalRevenue > 0
                        ? Math.Round(s.Revenue / totalRevenue * 100, 1)
                        : 0
                })
                .ToList();
        }

        internal sealed record ChartBucket(DateTime Start, DateTime End, string Label);

        internal static List<ChartBucket> BuildChartBuckets(DateTime periodStart, DateTime periodEnd)
        {
            var startDate = periodStart.Date;
            var endDate = periodEnd.Date;
            var totalDays = (endDate - startDate).TotalDays + 1;
            var bucketDays = totalDays <= 14 ? 1 : totalDays <= 90 ? 7 : (int)Math.Max(1, Math.Ceiling(totalDays / 12));

            var buckets = new List<ChartBucket>();
            var cursor = startDate;

            while (cursor <= endDate)
            {
                var bucketEndDate = cursor.AddDays(bucketDays - 1);
                if (bucketEndDate > endDate)
                {
                    bucketEndDate = endDate;
                }

                var bucketStart = cursor;
                var bucketEnd = bucketEndDate.AddDays(1).AddTicks(-1);

                buckets.Add(new ChartBucket(
                    bucketStart,
                    bucketEnd,
                    FormatBucketLabel(bucketStart, bucketEndDate, bucketDays)));

                cursor = bucketEndDate.AddDays(1);
            }

            return buckets;
        }

        private static string FormatBucketLabel(DateTime bucketStart, DateTime bucketEndDate, int bucketDays)
        {
            if (bucketDays == 1)
            {
                return bucketStart.ToString("MMM d", CultureInfo.InvariantCulture);
            }

            if (bucketStart.Month == bucketEndDate.Month && bucketStart.Year == bucketEndDate.Year)
            {
                return $"{bucketStart:MMM d}–{bucketEndDate:d}";
            }

            return $"{bucketStart:MMM d}–{bucketEndDate:MMM d}";
        }

        internal static (DateTime start, DateTime end) CalculateDateRange(
            ReportPeriod period,
            DateTime? customStart,
            DateTime? customEnd)
        {
            var now = DateTime.UtcNow;
            return period switch
            {
                ReportPeriod.Daily => (now.Date, now.Date.AddDays(1).AddTicks(-1)),
                ReportPeriod.Weekly => WeekRange(now, startOnMonday: false),
                ReportPeriod.Monthly => MonthRange(now.Year, now.Month),
                ReportPeriod.CurrentWeek => WeekRange(now, startOnMonday: true),
                ReportPeriod.Yesterday => YesterdayRange(now),
                ReportPeriod.CurrentMonth => MonthRange(now.Year, now.Month),
                ReportPeriod.Last30Days => (now.AddDays(-30).Date, now.Date.AddDays(1).AddTicks(-1)),
                ReportPeriod.Custom when customStart.HasValue && customEnd.HasValue =>
                    (customStart.Value.Date, customEnd.Value.Date.AddDays(1).AddTicks(-1)),
                _ => (now.Date.AddDays(-7), now.Date.AddDays(1).AddTicks(-1))
            };
        }

        internal static (DateTime start, DateTime end) CalculatePreviousPeriod(DateTime currentStart, DateTime currentEnd)
        {
            var duration = currentEnd - currentStart;
            return (currentStart - duration, currentEnd - duration);
        }

        private static (DateTime start, DateTime end) WeekRange(DateTime now, bool startOnMonday)
        {
            var dayOffset = startOnMonday
                ? ((int)now.DayOfWeek + 6) % 7
                : (int)now.DayOfWeek;
            var weekStart = now.AddDays(-dayOffset).Date;
            return (weekStart, weekStart.AddDays(7).AddTicks(-1));
        }

        private static (DateTime start, DateTime end) YesterdayRange(DateTime now)
        {
            var yesterday = now.AddDays(-1).Date;
            return (yesterday, yesterday.AddDays(1).AddTicks(-1));
        }

        private static (DateTime start, DateTime end) MonthRange(int year, int month)
        {
            var monthStart = new DateTime(year, month, 1, 0, 0, 0, DateTimeKind.Utc);
            return (monthStart, monthStart.AddMonths(1).AddTicks(-1));
        }

        internal static TrendIndicator CalculateTrendIndicator(decimal currentValue, decimal previousValue, string unit = "%")
        {
            if (previousValue == 0)
            {
                return new TrendIndicator
                {
                    Trend = ReportTrend.Neutral,
                    ComparisonValue = "0%",
                    ComparisonText = "no data for comparison"
                };
            }

            var percentageChange = (currentValue - previousValue) / previousValue * 100;
            return BuildTrend(percentageChange, unit);
        }

        internal static TrendIndicator CalculateTrendIndicator(int currentValue, int previousValue, string unit = "%")
            => CalculateTrendIndicator((decimal)currentValue, previousValue, unit);

        private static TrendIndicator BuildTrend(decimal percentageChange, string unit)
        {
            return new TrendIndicator
            {
                Trend = percentageChange > 0 ? ReportTrend.Positive
                       : percentageChange < 0 ? ReportTrend.Negative
                       : ReportTrend.Neutral,
                ComparisonValue = $"{percentageChange:+0.##;-0.##;0}{unit}",
                ComparisonText = "compared to previous period"
            };
        }
    }
}
