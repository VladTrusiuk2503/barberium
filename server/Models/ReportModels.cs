namespace server.Models
{
    public enum ReportTrend
    {
        Neutral = 0,
        Positive = 1,
        Negative = 2
    }
    public enum ReportPeriod
    {
        Daily, 
        Weekly,
        Monthly,
        CurrentWeek,
        Yesterday,
        CurrentMonth,
        Last30Days,
        Custom
    }
    public class TrendIndicator
    {
        public ReportTrend Trend { get; set; }
        public string ComparisonValue { get; set; } = "";
        public string ComparisonText { get; set; } = "";
    }
    public class DashboardCard
    {
        public string Title { get; set; } = "";
        public string MainValue { get; set; } = "";
        public TrendIndicator Trend { get; set; } = new TrendIndicator();
        public string? SecondaryValue { get; set; }
        public string? SecondaryText { get; set; }
    }
    public class ReportChartPoint
    {
        public string Label { get; set; } = "";
        public decimal Revenue { get; set; }
        public int Bookings { get; set; }
    }

    public class ServiceBreakdown
    {
        public string ServiceName { get; set; } = "";
        public decimal Revenue { get; set; }
        public decimal Percentage { get; set; }
    }

    public class ReportDashboard
    {
        public List<DashboardCard> Cards { get; set; } = new List<DashboardCard>();
        public List<ReportChartPoint> RevenueTrend { get; set; } = new List<ReportChartPoint>();
        public List<ServiceBreakdown> ServiceBreakdown { get; set; } = new List<ServiceBreakdown>();
    }
}   