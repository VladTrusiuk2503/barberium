using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
namespace server.Models
{
    public class Client
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        public string FullName { get; set; }

        [Required]
        public string PhoneNumber { get; set; }

        public string? Email { get; set; } 

        public int BookingsCount { get; set; }
        public DateTime? LastBookingDate { get; set; }
        public Guid LocationId { get; set; }

        [ForeignKey("LocationId")]
        public LocationSettings Location { get; set; }
        public List<Booking> Bookings { get; set; } = new List<Booking>();
    }

    public class ClientCreateUpdateModel
    {
        [Required]
        public string FullName { get; set; }

        [Required]
        public string PhoneNumber { get; set; }

        public string? Email { get; set; } // ������ ������'������ ���� email
    }
}