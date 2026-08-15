using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using server.Models;
using server.Services;
using System.Security.Claims;

namespace server.Controllers
{
    [Route("api/[controller]")] 
    [ApiController]
    [Authorize]
    public class ClientsController : ControllerBase
    {
        private readonly IClientService _clientService;
        private readonly ICurrentUserContext _userContext;
        private readonly IUploadsPathProvider _uploads;

        public ClientsController(
            IClientService clientService,
            ICurrentUserContext userContext,
            IUploadsPathProvider uploads)
        {
            _clientService = clientService;
            _userContext = userContext;
            _uploads = uploads;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Client>>> GetClients([FromQuery] string? search = null)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var clients = await _clientService.GetAllClientsAsync(locationId);

                if (!string.IsNullOrEmpty(search))
                {
                    search = search.ToLower();
                    clients = clients.Where(c =>
                        c.FullName.ToLower().Contains(search) ||
                        c.PhoneNumber.Contains(search))
                        .ToList();
                }

                return Ok(clients);
            }
            catch (UnauthorizedAccessException ex)
            {
                Console.WriteLine($"UnauthorizedAccessException: {ex.Message}");
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Exception in GetClients: {ex.Message}");
                Console.WriteLine($"StackTrace: {ex.StackTrace}");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Client>> GetClientDetails(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var details = await _clientService.GetClientDetailsAsync(id, locationId);
                if (details == null) return NotFound();
                return Ok(details);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPost]
        public async Task<ActionResult<Client>> CreateClient(ClientCreateUpdateModel model)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var client = await _clientService.CreateClientAsync(model, locationId);
                return CreatedAtAction(nameof(GetClientDetails), new { id = client.Id }, client);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Error creating client: {ex.Message}" });
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Client>> UpdateClient(int id, ClientCreateUpdateModel model)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var client = await _clientService.UpdateClientAsync(id, model, locationId);
                if (client == null) return NotFound();
                return Ok(client);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Error updating client: {ex.Message}" });
            }
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteClient(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var result = await _clientService.DeleteClientAsync(id, locationId);
                if (!result) return NotFound();
                return NoContent();
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Error deleting client: {ex.Message}" });
            }
        }

        [HttpGet("search")]
        public async Task<ActionResult<IEnumerable<Client>>> SearchClients(
            [FromQuery] string phone,
            [FromQuery] string? name = null)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var clients = await _clientService.GetAllClientsAsync(locationId);

                var filteredClients = clients
                    .Where(c => c.PhoneNumber.Contains(phone))
                    .ToList();

                if (!string.IsNullOrEmpty(name))
                {
                    name = name.ToLower();
                    filteredClients = filteredClients
                        .Where(c => c.FullName.ToLower().Contains(name))
                        .ToList();
                }

                return Ok(filteredClients);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("{id}/bookings")]
        public async Task<ActionResult<IEnumerable<Booking>>> GetClientBookings(int id, [FromQuery] bool? upcoming = true)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var client = await _clientService.GetClientDetailsAsync(id, locationId);
                if (client == null) return NotFound();

                var bookings = client.Bookings;

                if (upcoming.HasValue)
                {
                    var now = DateTime.Now;
                    bookings = upcoming.Value
                        ? bookings.Where(b => b.StartTime > now).ToList()
                        : bookings.Where(b => b.StartTime <= now).ToList();
                }

                return Ok(bookings);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPost("{id}/avatar")]
        public async Task<ActionResult> UploadAvatar(int id, IFormFile file)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var client = await _clientService.GetClientDetailsAsync(id, locationId);
                if (client == null) return NotFound();

                if (file == null || file.Length == 0)
                    return BadRequest(new { message = "File not selected" });

                var allowedExtensions = new[] { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
                var extension = Path.GetExtension(file.FileName).ToLower();
                if (!allowedExtensions.Contains(extension))
                    return BadRequest(new { message = "Only JPG, PNG, GIF or WebP images are allowed" });

                if (file.Length > 5 * 1024 * 1024)
                    return BadRequest(new { message = "File size should not exceed 5MB" });

                var fileName = $"avatar_{id}_{Guid.NewGuid()}{extension}";
                var uploadsFolder = _uploads.GetFolderPath("clients");
                var filePath = Path.Combine(uploadsFolder, fileName);

                using (var stream = new FileStream(filePath, FileMode.Create))
                {
                    await file.CopyToAsync(stream);
                }

                var avatarUrl = _uploads.BuildPublicUrl("clients", fileName);

                var updateModel = new ClientCreateUpdateModel
                {
                    FullName = client.FullName,
                    PhoneNumber = client.PhoneNumber
                };

                var updatedClient = await _clientService.UpdateClientAsync(id, updateModel, locationId);

                return Ok(new { avatarUrl, message = "Avatar successfully uploaded" });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = $"Error uploading avatar: {ex.Message}" });
            }
        }
    }
}