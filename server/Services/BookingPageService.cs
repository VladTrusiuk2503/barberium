using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Extensions;
using server.Models;
using server.Utils;

namespace server.Services
{
    public interface IBookingPageService
    {
        Task<List<Models.Service>> GetServicesAsync(Guid locationId);
        Task<List<MasterWithPrices>> GetAvailableMastersWithPricesAsync(
            List<int> serviceIds,
            string promoCode = null,
            Guid locationId = default);
        Task<List<AvailableSlot>> GetAvailableSlotsAsync(
            int masterId,
            List<int> serviceIds,
            DateTime selectedDate,
            int slotIntervalMinutes = 30,
            Guid locationId = default);
        Task<decimal> CalculateTotalAsync(List<int> serviceIds, string? promoCode);
        Task<BookingPriceCalculation> CalculateTotalWithPrepaymentAsync(List<int> serviceIds, string? promoCode);
        Task<MasterWithPrices> RecalculateMasterPricesWithDateTimeAsync(MasterWithPrices master, DateTime appointmentDateTime, DateTime bookingCreatedAt);
        Task<decimal> CalculatePriceWithBestDiscountAsync(
            List<int> serviceIds,
            int? clientId,
            string? promoCode,
            Guid locationId);
    }

    public class BookingPageService : IBookingPageService
    {
        private readonly ApplicationDbContext _context;
        private readonly ILogger<BookingPageService> _logger;
        private readonly IDiscountService _discountService;
        private readonly ITimeZoneHelper _timeZoneHelper;
        private readonly IClientService _clientService;
        private readonly IMediaUrlResolver _mediaUrl;

        // ???????? ?? ?????????????, ???? ? LocationSettings ???? ??? ????
        private const int DEFAULT_MINIMUM_ADVANCE_TIME = 60;
        private const int DEFAULT_PREPARATION_TIME = 10;

        public BookingPageService(
            ApplicationDbContext context,
            ILogger<BookingPageService> logger,
            IDiscountService discountService,
            ITimeZoneHelper timeZoneHelper,
            IClientService clientService,
            IMediaUrlResolver mediaUrl)
        {
            _context = context;
            _logger = logger;
            _discountService = discountService;
            _timeZoneHelper = timeZoneHelper;
            _clientService = clientService;
            _mediaUrl = mediaUrl;
        }

        public async Task<List<Models.Service>> GetServicesAsync(Guid locationId)
        {
            try
            {
                var services = await _context.Services
                    .AsNoTracking()
                    .Where(s => s.IsActive && s.LocationId == locationId)
                    .Include(s => s.ServiceDiscounts)
                        .ThenInclude(sd => sd.Discount)
                            .ThenInclude(d => d.PromotionDetails)
                    .OrderBy(s => s.Name)
                    .ToListAsync();

                // ?????? discountDisplayLabel ??? ??????? ??????
                foreach (var service in services)
                {
                    service.DiscountDisplayLabel = await GenerateDiscountDisplayLabel(service.Id);
                }

                Console.WriteLine($"Found {services.Count} services for location {locationId}");
                return services;
            }
            catch (Exception ex)
            {
                Console.WriteLine($"ERROR: {ex.Message}");
                throw;
            }
        }

        public async Task<BookingPriceCalculation> CalculateTotalWithPrepaymentAsync(List<int> serviceIds, string? promoCode)
        {
            var calculation = new BookingPriceCalculation
            {
                HasPromoCode = !string.IsNullOrEmpty(promoCode),
                PromoCode = promoCode
            };
            try
            {
                calculation.BasePrice = await CalculateBasePriceAsync(serviceIds);
                calculation.TotalPrice = await CalculateTotalAsync(serviceIds, promoCode);
                calculation.DiscountAmount = calculation.BasePrice - calculation.TotalPrice;
                if (calculation.DiscountAmount < 0) calculation.DiscountAmount = 0;
                return calculation;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error when calculating total amount");
                throw;
            }
        }

        private async Task<decimal> CalculateBasePriceAsync(List<int> serviceIds)
        {
            var services = await _context.Services
                .Where(s => serviceIds.Contains(s.Id))
                .ToListAsync();
            return services.Sum(s => s.Price);
        }

        private async Task<string?> GenerateDiscountDisplayLabel(int serviceId)
        {
            try
            {
                var discounts = await _context.ServiceDiscounts
                    .Where(sd => sd.ServiceId == serviceId)
                    .Include(sd => sd.Discount)
                        .ThenInclude(d => d.PromotionDetails)
                    .Include(sd => sd.Discount)
                    .Where(sd => sd.Discount.IsActive)
                    .Where(sd => sd.Discount.Type == DiscountType.GeneralDiscount) // ????? GENERAL DISCOUNT
                    .Select(sd => sd.Discount)
                    .ToListAsync();

                if (!discounts.Any())
                    return null;

                // ???????? ?????? ? ????????? ????????/?????
                var bestDiscount = discounts
                    .OrderByDescending(d => d.PromotionDetails != null && d.PromotionDetails.ValueType == DiscountValueType.Percentage
                        ? d.PromotionDetails.Value
                        : (d.PromotionDetails != null ? d.PromotionDetails.Value / 100 : 0))
                    .FirstOrDefault();

                return GenerateDiscountLabel(bestDiscount);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Error when generating DiscountDisplayLabel for service {ServiceId}", serviceId);
                return null;
            }
        }

        private string GenerateDiscountLabel(Models.Discount discount)
        {
            if (discount == null) return null;

            if (discount.PromotionDetails != null)
            {
                var details = discount.PromotionDetails;
                var value = details.Value;
                var valueType = details.ValueType == DiscountValueType.Percentage ? "%" : " USD";

                // ?????? ??? ?????????: "?????: -20%" ??? "?????: -10 USD"
                return $"{discount.Name}: -{value}{valueType}";
            }

            return discount.Name;
        }

        public async Task<List<MasterWithPrices>> GetAvailableMastersWithPricesAsync(
            List<int> serviceIds,
            string promoCode = null,
            Guid locationId = default)
        {
            try
            {
                if (serviceIds == null || !serviceIds.Any())
                    return new List<MasterWithPrices>();

                // ???????? ?????? ? ?????? ????????
                var services = await _context.Services
                    .Where(s => serviceIds.Contains(s.Id) && s.LocationId == locationId)
                    .Include(s => s.ServiceDiscounts)
                        .ThenInclude(sd => sd.Discount)
                            .ThenInclude(d => d.PromotionDetails)
                    .ToDictionaryAsync(s => s.Id, s => s);

                var masters = await _context.Masters
                    .Where(m => m.IsActive && m.LocationId == locationId)
                    .Where(m => m.MasterServicePricings.Any(sp => serviceIds.Contains(sp.ServiceId)))
                    .Include(m => m.MasterServicePricings)
                    .Include(m => m.WorkSchedule)
                    .ToListAsync();

                var availableMasters = masters
                    .Where(m => serviceIds.All(serviceId =>
                        m.MasterServicePricings.Any(sp => sp.ServiceId == serviceId)))
                    .ToList();

                var promoDiscount = await FindPromoDiscountAsync(promoCode, locationId);
                var legacyPromo = promoDiscount == null
                    ? await FindLegacyPromoCodeAsync(promoCode)
                    : null;

                var result = new List<MasterWithPrices>();
                var utcNow = DateTime.UtcNow;

                foreach (var master in availableMasters)
                {
                    decimal totalPrice = 0;
                    decimal basePrice = 0;
                    decimal totalServiceDiscounts = 0;
                    var priceBreakdown = new List<ServicePriceBreakdown>();

                    foreach (var serviceId in serviceIds)
                    {
                        var servicePricing = master.MasterServicePricings
                            .FirstOrDefault(sp => sp.ServiceId == serviceId);

                        if (servicePricing != null && services.TryGetValue(serviceId, out var service))
                        {
                            decimal servicePrice;
                            decimal masterCustomPrice = 0;
                            decimal serviceDiscountAmount = 0;
                            decimal serviceOriginalPrice;

                            if (servicePricing.CustomPrice.HasValue && servicePricing.CustomPrice.Value > 0)
                            {
                                serviceOriginalPrice = servicePricing.CustomPrice.Value;
                                servicePrice = servicePricing.CustomPrice.Value;
                                masterCustomPrice = servicePrice;
                                basePrice += servicePrice;
                            }
                            else
                            {
                                serviceOriginalPrice = service.Price;
                                servicePrice = service.Price;
                                basePrice += service.Price;
                            }

                            // ??????????? ?????? ?? ????? (????? GENERAL DISCOUNT)
                            var discountedPrice = await ApplyServiceDiscounts(servicePrice, service, utcNow);
                            serviceDiscountAmount = servicePrice - discountedPrice;

                            if (serviceDiscountAmount > 0)
                            {
                                totalServiceDiscounts += serviceDiscountAmount;
                                servicePrice = discountedPrice;
                            }

                            totalPrice += servicePrice;

                            priceBreakdown.Add(new ServicePriceBreakdown
                            {
                                ServiceId = service.Id,
                                ServiceName = service.Name,
                                BasePrice = serviceOriginalPrice,
                                CustomPrice = masterCustomPrice > 0 ? masterCustomPrice : (decimal?)null,
                                DiscountAmount = serviceDiscountAmount,
                                FinalPrice = servicePrice
                            });
                        }
                    }

                    decimal promoDiscountAmount = 0;
                    bool hasServiceDiscounts = priceBreakdown.Any(pb => pb.DiscountAmount > 0);

                    if (!hasServiceDiscounts)
                    {
                        if (promoDiscount?.PromotionDetails != null)
                        {
                            foreach (var breakdown in priceBreakdown)
                            {
                                if (!IsPromoApplicableToService(promoDiscount, breakdown.ServiceId))
                                    continue;

                                var discountedPrice = ApplyPromotionDiscount(
                                    breakdown.FinalPrice,
                                    promoDiscount.PromotionDetails);
                                var servicePromoDiscount = breakdown.FinalPrice - discountedPrice;
                                if (servicePromoDiscount <= 0)
                                    continue;

                                breakdown.PromoCodeDiscount = servicePromoDiscount;
                                breakdown.FinalPrice = discountedPrice;
                                promoDiscountAmount += servicePromoDiscount;
                            }
                        }
                        else if (legacyPromo != null)
                        {
                            if (legacyPromo.DiscountType == PromoCode.DiscountTypeEnum.Percentage)
                            {
                                promoDiscountAmount = totalPrice * (legacyPromo.DiscountValue / 100);
                            }
                            else
                            {
                                promoDiscountAmount = legacyPromo.DiscountValue;
                                if (promoDiscountAmount > totalPrice)
                                {
                                    promoDiscountAmount = totalPrice;
                                }
                            }

                            if (promoDiscountAmount > 0 && totalPrice > 0)
                            {
                                foreach (var breakdown in priceBreakdown)
                                {
                                    var proportion = breakdown.FinalPrice / totalPrice;
                                    var servicePromoDiscount = promoDiscountAmount * proportion;
                                    breakdown.PromoCodeDiscount = servicePromoDiscount;
                                    breakdown.FinalPrice -= servicePromoDiscount;
                                }
                            }
                        }
                    }

                    decimal finalTotalPrice = totalPrice - promoDiscountAmount;
                    if (finalTotalPrice < 0) finalTotalPrice = 0;

                    decimal totalDiscountAmount = totalServiceDiscounts + promoDiscountAmount;
                    bool hasPromoCodeApplied = promoDiscountAmount > 0;

                    var masterWithPrices = new MasterWithPrices
                    {
                        Id = master.Id,
                        Name = master.Name,
                        AvatarUrl = _mediaUrl.ResolvePublicUrl(master.AvatarUrl) ?? string.Empty,
                        IsActive = master.IsActive,
                        WorkSchedule = master.WorkSchedule,
                        MasterServicePricings = master.MasterServicePricings,
                        ServiceMasters = master.ServiceMasters,
                        TotalPrice = Math.Round(finalTotalPrice, 2),
                        BasePrice = Math.Round(basePrice, 2),
                        DiscountAmount = Math.Round(totalDiscountAmount, 2),
                        HasPromoCode = hasPromoCodeApplied,
                        PromoCode = hasPromoCodeApplied ? NormalizePromoCode(promoCode) : null,
                        PriceBreakdown = priceBreakdown,
                        ServiceIds = serviceIds
                    };

                    result.Add(masterWithPrices);
                }

                return result;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error when getting available masters with prices");
                throw;
            }
        }

        private async Task<decimal> ApplyServiceDiscounts(decimal price, Models.Service service, DateTime utcNow)
        {
            if (service == null || !service.ServiceDiscounts.Any())
                return price;

            // ???????? ?? ??????? GENERAL DISCOUNT ??? ????? ??????
            var activeDiscounts = service.ServiceDiscounts
                .Where(sd => sd.Discount != null && sd.Discount.IsActive)
                .Select(sd => sd.Discount)
                .Where(d => d.Type == DiscountType.GeneralDiscount) // ????? GENERAL DISCOUNT
                .Where(d => d.StartDate == null || d.StartDate <= utcNow)
                .Where(d => d.EndDate == null || d.EndDate >= utcNow)
                .ToList();

            if (!activeDiscounts.Any())
                return price;

            // ??????????? ???? ??? ????? ?????? ? ???????? ???????? (???????? ??????)
            decimal bestPrice = price;
            decimal bestDiscountAmount = 0;
            Models.Discount bestDiscount = null;

            foreach (var discount in activeDiscounts)
            {
                // ?????????? ?? ?????????? ?????? ?? ????? ??????
                bool isApplicable = true;
                if (discount.PromotionDetails != null && !discount.PromotionDetails.AppliesToAllServices)
                {
                    var applicableServices = discount.PromotionDetails.ApplicableServiceIds;
                    isApplicable = applicableServices.Contains(service.Id);
                }

                if (!isApplicable) continue;

                decimal discountedPrice = price;

                if (discount.PromotionDetails != null)
                {
                    if (discount.PromotionDetails.ValueType == DiscountValueType.Percentage)
                    {
                        discountedPrice = price - (price * discount.PromotionDetails.Value / 100m);
                    }
                    else
                    {
                        discountedPrice = price - discount.PromotionDetails.Value;
                        if (discountedPrice < 0) discountedPrice = 0;
                    }
                }

                decimal discountAmount = price - discountedPrice;

                // ???????? ???????? ?????? (???????? ????)
                if (discountedPrice < bestPrice)
                {
                    bestPrice = discountedPrice;
                    bestDiscountAmount = discountAmount;
                    bestDiscount = discount;
                }
            }

            // ?????? ??? ?????? ???? ???????????
            if (bestDiscount != null && bestDiscountAmount > 0)
            {
                _logger.LogInformation(
                    "Applied best GENERAL discount '{DiscountName}' to service '{ServiceName}': " +
                    "original price {OriginalPrice} -> {DiscountedPrice}, saved {DiscountAmount} USD",
                    bestDiscount.Name,
                    service.Name,
                    price,
                    bestPrice,
                    bestDiscountAmount);
            }

            return bestPrice;
        }

        private decimal ApplyDiscountToService(decimal price, Models.Discount discount, int serviceId)
        {
            if (discount == null) return price;

            bool isApplicable = true;
            if (discount.PromotionDetails != null && !discount.PromotionDetails.AppliesToAllServices)
            {
                var applicableServices = discount.PromotionDetails.ApplicableServiceIds;
                isApplicable = applicableServices.Contains(serviceId);
            }

            if (!isApplicable) return price;

            decimal discountedPrice = price;

            if (discount.PromotionDetails != null)
            {
                discountedPrice = ApplyPromotionDiscount(price, discount.PromotionDetails);
            }

            return discountedPrice;
        }

        private decimal ApplyPromotionDiscount(decimal price, PromotionDetails promotion)
        {
            if (promotion.ValueType == DiscountValueType.Percentage)
            {
                return price - (price * promotion.Value / 100m);
            }
            else
            {
                var discounted = price - promotion.Value;
                return discounted < 0 ? 0 : discounted;
            }
        }

        private decimal ApplyPromoCodeToService(decimal price, PromoCode promo)
        {
            if (promo.DiscountType == PromoCode.DiscountTypeEnum.Percentage)
            {
                return price - (price * (promo.DiscountValue / 100m));
            }
            else
            {
                var discounted = price - promo.DiscountValue;
                return discounted < 0 ? 0 : discounted;
            }
        }

        private static string? NormalizePromoCode(string? promoCode)
        {
            if (string.IsNullOrWhiteSpace(promoCode))
                return null;

            return new string(promoCode.Where(c => !char.IsWhiteSpace(c)).ToArray())
                .ToUpperInvariant();
        }

        private async Task<Discount?> FindPromoDiscountAsync(string? promoCode, Guid locationId)
        {
            var normalized = NormalizePromoCode(promoCode);
            if (normalized == null || locationId == Guid.Empty)
                return null;

            var now = DateTime.UtcNow;
            var discounts = await _context.Discounts
                .Include(d => d.PromotionDetails)
                .Where(d => d.LocationId == locationId &&
                            d.Type == DiscountType.PromoCode &&
                            d.IsActive &&
                            (!d.StartDate.HasValue || d.StartDate <= now) &&
                            (!d.EndDate.HasValue || d.EndDate >= now))
                .ToListAsync();

            return discounts.FirstOrDefault(d =>
                !string.IsNullOrEmpty(d.PromoCode) &&
                string.Equals(d.PromoCode, normalized, StringComparison.OrdinalIgnoreCase));
        }

        private async Task<PromoCode?> FindLegacyPromoCodeAsync(string? promoCode)
        {
            var normalized = NormalizePromoCode(promoCode);
            if (normalized == null)
                return null;

            var now = DateTime.UtcNow;
            var promos = await _context.PromoCodes
                .Where(p => p.IsActive &&
                            p.ValidFrom <= now &&
                            p.ValidUntil >= now &&
                            (p.MaxUses == null || p.UsedCount < p.MaxUses))
                .ToListAsync();

            return promos.FirstOrDefault(p =>
                string.Equals(p.Code, normalized, StringComparison.OrdinalIgnoreCase));
        }

        private static bool IsPromoApplicableToService(Discount discount, int serviceId)
        {
            if (discount.PromotionDetails == null)
                return true;

            if (discount.PromotionDetails.AppliesToAllServices)
                return true;

            return discount.PromotionDetails.ApplicableServiceIds.Contains(serviceId);
        }

        public async Task<List<AvailableSlot>> GetAvailableSlotsAsync(
            int masterId,
            List<int> serviceIds,
            DateTime selectedDate,
            int slotIntervalMinutes = 30,
            Guid locationId = default)
        {
            try
            {
                var location = await _context.LocationSettings.FindAsync(locationId);
                if (location == null)
                {
                    _logger.LogWarning("Location with ID {LocationId} not found", locationId);
                    return new List<AvailableSlot>();
                }

                var master = await _context.Masters
                    .Include(m => m.WorkSchedule)
                    .FirstOrDefaultAsync(m => m.Id == masterId && m.LocationId == locationId);

                if (master == null)
                {
                    _logger.LogWarning("Master with ID {MasterId} not found for location {LocationId}", masterId, locationId);
                    return new List<AvailableSlot>();
                }

                // ?????????? selectedDate ? ????????? ??? ???????
                var selectedDateInLocation = selectedDate.Kind == DateTimeKind.Utc
                    ? _timeZoneHelper.ConvertToLocationTime(selectedDate, location.TimeZone)
                    : selectedDate;

                _logger.LogInformation("Selected date UTC: {UtcDate}, Location time: {LocationDate}, TimeZone: {TimeZone}",
                    selectedDate, selectedDateInLocation, location.TimeZone);

                // ???????? ?? holiday ??? ???????
                var holidayCheck = await CheckIfHolidayForMaster(masterId, selectedDateInLocation, locationId);
                if (holidayCheck)
                {
                    _logger.LogInformation("Master {MasterId} has holiday on {SelectedDate}", masterId, selectedDateInLocation);
                    return new List<AvailableSlot>();
                }

                var startOfDayLocation = selectedDateInLocation.Date;
                var endOfDayLocation = startOfDayLocation.AddDays(1).AddTicks(-1);

                var startOfDayUtc = _timeZoneHelper.ConvertToUtc(startOfDayLocation, location.TimeZone);
                var endOfDayUtc = _timeZoneHelper.ConvertToUtc(endOfDayLocation, location.TimeZone);

                var currentTimeUtc = DateTime.UtcNow;
                var currentTimeLocation = _timeZoneHelper.ConvertToLocationTime(currentTimeUtc, location.TimeZone);

                var isToday = startOfDayLocation.Date == currentTimeLocation.Date;

                var services = await _context.Services
                    .Where(s => serviceIds.Contains(s.Id))
                    .ToListAsync();

                if (!services.Any())
                {
                    _logger.LogWarning("No services found for IDs: {ServiceIds}", string.Join(", ", serviceIds));
                    return new List<AvailableSlot>();
                }

                int totalDuration = services.Sum(s => s.DurationMinutes);
                int bufferTime = location.BufferTime;
                int minimumAdvanceTime = DEFAULT_MINIMUM_ADVANCE_TIME;
                int preparationTime = DEFAULT_PREPARATION_TIME;

                int fullDuration = totalDuration + preparationTime;

                // ?????????? ???? ????? ? ?????????? ???
                int dayOfWeek;
                switch (selectedDateInLocation.DayOfWeek)
                {
                    case DayOfWeek.Monday: dayOfWeek = 1; break;
                    case DayOfWeek.Tuesday: dayOfWeek = 2; break;
                    case DayOfWeek.Wednesday: dayOfWeek = 3; break;
                    case DayOfWeek.Thursday: dayOfWeek = 4; break;
                    case DayOfWeek.Friday: dayOfWeek = 5; break;
                    case DayOfWeek.Saturday: dayOfWeek = 6; break;
                    case DayOfWeek.Sunday: dayOfWeek = 7; break;
                    default: dayOfWeek = 0; break;
                }

                var workDay = master.WorkSchedule?.FirstOrDefault(w => w.Day == dayOfWeek);

                if (workDay == null || !workDay.IsWorking || workDay.Slots == null || !workDay.Slots.Any())
                {
                    _logger.LogInformation("Master does not work or has no slots on day {SelectedDate} (DayOfWeek: {DayOfWeek})",
                        selectedDateInLocation, dayOfWeek);
                    return new List<AvailableSlot>();
                }

                // ?????????? ????? ? UTC ? ????????? ???
                var localSlots = new List<(TimeSpan start, TimeSpan end)>();
                foreach (var slot in workDay.Slots)
                {
                    if (!TimeSpan.TryParse(slot.StartTime, out var startTimeSpanUtc) ||
                        !TimeSpan.TryParse(slot.EndTime, out var endTimeSpanUtc))
                    {
                        _logger.LogWarning("Invalid time format in slot: StartTime={StartTime}, EndTime={EndTime}",
                            slot.StartTime, slot.EndTime);
                        continue;
                    }

                    var startLocal = ConvertUtcTimeToLocal(startTimeSpanUtc, location.TimeZone);
                    var endLocal = ConvertUtcTimeToLocal(endTimeSpanUtc, location.TimeZone);

                    localSlots.Add((startLocal, endLocal));
                }

                var existingBookings = await _context.Bookings
                    .Where(b => b.MasterId == masterId &&
                                b.StartTime >= startOfDayUtc &&
                                b.EndTime <= endOfDayUtc &&
                                b.Status != Booking.StatusType.Cancelled &&
                                b.Status != Booking.StatusType.NoShow)
                    .OrderBy(b => b.StartTime)
                    .ToListAsync();

                var timeBlocks = await _context.MasterTimeBlocks
                    .Where(b => b.MasterId == masterId &&
                                b.LocationId == locationId &&
                                b.StartTime < endOfDayUtc &&
                                b.EndTime > startOfDayUtc)
                    .ToListAsync();

                var availableSlots = new List<AvailableSlot>();

                foreach (var (startTimeSpan, endTimeSpan) in localSlots)
                {
                    var startTimeLocation = startOfDayLocation.Date.Add(startTimeSpan);
                    var endTimeLocation = startOfDayLocation.Date.Add(endTimeSpan);

                    var currentSlotTime = startTimeLocation;
                    while (currentSlotTime.AddMinutes(fullDuration) <= endTimeLocation)
                    {
                        var slotEndLocation = currentSlotTime.AddMinutes(fullDuration);

                        var isSlotInPast = isToday && currentSlotTime < currentTimeLocation;
                        var isTooSoon = isToday &&
                            currentSlotTime < currentTimeLocation.AddMinutes(minimumAdvanceTime);

                        var slotStartUtc = _timeZoneHelper.ConvertToUtc(currentSlotTime, location.TimeZone);
                        var slotEndUtc = _timeZoneHelper.ConvertToUtc(slotEndLocation, location.TimeZone);

                        var isOverlapping = existingBookings.Any(b =>
                            (slotStartUtc < b.EndTime.AddMinutes(bufferTime) && slotEndUtc > b.StartTime) ||
                            (slotStartUtc < b.EndTime && slotEndUtc > b.StartTime.AddMinutes(-bufferTime)) ||
                            (slotStartUtc <= b.StartTime.AddMinutes(-bufferTime) && slotEndUtc >= b.EndTime.AddMinutes(bufferTime))
                        );

                        var isBlocked = timeBlocks.Any(b =>
                            slotStartUtc < b.EndTime && slotEndUtc > b.StartTime);

                        if (!isSlotInPast && !isTooSoon && !isOverlapping && !isBlocked)
                        {
                            availableSlots.Add(new AvailableSlot
                            {
                                StartTime = slotStartUtc,
                                EndTime = slotEndUtc,
                                DurationMinutes = fullDuration,
                                MasterId = masterId
                            });
                        }

                        currentSlotTime = currentSlotTime.AddMinutes(slotIntervalMinutes);
                    }
                }

                availableSlots = availableSlots.OrderBy(s => s.StartTime).ToList();

                _logger.LogInformation("Found {Count} available slots for master {MasterId} on {SelectedDate}",
                    availableSlots.Count, masterId, selectedDateInLocation);

                return availableSlots;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error when getting available slots for master {MasterId}", masterId);
                throw;
            }
        }

        private TimeSpan ConvertUtcTimeToLocal(TimeSpan utcTime, string timeZoneId)
        {
            try
            {
                var timeZone = TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
                var today = DateTime.UtcNow.Date;
                var utcDateTime = today.Add(utcTime);
                var localDateTime = TimeZoneInfo.ConvertTimeFromUtc(utcDateTime, timeZone);
                return localDateTime.TimeOfDay;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error converting UTC time {UtcTime} to local for timezone {TimeZone}", utcTime, timeZoneId);
                return utcTime;
            }
        }

        private async Task<bool> CheckIfHolidayForMaster(int masterId, DateTime date, Guid locationId)
        {
            var dateOnly = date.Date;

            var holiday = await _context.Holidays
                .FirstOrDefaultAsync(h => h.Date.Date == dateOnly &&
                                          (h.MasterId == null || h.MasterId == masterId) &&
                                          h.LocationId == locationId);

            return holiday != null;
        }

        public async Task<decimal> CalculateTotalAsync(List<int> serviceIds, string? promoCode)
        {
            try
            {
                var services = await _context.Services
                    .Where(s => serviceIds.Contains(s.Id))
                    .Include(s => s.ServiceDiscounts)
                        .ThenInclude(sd => sd.Discount)
                            .ThenInclude(d => d.PromotionDetails)
                    .Include(s => s.ServiceDiscounts)
                        .ThenInclude(sd => sd.Discount)
                    .ToListAsync();

                if (!services.Any())
                    return 0;

                decimal total = 0;
                var now = DateTime.UtcNow;

                foreach (var service in services)
                {
                    var servicePrice = service.Price;
                    var discountApplied = false;

                    var applicableDiscounts = service.ServiceDiscounts
                        .Where(sd => sd.Discount != null && sd.Discount.IsActive)
                        .Select(sd => sd.Discount)
                        .Where(d => d.Type == DiscountType.GeneralDiscount) // ????? GENERAL DISCOUNT
                        .Where(d => d.StartDate == null || d.StartDate <= now)
                        .Where(d => d.EndDate == null || d.EndDate >= now)
                        .ToList();

                    foreach (var discount in applicableDiscounts)
                    {
                        servicePrice = ApplyDiscountToService(servicePrice, discount, service.Id);
                        discountApplied = true;
                    }

                    if (!string.IsNullOrWhiteSpace(promoCode) && !discountApplied)
                    {
                        var locationId = service.LocationId;
                        var promoDiscount = await FindPromoDiscountAsync(promoCode, locationId);
                        if (promoDiscount?.PromotionDetails != null &&
                            IsPromoApplicableToService(promoDiscount, service.Id))
                        {
                            servicePrice = ApplyPromotionDiscount(
                                servicePrice,
                                promoDiscount.PromotionDetails);
                        }
                        else
                        {
                            var legacyPromo = await FindLegacyPromoCodeAsync(promoCode);
                            if (legacyPromo != null)
                            {
                                servicePrice = ApplyPromoCodeToService(servicePrice, legacyPromo);
                            }
                        }
                    }

                    total += servicePrice;
                }

                if (total < 0) total = 0;
                return total;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error when calculating total");
                throw;
            }
        }

        private async Task<int?> GetOrCreateClientIdAsync(
            int? existingClientId,
            string? customerName,
            string customerPhone,
            Guid locationId)
        {
            try
            {
                if (existingClientId.HasValue)
                {
                    var existingClient = await _context.Clients.FindAsync(existingClientId.Value);
                    if (existingClient != null)
                    {
                        return existingClientId;
                    }
                }

                if (!string.IsNullOrEmpty(customerName) && !string.IsNullOrEmpty(customerPhone))
                {
                    var normalizedPhone = PhoneNumberHelper.NormalizeForStorage(customerPhone);
                    var existingByPhone = await _context.Clients.FindByPhoneAsync(normalizedPhone, locationId)
                        ?? await _context.Clients.FindByPhoneAsync(normalizedPhone);

                    if (existingByPhone != null)
                    {
                        existingByPhone.FullName = customerName;
                        if (!PhoneNumberHelper.AreEquivalent(existingByPhone.PhoneNumber, normalizedPhone))
                        {
                            existingByPhone.PhoneNumber = normalizedPhone;
                        }
                        _context.Clients.Update(existingByPhone);
                        await _context.SaveChangesAsync();

                        await _clientService.UpdateClientStatistics(existingByPhone.Id);

                        return existingByPhone.Id;
                    }
                    else
                    {
                        var locationExists = await _context.LocationSettings.AnyAsync(l => l.Id == locationId);
                        if (!locationExists)
                        {
                            throw new ArgumentException($"Location with ID {locationId} not found");
                        }

                        var newClient = new Client
                        {
                            FullName = customerName,
                            PhoneNumber = normalizedPhone,
                            LocationId = locationId,
                        };

                        _context.Clients.Add(newClient);
                        await _context.SaveChangesAsync();

                        await _clientService.UpdateClientStatistics(newClient.Id);

                        return newClient.Id;
                    }
                }
                return null;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error in GetOrCreateClientIdAsync");
                throw;
            }
        }

        public async Task<MasterWithPrices> RecalculateMasterPricesWithDateTimeAsync(
            MasterWithPrices master,
            DateTime appointmentDateTime,
            DateTime bookingCreatedAt)
        {
            try
            {
                return master;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error when recalculating master prices with appointment time");
                return master;
            }
        }

        public async Task<decimal> CalculatePriceWithBestDiscountAsync(
           List<int> serviceIds,
           int? clientId,
           string? promoCode,
           Guid locationId)
        {
            try
            {
                var services = await _context.Services
                    .Where(s => serviceIds.Contains(s.Id))
                    .ToListAsync();

                decimal totalPrice = 0;

                foreach (var service in services)
                {
                    decimal servicePrice = service.Price;
                    decimal bestDiscountAmount = 0;

                    if (clientId.HasValue)
                    {
                        var applicableDiscounts = await _discountService.GetBestApplicableDiscountsAsync(
                            clientId.Value,
                            new List<int> { service.Id },
                            locationId,
                            promoCode);

                        var bestDiscount = applicableDiscounts.FirstOrDefault();
                        if (bestDiscount != null)
                        {
                            bestDiscountAmount = bestDiscount.DiscountAmount;
                            servicePrice = bestDiscount.FinalPrice;
                            _logger.LogInformation(
                                "Applied discount '{DiscountName}' ({DiscountValue}{ValueType}) to service {ServiceId}, " +
                                "saved {DiscountAmount} USD",
                                bestDiscount.Name,
                                bestDiscount.Value,
                                bestDiscount.ValueType == DiscountValueType.Percentage ? "%" : "USD",
                                bestDiscount.DiscountAmount);
                        }
                    }

                    totalPrice += servicePrice;
                }

                return totalPrice;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error calculating price with best discount");
                return await CalculateTotalAsync(serviceIds, promoCode);
            }
        }

        public async Task UpdateClientBookingCountAfterCompletedBooking(Guid bookingId)
        {
            try
            {
                var booking = await _context.Bookings
                    .Include(b => b.Client)
                    .FirstOrDefaultAsync(b => b.Id == bookingId);

                if (booking?.Client == null)
                    return;

                await _clientService.UpdateClientStatistics(booking.Client.Id);

                _logger.LogInformation("Updated client statistics for client {ClientId} - Count: {Count}, LastDate: {LastDate}",
                    booking.Client.Id, booking.Client.BookingsCount, booking.Client.LastBookingDate);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error updating client statistics for booking {BookingId}", bookingId);
            }
        }
    }
}