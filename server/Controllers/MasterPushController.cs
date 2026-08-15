using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/master/push")]
    [Authorize(Roles = "Master")]
    public class MasterPushController : ControllerBase
    {
        private readonly IWebPushService _webPush;

        public MasterPushController(IWebPushService webPush)
        {
            _webPush = webPush;
        }

        [HttpGet("vapid-public-key")]
        [AllowAnonymous]
        public IActionResult GetVapidPublicKey()
        {
            var key = _webPush.GetPublicKey();
            if (string.IsNullOrWhiteSpace(key))
            {
                return NotFound(new { message = "Web Push is not configured" });
            }
            return Ok(new { publicKey = key });
        }

        [HttpPost("subscribe")]
        public async Task<IActionResult> Subscribe([FromBody] PushSubscribeRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Endpoint) ||
                string.IsNullOrWhiteSpace(request.P256dh) ||
                string.IsNullOrWhiteSpace(request.Auth))
            {
                return BadRequest(new { message = "Invalid subscription" });
            }

            var masterId = GetMasterId();
            await _webPush.SaveSubscriptionAsync(masterId, request.Endpoint, request.P256dh, request.Auth);
            return Ok(new { success = true });
        }

        [HttpPost("unsubscribe")]
        public async Task<IActionResult> Unsubscribe([FromBody] PushUnsubscribeRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Endpoint))
            {
                return BadRequest(new { message = "Endpoint required" });
            }

            var masterId = GetMasterId();
            await _webPush.RemoveSubscriptionAsync(masterId, request.Endpoint);
            return Ok(new { success = true });
        }

        private int GetMasterId()
        {
            var claim = User.FindFirst("MasterId")?.Value;
            if (string.IsNullOrEmpty(claim) || !int.TryParse(claim, out var masterId))
            {
                throw new UnauthorizedAccessException("Master not defined");
            }
            return masterId;
        }
    }

    public class PushSubscribeRequest
    {
        [Required]
        public string Endpoint { get; set; } = string.Empty;
        [Required]
        public string P256dh { get; set; } = string.Empty;
        [Required]
        public string Auth { get; set; } = string.Empty;
    }

    public class PushUnsubscribeRequest
    {
        [Required]
        public string Endpoint { get; set; } = string.Empty;
    }
}
