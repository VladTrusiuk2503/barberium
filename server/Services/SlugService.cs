using Microsoft.EntityFrameworkCore;
using server.Data;

namespace server.Services;

public interface ISlugService
{
    Task<string> GenerateUniqueSlugAsync(string baseName, Guid? excludeLocationId = null);
    Task<string> GenerateUniqueBusinessSlugAsync(string baseName, Guid? excludeUserId = null);
}

public class SlugService : ISlugService
{
    private readonly ApplicationDbContext _context;

    public SlugService(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<string> GenerateUniqueSlugAsync(string baseName, Guid? excludeLocationId = null)
    {
        var slug = Slugify(baseName);
        var uniqueSlug = slug;
        var counter = 1;

        while (await _context.LocationSettings.AnyAsync(l =>
                   l.Slug == uniqueSlug && (!excludeLocationId.HasValue || l.Id != excludeLocationId.Value)))
        {
            uniqueSlug = $"{slug}-{counter}";
            counter++;
        }

        return uniqueSlug;
    }

    public async Task<string> GenerateUniqueBusinessSlugAsync(string baseName, Guid? excludeUserId = null)
    {
        var slug = Slugify(baseName);
        var uniqueSlug = slug;
        var counter = 1;

        while (await _context.Users.AnyAsync(u =>
                   u.BookingSlug == uniqueSlug && (!excludeUserId.HasValue || u.Id != excludeUserId.Value)))
        {
            uniqueSlug = $"{slug}-{counter}";
            counter++;
        }

        return uniqueSlug;
    }

    private static string Slugify(string input)
    {
        if (string.IsNullOrWhiteSpace(input))
            return "location";

        var slug = input.ToLowerInvariant().Trim();
        slug = System.Text.RegularExpressions.Regex.Replace(slug, @"[^a-z0-9\s-]", "");
        slug = System.Text.RegularExpressions.Regex.Replace(slug, @"\s+", "-");
        slug = System.Text.RegularExpressions.Regex.Replace(slug, @"-+", "-").Trim('-');
        return string.IsNullOrEmpty(slug) ? "location" : slug;
    }
}
