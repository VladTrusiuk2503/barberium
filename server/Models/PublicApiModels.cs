namespace server.Models
{
    public class PublicBookingsQuery
    {
        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }
        public string? Status { get; set; }
        public int? MasterId { get; set; }
        public DateTime? UpdatedSince { get; set; }
        public int Page { get; set; } = 1;
        public int PageSize { get; set; } = 0;
    }

    public class PublicClientsQuery
    {
        public string? Search { get; set; }
        public DateTime? UpdatedSince { get; set; }
        public int Page { get; set; } = 1;
        public int PageSize { get; set; } = 0;
    }
}
