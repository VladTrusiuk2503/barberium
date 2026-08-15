using Microsoft.EntityFrameworkCore;
using server.Constants;
using server.Data;
using server.Models;

namespace server.Services;

public static class SuperAdminSeeder
{
    public static async Task SeedAsync(IServiceProvider services, IConfiguration configuration)
    {
        // Render.com: Super__Login, Super__Password → Super:Login, Super:Password
        // Local: SuperAdmin:Email, SuperAdmin:Password in appsettings.local.json
        var email = configuration["Super:Login"]
            ?? configuration["SuperAdmin:Email"];
        var password = configuration["Super:Password"]
            ?? configuration["SuperAdmin:Password"];

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            Console.WriteLine(
                "SuperAdmin seed skipped (set Super__Login + Super__Password on Render, " +
                "or SuperAdmin:Email + SuperAdmin:Password locally).");
            return;
        }

        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var user = await context.Users
            .FirstOrDefaultAsync(u => u.Email == normalizedEmail || u.Username == normalizedEmail);

        if (user == null)
        {
            user = new User
            {
                Id = Guid.NewGuid(),
                Username = normalizedEmail,
                Email = normalizedEmail,
                Role = UserRoles.SuperAdmin,
                Password = PasswordHasher.HashPassword(password),
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow,
                SubscriptionStatus = "active",
                TrialEndDate = DateTime.UtcNow.AddYears(100),
                TrialStartedAt = DateTime.UtcNow
            };
            context.Users.Add(user);
            Console.WriteLine($"SuperAdmin created: {normalizedEmail}");
        }
        else
        {
            user.Role = UserRoles.SuperAdmin;
            user.Email = normalizedEmail;
            user.Username = normalizedEmail;
            user.Password = PasswordHasher.HashPassword(password);
            user.SubscriptionStatus = "active";
            user.TrialEndDate = DateTime.UtcNow.AddYears(100);
            user.UpdatedAt = DateTime.UtcNow;
            Console.WriteLine($"SuperAdmin updated: {normalizedEmail}");
        }

        await context.SaveChangesAsync();
    }
}
