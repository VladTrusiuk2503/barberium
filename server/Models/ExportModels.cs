namespace server.Models
{
    public class ExportRequest
    {
        public string DataType { get; set; } = "clients";
        public Guid LocationId { get; set; }
        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }
    }
}