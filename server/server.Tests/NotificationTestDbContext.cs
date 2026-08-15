using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Tests;

internal sealed class NotificationTestDbContext : ApplicationDbContext
{
    public NotificationTestDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<WorkingDay>(entity =>
        {
            entity.Property(e => e.Slots)
                .HasConversion(
                    v => SerializeSlots(v),
                    v => DeserializeSlots(v));
        });
    }

    private static string? SerializeSlots(List<WorkingTimeSlot>? slots) =>
        slots == null ? null : JsonSerializer.Serialize(slots);

    private static List<WorkingTimeSlot>? DeserializeSlots(string? json)
    {
        if (string.IsNullOrEmpty(json))
            return null;

        return JsonSerializer.Deserialize<List<WorkingTimeSlot>>(json, JsonSerializerOptions.Default)
            ?? new List<WorkingTimeSlot>();
    }
}
