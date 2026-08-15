using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
namespace server.Services
{
    public interface IDiscountService
    {
        Task<IEnumerable<Discount>> GetDiscountsByTypeAsync(DiscountType? type, Guid? locationId);
        Task<object> GetDiscountDetailsAsync(int id, Guid? locationId);
        Task<Discount> CreateDiscountAsync(DiscountCreateUpdateModel model, Guid locationId);
        Task<Discount> UpdateDiscountAsync(int id, DiscountCreateUpdateModel model, Guid locationId);
        Task<bool> DeleteDiscountAsync(int id, Guid locationId);
        Task<List<ApplicableDiscount>> GetBestApplicableDiscountsAsync(
            int clientId,
            List<int> serviceIds,
            Guid locationId,
            string? promoCode = null);
    }
    public class ApplicableDiscount
    {
        public int DiscountId { get; set; }
        public string Name { get; set; }
        public DiscountType Type { get; set; }
        public string? PromoCode { get; set; }
        public decimal Value { get; set; }
        public DiscountValueType ValueType { get; set; }
        public decimal DiscountAmount { get; set; }
        public decimal FinalPrice { get; set; }
        public int? ServiceId { get; set; }
    }
    public class DiscountService : IDiscountService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<DiscountService> _logger;
        public DiscountService(ApplicationDbContext context, ILogger<DiscountService> logger)
        {
            _context = context;
            _logger = logger;
        }
        public async Task<IEnumerable<Discount>> GetDiscountsByTypeAsync(DiscountType? type, Guid? locationId = null)
        {
            var query = _context.Discounts.AsQueryable();
            if (type.HasValue)
            {
                query = query.Where(d => d.Type == type.Value);
            }
            if (locationId.HasValue)
            {
                query = query.Where(d => d.LocationId == locationId.Value);
            }
            return await query.ToListAsync();
        }
        public async Task<object> GetDiscountDetailsAsync(int id, Guid? locationId = null)
        {
            var query = _context.Discounts
                .Include(d => d.PromotionDetails)
                .Where(d => d.Id == id);

            if (locationId.HasValue)
            {
                query = query.Where(d => d.LocationId == locationId.Value);
            }

            var discount = await query.FirstOrDefaultAsync();
            if (discount == null)
                return null;

            return new
            {
                discount.Id,
                discount.Name,
                discount.Type,
                discount.PromoCode,
                discount.StartDate,
                discount.EndDate,
                discount.IsActive,
                discount.LocationId,
                PromotionDetails = discount.PromotionDetails != null ? new
                {
                    discount.PromotionDetails.Id,
                    discount.PromotionDetails.DiscountId,
                    discount.PromotionDetails.Type,
                    discount.PromotionDetails.Name,
                    discount.PromotionDetails.PromoCode,
                    discount.PromotionDetails.ValueType,
                    discount.PromotionDetails.Value,
                    discount.PromotionDetails.AppliesToAllServices,
                    ApplicableServiceIds = discount.PromotionDetails.ApplicableServiceIds,
                    discount.PromotionDetails.StartDate,
                    discount.PromotionDetails.EndDate,
                    discount.PromotionDetails.LocationId
                } : null,
                Value = discount.PromotionDetails != null ? discount.PromotionDetails.Value : (decimal?)null,
                ValueType = discount.PromotionDetails != null ? discount.PromotionDetails.ValueType : (DiscountValueType?)null
            };
        }
        public async Task<Discount> CreateDiscountAsync(DiscountCreateUpdateModel model, Guid locationId)
        {
            ValidateDiscountModel(model);
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var discount = new Discount
                {
                    Name = model.Name ?? GetDefaultNameForType(model.Type),
                    Type = model.Type,
                    PromoCode = model.PromoCode,
                    StartDate = model.StartDate,
                    EndDate = model.EndDate,
                    IsActive = model.IsActive ?? true,
                    LocationId = locationId
                };
                _context.Discounts.Add(discount);
                await _context.SaveChangesAsync();

                // For both GeneralDiscount and PromoCode
                if (!model.ValueType.HasValue || !model.Value.HasValue)
                    throw new ArgumentException("Value type and discount value are required");
                if (model.Value.Value <= 0)
                    throw new ArgumentException("Discount value must be greater than 0");

                var promotionDetails = new PromotionDetails
                {
                    DiscountId = discount.Id,
                    Type = model.Type,
                    Name = model.Name ?? discount.Name,
                    PromoCode = model.PromoCode,
                    ValueType = model.ValueType.Value,
                    Value = model.Value.Value,
                    AppliesToAllServices = model.AppliesToAllServices ?? true,
                    ApplicableServiceIds = model.ApplicableServiceIds ?? new List<int>(),
                    StartDate = model.StartDate,
                    EndDate = model.EndDate,
                    LocationId = locationId
                };
                _context.PromotionDetails.Add(promotionDetails);
                discount.PromotionDetails = promotionDetails;

                if (model.ApplicableServiceIds != null && model.ApplicableServiceIds.Any())
                {
                    foreach (var serviceId in model.ApplicableServiceIds)
                    {
                        var serviceExists = await _context.Services
                            .AnyAsync(s => s.Id == serviceId && s.LocationId == locationId);

                        if (serviceExists)
                        {
                            var serviceDiscount = new ServiceDiscount
                            {
                                ServiceId = serviceId,
                                DiscountId = discount.Id
                            };
                            _context.ServiceDiscounts.Add(serviceDiscount);
                        }
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return discount;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }
        public async Task<Discount> UpdateDiscountAsync(int id, DiscountCreateUpdateModel model, Guid locationId)
        {
            ValidateDiscountModel(model);
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var discount = await _context.Discounts
                    .Include(d => d.PromotionDetails)
                    .FirstOrDefaultAsync(d => d.Id == id && d.LocationId == locationId);
                if (discount == null)
                    return null;

                if (discount.Type != model.Type)
                    throw new ArgumentException("Cannot change the discount type");

                discount.Name = model.Name ?? discount.Name;
                discount.PromoCode = model.PromoCode ?? discount.PromoCode;
                discount.StartDate = model.StartDate ?? discount.StartDate;
                discount.EndDate = model.EndDate ?? discount.EndDate;
                discount.IsActive = model.IsActive ?? discount.IsActive;

                if (discount.PromotionDetails == null)
                    throw new InvalidOperationException("Promotion details not found for this discount");

                if (!string.IsNullOrEmpty(model.Name))
                    discount.PromotionDetails.Name = model.Name;
                if (model.ValueType.HasValue)
                    discount.PromotionDetails.ValueType = model.ValueType.Value;
                if (model.Value.HasValue)
                {
                    if (model.Value.Value <= 0)
                        throw new ArgumentException("Discount value must be greater than 0");
                    discount.PromotionDetails.Value = model.Value.Value;
                }
                if (model.AppliesToAllServices.HasValue)
                    discount.PromotionDetails.AppliesToAllServices = model.AppliesToAllServices.Value;
                if (model.ApplicableServiceIds != null)
                {
                    discount.PromotionDetails.ApplicableServiceIds = model.ApplicableServiceIds;
                    var existingLinks = await _context.ServiceDiscounts
                        .Where(sd => sd.DiscountId == discount.Id)
                        .ToListAsync();

                    _context.ServiceDiscounts.RemoveRange(existingLinks);

                    if (model.ApplicableServiceIds.Any())
                    {
                        foreach (var serviceId in model.ApplicableServiceIds)
                        {
                            var serviceExists = await _context.Services
                                .AnyAsync(s => s.Id == serviceId && s.LocationId == locationId);

                            if (serviceExists)
                            {
                                var serviceDiscount = new ServiceDiscount
                                {
                                    ServiceId = serviceId,
                                    DiscountId = discount.Id
                                };
                                _context.ServiceDiscounts.Add(serviceDiscount);
                            }
                        }
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return discount;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }
        public async Task<bool> DeleteDiscountAsync(int id, Guid locationId)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var discount = await _context.Discounts
                    .Include(d => d.PromotionDetails)
                    .FirstOrDefaultAsync(d => d.Id == id && d.LocationId == locationId);
                if (discount == null)
                    return false;

                if (discount.PromotionDetails != null)
                    _context.PromotionDetails.Remove(discount.PromotionDetails);

                _context.Discounts.Remove(discount);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return true;
            }
            catch
            {
                await transaction.RollbackAsync();
                return false;
            }
        }
        public async Task<List<ApplicableDiscount>> GetBestApplicableDiscountsAsync(
            int clientId,
            List<int> serviceIds,
            Guid locationId,
            string? promoCode = null)
        {
            try
            {
                var now = DateTime.UtcNow;
                var result = new List<ApplicableDiscount>();

                var allDiscounts = await _context.Discounts
                    .Include(d => d.PromotionDetails)
                    .Where(d => d.LocationId == locationId &&
                               d.IsActive &&
                               (!d.StartDate.HasValue || d.StartDate <= now) &&
                               (!d.EndDate.HasValue || d.EndDate >= now))
                    .ToListAsync();

                foreach (var serviceId in serviceIds)
                {
                    var bestDiscountForService = await GetBestDiscountForService(
                        allDiscounts,
                        serviceId,
                        promoCode);
                    if (bestDiscountForService != null)
                    {
                        result.Add(bestDiscountForService);
                    }
                }

                var finalResult = result
                    .GroupBy(r => new { r.DiscountId, r.ServiceId })
                    .Select(g => g.OrderByDescending(r => CalculateDiscountValue(r.Value, r.ValueType)).First())
                    .OrderByDescending(r => CalculateDiscountValue(r.Value, r.ValueType))
                    .ToList();

                return finalResult;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting best applicable discounts");
                return new List<ApplicableDiscount>();
            }
        }
        private async Task<ApplicableDiscount?> GetBestDiscountForService(
            List<Discount> discounts,
            int serviceId,
            string? promoCode)
        {
            var applicableDiscounts = new List<ApplicableDiscount>();

            foreach (var discount in discounts)
            {
                bool appliesToService = true;

                if (discount.PromotionDetails != null && !discount.PromotionDetails.AppliesToAllServices)
                {
                    appliesToService = discount.PromotionDetails.ApplicableServiceIds.Contains(serviceId);
                }

                if (discount.Type == DiscountType.PromoCode)
                {
                    var normalizedPromoCode = string.IsNullOrWhiteSpace(promoCode)
                        ? null
                        : new string(promoCode.Where(c => !char.IsWhiteSpace(c)).ToArray())
                            .ToUpperInvariant();
                    var storedPromoCode = string.IsNullOrWhiteSpace(discount.PromoCode)
                        ? null
                        : new string(discount.PromoCode.Where(c => !char.IsWhiteSpace(c)).ToArray())
                            .ToUpperInvariant();
                    if (normalizedPromoCode == null ||
                        storedPromoCode == null ||
                        !string.Equals(storedPromoCode, normalizedPromoCode, StringComparison.Ordinal))
                    {
                        appliesToService = false;
                    }
                }

                if (!appliesToService)
                    continue;

                var service = await _context.Services.FindAsync(serviceId);
                if (service == null)
                    continue;

                decimal discountValue = discount.PromotionDetails?.Value ?? 0;
                DiscountValueType valueType = discount.PromotionDetails?.ValueType ?? DiscountValueType.Percentage;
                decimal discountAmount = CalculateDiscountAmount(service.Price, discountValue, valueType);

                applicableDiscounts.Add(new ApplicableDiscount
                {
                    DiscountId = discount.Id,
                    Name = discount.Name,
                    Type = discount.Type,
                    PromoCode = discount.PromoCode,
                    Value = discountValue,
                    ValueType = valueType,
                    DiscountAmount = discountAmount,
                    FinalPrice = service.Price - discountAmount,
                    ServiceId = serviceId
                });
            }

            return applicableDiscounts
                .OrderByDescending(d => d.DiscountAmount)
                .FirstOrDefault();
        }
        private decimal CalculateDiscountAmount(decimal price, decimal discountValue, DiscountValueType valueType)
        {
            if (valueType == DiscountValueType.Percentage)
            {
                return price * (discountValue / 100m);
            }
            return discountValue;
        }
        private decimal CalculateDiscountValue(decimal value, DiscountValueType valueType)
        {
            return valueType == DiscountValueType.Percentage ? value : value * 100;
        }
        private void ValidateDiscountModel(DiscountCreateUpdateModel model)
        {
            if (model.Type == DiscountType.PromoCode)
            {
                if (string.IsNullOrWhiteSpace(model.PromoCode))
                    throw new ArgumentException("Promo code is required for promo code discounts");

                model.PromoCode = NormalizePromoCodeForStorage(model.PromoCode);
            }

            if (!model.ValueType.HasValue || !model.Value.HasValue)
                throw new ArgumentException("Value type and discount value are required");

            if (model.Value.Value <= 0)
                throw new ArgumentException("Discount value must be greater than 0");

            if (model.StartDate.HasValue && model.EndDate.HasValue && model.StartDate > model.EndDate)
            {
                throw new ArgumentException("Start date cannot be later than end date");
            }
        }
        private static string NormalizePromoCodeForStorage(string promoCode)
        {
            if (promoCode.Any(char.IsWhiteSpace))
                throw new ArgumentException("Promo code cannot contain spaces");

            return promoCode.Trim().ToUpperInvariant();
        }

        private string GetDefaultNameForType(DiscountType type)
        {
            return type switch
            {
                DiscountType.GeneralDiscount => "General discount",
                DiscountType.PromoCode => "Promo code",
                _ => "Discount"
            };
        }
    }
}