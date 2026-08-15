using Microsoft.EntityFrameworkCore;
using server.Models;
using server.Utils;

namespace server.Extensions;

public static class ClientPhoneExtensions
{
    public static async Task<Client?> FindByPhoneAsync(
        this IQueryable<Client> clients,
        string? phone,
        Guid? locationId = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(phone))
            return null;

        var normalized = PhoneNumberHelper.NormalizeForStorage(phone);
        var query = clients.AsQueryable();
        if (locationId.HasValue)
            query = query.Where(c => c.LocationId == locationId.Value);

        var exact = await query.FirstOrDefaultAsync(
            c => c.PhoneNumber == normalized || c.PhoneNumber == phone.Trim(),
            cancellationToken);
        if (exact != null)
            return exact;

        var candidates = await query.ToListAsync(cancellationToken);
        return candidates.FirstOrDefault(c => PhoneNumberHelper.AreEquivalent(c.PhoneNumber, phone));
    }
}
