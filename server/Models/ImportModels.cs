namespace server.Models
{
    public class ImportTargetFieldInfo
    {
        public string Key { get; set; } = string.Empty;
        public string Label { get; set; } = string.Empty;
        public bool Required { get; set; }
    }

    public class ImportPreviewResponse
    {
        public List<string> Columns { get; set; } = new();
        public Dictionary<string, string?> SuggestedMapping { get; set; } = new();
        public List<ImportTargetFieldInfo> TargetFields { get; set; } = new();
        public List<ImportRowPreview> Rows { get; set; } = new();
        public int TotalRows { get; set; }
        public int ValidRows { get; set; }
        public int PreviewLimit { get; set; }
    }

    public class ImportRowPreview
    {
        public int RowNumber { get; set; }
        public string ClientName { get; set; } = string.Empty;
        public string? ClientPhone { get; set; }
        public string ServiceName { get; set; } = string.Empty;
        public string MasterName { get; set; } = string.Empty;
        public string BookingDateTime { get; set; } = string.Empty;
        public string? Status { get; set; }
        public string? TotalPrice { get; set; }
        public bool IsValid { get; set; }
        public List<string> Warnings { get; set; } = new();
        public List<string> Errors { get; set; } = new();
    }

    public class ImportConfirmRequest
    {
        public Dictionary<string, string?> ColumnMapping { get; set; } = new();
    }

    public class ImportConfirmResponse
    {
        public int ImportedCount { get; set; }
        public int SkippedCount { get; set; }
        public List<ImportRowPreview> FailedRows { get; set; } = new();
    }
}
