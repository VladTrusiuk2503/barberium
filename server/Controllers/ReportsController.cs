using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ReportsController : ControllerBase
    {
        private readonly IReportService _reportService;
        private readonly ILogger<ReportsController> _logger;
        private readonly ICurrentUserContext _userContext;

        public ReportsController(IReportService reportService, ILogger<ReportsController> logger, ICurrentUserContext userContext)
        {
            _reportService = reportService;
            _logger = logger;
            _userContext = userContext;
        }

        [HttpGet("Dashboard")]
        public async Task<ActionResult<ReportDashboard>> GetDashboardData(
            [FromQuery] ReportPeriod period = ReportPeriod.CurrentWeek,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null,
            [FromQuery] int? masterId = null)
        {
            try
            {
                if (period == ReportPeriod.Custom && (!startDate.HasValue || !endDate.HasValue))
                {
                    return BadRequest(new { message = "Custom period requires startDate and endDate." });
                }

                if (period == ReportPeriod.Custom && startDate > endDate)
                {
                    return BadRequest(new { message = "startDate must be on or before endDate." });
                }

                _logger.LogInformation(
                    "Getting dashboard data. Period: {Period}, MasterId: {MasterId}",
                    period,
                    masterId);
                var locationId = _userContext.LocationId;

                var dashboard = await _reportService.GetDashboardDataAsync(
                    period, startDate, endDate, locationId, masterId);

                return Ok(dashboard);
            }
            catch (ArgumentException ex)
            {
                _logger.LogWarning("Invalid report request: {Message}", ex.Message);
                return BadRequest(new { message = ex.Message });
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogError($"Unauthorized: {ex.Message}");
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError($"Error getting dashboard: {ex.Message}");
                return StatusCode(500, new { error = ex.Message });
            }
        }
    }
}