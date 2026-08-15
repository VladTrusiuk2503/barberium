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
    public class ServicesController : ControllerBase
    {
        private readonly IServiceService _serviceService;
        private readonly ILogger<ServicesController> _logger;
        private readonly ICurrentUserContext _userContext;

        public ServicesController(IServiceService serviceService, ILogger<ServicesController> logger, ICurrentUserContext userContext)
        {
            _serviceService = serviceService;
            _logger = logger;
            _userContext = userContext;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Service>>> GetServices()
        {
            try
            {
                var locationId = _userContext.LocationId;
                _logger.LogInformation($"Getting services for locationId: {locationId}");
                var services = await _serviceService.GetServicesByLocationAsync(locationId);
                return Ok(services);
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogWarning(ex, "Unauthorized access in GetServices");
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting services");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Service>> GetService(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var service = await _serviceService.GetServiceByIdAsync(id, locationId);
                if (service == null)
                {
                    _logger.LogWarning($"Service {id} not found for location {locationId}");
                    return NotFound();
                }
                return Ok(service);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error getting service {id}");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpPost]
        public async Task<ActionResult<Service>> CreateService(ServiceCreateUpdateModel model)
        {
            try
            {
                if (!ModelState.IsValid)
                {
                    return BadRequest(ModelState);
                }

                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;

                _logger.LogInformation($"User {userId} creating service for location {locationId}");

                if (model.LocationId != locationId)
                {
                    _logger.LogWarning($"LocationId mismatch: token={locationId}, request={model.LocationId}");
                    return BadRequest(new { message = "LocationId does not match user's location" });
                }

                var service = await _serviceService.CreateServiceAsync(model, locationId);
                _logger.LogInformation($"Service created with ID: {service.Id}");
                return CreatedAtAction(nameof(GetService), new { id = service.Id }, service);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating service");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Service>> UpdateService(int id, ServiceCreateUpdateModel model)
        {
            try
            {
                if (!ModelState.IsValid)
                {
                    return BadRequest(ModelState);
                }

                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;

                _logger.LogInformation($"User {userId} updating service {id} for location {locationId}");

                if (model.LocationId != locationId)
                {
                    _logger.LogWarning($"LocationId mismatch: token={locationId}, request={model.LocationId}");
                    return BadRequest(new { message = "LocationId does not match user's location" });
                }

                var service = await _serviceService.UpdateServiceAsync(id, model, locationId);
                if (service == null)
                {
                    _logger.LogWarning($"Service {id} not found for location {locationId}");
                    return NotFound();
                }

                _logger.LogInformation($"Service {id} updated successfully");
                return Ok(service);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error updating service {id}");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteService(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;

                _logger.LogInformation($"User {userId} deleting service {id} for location {locationId}");

                var result = await _serviceService.DeleteServiceAsync(id, locationId);
                if (!result)
                {
                    _logger.LogWarning($"Service {id} not found for location {locationId}");
                    return NotFound();
                }

                _logger.LogInformation($"Service {id} deleted successfully");
                return NoContent();
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error deleting service {id}");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }

        [HttpGet("master/{masterId}")]
        public async Task<ActionResult<IEnumerable<Service>>> GetServicesByMaster(int masterId)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var services = await _serviceService.GetServicesByMasterIdAsync(masterId, locationId);
                return Ok(services);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error getting services for master {masterId}");
                return StatusCode(500, new { message = "Internal server error" });
            }
        }
    }
}