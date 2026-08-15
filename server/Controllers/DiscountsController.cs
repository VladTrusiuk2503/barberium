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
    public class DiscountsController : ControllerBase
    {
        private readonly IDiscountService _discountService;
        private readonly ICurrentUserContext _userContext;

        public DiscountsController(IDiscountService discountService, ICurrentUserContext userContext)
        {
            _discountService = discountService;
            _userContext = userContext;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Discount>>> GetDiscounts([FromQuery] DiscountType? type)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var discounts = await _discountService.GetDiscountsByTypeAsync(type, locationId);
                return Ok(discounts);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<object>> GetDiscountDetails(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var details = await _discountService.GetDiscountDetailsAsync(id, locationId);
                if (details == null) return NotFound();
                return Ok(details);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPost]
        public async Task<ActionResult<Discount>> CreateDiscount(DiscountCreateUpdateModel model)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var userId = _userContext.UserId;
                var discount = await _discountService.CreateDiscountAsync(model, locationId);
                return CreatedAtAction(nameof(GetDiscountDetails), new { id = discount.Id }, discount);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Discount>> UpdateDiscount(int id, DiscountCreateUpdateModel model)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var discount = await _discountService.UpdateDiscountAsync(id, model, locationId);
                if (discount == null) return NotFound();
                return Ok(discount);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteDiscount(int id)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var result = await _discountService.DeleteDiscountAsync(id, locationId);
                if (!result) return NotFound();
                return NoContent();
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpGet("active")]
        public async Task<ActionResult<IEnumerable<object>>> GetActiveDiscounts([FromQuery] DiscountType? type)
        {
            try
            {
                var locationId = _userContext.LocationId;
                var discounts = await _discountService.GetDiscountsByTypeAsync(type, locationId);
                var activeDiscounts = discounts
                    .Where(d => d.IsActive &&
                        (!d.StartDate.HasValue || d.StartDate <= DateTime.Now) &&
                        (!d.EndDate.HasValue || d.EndDate >= DateTime.Now))
                    .Select(d => new
                    {
                        d.Id,
                        d.Name,
                        d.Type,
                        d.PromoCode,
                        Value = d.PromotionDetails != null ? d.PromotionDetails.Value : (decimal?)null,
                        ValueType = d.PromotionDetails != null ? d.PromotionDetails.ValueType : (DiscountValueType?)null
                    });
                return Ok(activeDiscounts);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }
    }
}