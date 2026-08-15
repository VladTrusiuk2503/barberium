using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using System.Linq;
using System.Security.Claims;

namespace server.Services
{
    public interface ISidebarService
    {
        Task<SidebarData> GetSidebarDataAsync();
    }

    public class SidebarService : ISidebarService
    {
        private readonly ApplicationDbContext _context;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public SidebarService(ApplicationDbContext context, IHttpContextAccessor httpContextAccessor)
        {
            _context = context;
            _httpContextAccessor = httpContextAccessor;
        }

        public async Task<SidebarData> GetSidebarDataAsync()
        {
            Console.WriteLine("=== GetSidebarDataAsync START ===");
            var sidebarData = new SidebarData();

            try
            {
                var username = _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                Console.WriteLine($"Current username from token: {username ?? "null"}");
                Console.WriteLine($"User authenticated: {_httpContextAccessor.HttpContext?.User?.Identity?.IsAuthenticated}");

                if (string.IsNullOrEmpty(username))
                {
                    Console.WriteLine("User not authenticated in SidebarService");
                    sidebarData.LogoUrl = "/default-logo.svg";
                    sidebarData.Locations = new List<SimpleLocation>();
                    return sidebarData;
                }

                var allLocations = await _context.LocationSettings.ToListAsync();
                Console.WriteLine($"Total LocationSettings records: {allLocations.Count}");
                foreach (var location in allLocations)
                {
                    Console.WriteLine($"  ID: {location.Id}");
                    Console.WriteLine($"  Name: {location.Name}");
                    Console.WriteLine($"  Slug: {location.Slug}"); // ������ ��������� slug
                    Console.WriteLine($"  LogoUrl: {location.LogoUrl ?? "NULL/EMPTY"}");
                    Console.WriteLine($"  Address: {location.Address}");
                    Console.WriteLine($"  ---");
                }

                var user = await _context.Users
                    .Include(u => u.UserLocations)
                        .ThenInclude(ul => ul.Location)
                    .FirstOrDefaultAsync(u => u.Username == username);

                Console.WriteLine($"User found: {(user != null ? "YES" : "NO")}");

                LocationSettings userLocation = null;

                if (user != null)
                {
                    var userLocations = user.UserLocations
                        .Where(ul => ul.Location != null)
                        .Select(ul => ul.Location)
                        .ToList();

                    Console.WriteLine($"User has {userLocations.Count} locations");

                    var defaultUserLocation = user.UserLocations
                        .FirstOrDefault(ul => ul.IsDefault && ul.Location != null);

                    if (defaultUserLocation != null)
                    {
                        userLocation = defaultUserLocation.Location;
                        Console.WriteLine($"Found default user location: {userLocation.Name}");
                    }
                    else if (userLocations.Any())
                    {
                        userLocation = userLocations.First();
                        Console.WriteLine($"Using first user location: {userLocation.Name}");
                    }

                    sidebarData.Locations = userLocations.Select(l => new SimpleLocation
                    {
                        Id = l.Id,
                        Name = l.Name,
                        Address = l.Address,
                        Slug = l.Slug ?? string.Empty,
                        Phone = l.Phone,
                        Email = l.Email,
                        LogoUrl = l.LogoUrl,
                        IsCurrent = (userLocation != null && l.Id == userLocation.Id)
                    }).ToList();
                    sidebarData.BookingSlug = user.BookingSlug;
                    sidebarData.BookingButtonColor = user.BookingButtonColor;
                    sidebarData.BookingFont = user.BookingFont;
                }

                var userLocationsWithLogo = user?.UserLocations
                    .Where(ul => ul.Location != null && !string.IsNullOrEmpty(ul.Location.LogoUrl))
                    .Select(ul => ul.Location)
                    .ToList() ?? new List<LocationSettings>();

                if (userLocation != null && !string.IsNullOrEmpty(userLocation.LogoUrl))
                {
                    Console.WriteLine($"Using user's location logo: {userLocation.LogoUrl}");
                    sidebarData.LogoUrl = userLocation.LogoUrl;
                }
                else if (userLocationsWithLogo.Any())
                {
                    var fallbackLogoLocation = userLocationsWithLogo.First();
                    Console.WriteLine($"Using logo from user's location: {fallbackLogoLocation.Name}");
                    sidebarData.LogoUrl = fallbackLogoLocation.LogoUrl;
                }
                else
                {
                    Console.WriteLine("No LogoUrl found for user's locations");
                    sidebarData.LogoUrl = "/default-logo.svg";
                }

                Console.WriteLine($"Final LogoUrl to return: {sidebarData.LogoUrl}");
                Console.WriteLine($"Locations count: {sidebarData.Locations.Count}");
                foreach (var loc in sidebarData.Locations)
                {
                    Console.WriteLine($"  Location: {loc.Name}, Slug: {loc.Slug}, IsCurrent: {loc.IsCurrent}");
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error in GetSidebarDataAsync: {ex.Message}");
                Console.WriteLine($"StackTrace: {ex.StackTrace}");
                sidebarData.LogoUrl = "/default-logo.svg";
                sidebarData.Locations = new List<SimpleLocation>();
            }

            Console.WriteLine("=== GetSidebarDataAsync END ===");
            return sidebarData;
        }
    }
}