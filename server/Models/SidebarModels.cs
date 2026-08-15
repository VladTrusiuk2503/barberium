namespace server.Models { 
    public class SimpleLocation
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Address { get; set; } = string.Empty;
        public bool IsCurrent { get; set; }
        public string Slug { get; set; } = string.Empty;
        public string? Phone { get; set; }
        public string? Email { get; set; }
        public string? LogoUrl { get; set; }
    }
    public class SidebarData
    {
        public string? LogoUrl { get; set; }
        public string? BookingSlug { get; set; }
        public string? BookingButtonColor { get; set; }
        public string? BookingFont { get; set; }
        public List<SimpleLocation> Locations { get; set; } = new();
    }

    public class UpdateBookingButtonColorRequest
    {
        public string? BookingButtonColor { get; set; }
    }

    public class UpdateBookingFontRequest
    {
        public string? BookingFont { get; set; }
    }
}