using System.Security.Claims;

namespace server.Services;

public interface ICurrentUserContext
{
    Guid UserId { get; }
    Guid LocationId { get; }
}

public class CurrentUserContext : ICurrentUserContext
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUserContext(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    private ClaimsPrincipal User =>
        _httpContextAccessor.HttpContext?.User
        ?? throw new UnauthorizedAccessException("User not authenticated");

    public Guid UserId
    {
        get
        {
            var userIdClaim =
                User.FindFirst("UserId")?.Value
                ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(userIdClaim) || !Guid.TryParse(userIdClaim, out var userId))
                throw new UnauthorizedAccessException("User not found");

            return userId;
        }
    }

    public Guid LocationId
    {
        get
        {
            var locationIdClaim = User.FindFirst("DefaultLocationId")?.Value;
            if (string.IsNullOrEmpty(locationIdClaim) || !Guid.TryParse(locationIdClaim, out var locationId))
                throw new UnauthorizedAccessException("Location not defined");

            return locationId;
        }
    }
}
