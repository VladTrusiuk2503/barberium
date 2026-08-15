using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class StripePaymentController : ControllerBase
    {
        private readonly IStripeService _stripeService;
        private readonly ApplicationDbContext _context;
        private readonly ILogger<StripePaymentController> _logger;

        public StripePaymentController(
            IStripeService stripeService,
            ApplicationDbContext context,
            ILogger<StripePaymentController> logger)
        {
            _stripeService = stripeService;
            _context = context;
            _logger = logger;
        }

        [HttpPost("create-setup-intent")]
        public async Task<ActionResult<SetupIntentResponse>> CreateDepositPaymentIntent([FromBody] SetupIntentRequest request)
        {
            try
            {
                var booking = await _context.Bookings.FindAsync(request.BookingId);
                if (booking == null)
                    return NotFound(new { error = "Booking not found" });

                var bookingTotal = request.Amount > 0
                    ? request.Amount
                    : booking.TotalPrice;

                var result = await _stripeService.CreateDepositPaymentIntentAsync(
                    request.LocationId,
                    request.BookingId,
                    bookingTotal);

                return Ok(result);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error creating deposit PaymentIntent");
                return StatusCode(500, new { error = "Internal server error" });
            }
        }

        [HttpPost("confirm-authorization")]
        public async Task<IActionResult> ConfirmAuthorization([FromBody] ConfirmAuthorizationRequest request)
        {
            try
            {
                var confirmed = await _stripeService.ConfirmPaymentAuthorizationAsync(request.BookingId);
                if (!confirmed)
                    return BadRequest(new { error = "Payment is not authorized yet" });

                return Ok(new { success = true, message = "Deposit authorized" });
            }
            catch (ArgumentException ex)
            {
                return NotFound(new { error = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error confirming payment authorization");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("attach-payment-method")]
        [Obsolete("Use confirm-authorization after Stripe Elements confirms the PaymentIntent.")]
        public Task<IActionResult> AttachPaymentMethod([FromBody] PaymentMethodRequest request)
            => ConfirmAuthorization(new ConfirmAuthorizationRequest { BookingId = request.BookingId });

        [HttpPost("capture-payment")]
        public async Task<IActionResult> CaptureNoShowPenalty([FromBody] CapturePaymentRequest request)
        {
            try
            {
                var result = await _stripeService.CaptureNoShowPenaltyAsync(request.BookingId);
                if (result.Charged)
                {
                    return Ok(new
                    {
                        success = true,
                        message = result.Message,
                        amount = result.Amount
                    });
                }

                return Ok(new { success = false, skipped = true, message = result.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error capturing no-show penalty");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpPost("cancel-authorization/{bookingId}")]
        public async Task<IActionResult> CancelAuthorization(Guid bookingId)
        {
            try
            {
                await _stripeService.CancelAuthorizationAsync(bookingId);
                return Ok(new { success = true, message = "Payment authorization cancelled" });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error cancelling authorization");
                return StatusCode(500, new { error = ex.Message });
            }
        }

        [HttpGet("payment-status/{bookingId}")]
        public async Task<ActionResult> GetPaymentStatus(Guid bookingId)
        {
            var booking = await _context.Bookings
                .AsNoTracking()
                .Select(b => new
                {
                    b.Id,
                    b.IsPaymentAuthorized,
                    b.AuthorizedAmount,
                    b.PaymentAuthorizedAt,
                    b.PaymentCapturedAt,
                    b.PaymentCancelledAt,
                    b.Status
                })
                .FirstOrDefaultAsync(b => b.Id == bookingId);

            if (booking == null)
                return NotFound(new { error = "Booking not found" });

            return Ok(booking);
        }

        [HttpPost("webhook")]
        public async Task<IActionResult> Webhook(Guid locationId)
        {
            var json = await new StreamReader(HttpContext.Request.Body).ReadToEndAsync();
            var stripeSignature = Request.Headers["Stripe-Signature"].ToString();

            try
            {
                var result = await _stripeService.ProcessWebhookAsync(json, stripeSignature, locationId);
                return result ? Ok() : BadRequest();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Webhook processing failed for location {LocationId}", locationId);
                return BadRequest();
            }
        }
    }
}
