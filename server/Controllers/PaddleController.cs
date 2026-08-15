using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using server.Constants;
using server.Data;
using server.Helpers;
using server.Models;
using server.Services;
using System.Security.Claims;
using System.Text.Json;

namespace server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PaddleController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly IPaddleService _paddleService;
        private readonly ILogger<PaddleController> _logger;
        private readonly IConfiguration _configuration;
        private readonly PaddleSettings _paddleSettings;
        private readonly ICurrentUserContext _userContext;
        private readonly IPaymentLogService _paymentLogService;
        private readonly IPaddleLocationBillingService _locationBillingService;

        public PaddleController(
            ApplicationDbContext context,
            IPaddleService paddleService,
            ILogger<PaddleController> logger,
            IConfiguration configuration,
            IOptions<PaddleSettings> paddleSettings,
            ICurrentUserContext userContext,
            IPaymentLogService paymentLogService,
            IPaddleLocationBillingService locationBillingService)
        {
            _context = context;
            _paddleService = paddleService;
            _logger = logger;
            _configuration = configuration;
            _paddleSettings = paddleSettings.Value;
            _userContext = userContext;
            _paymentLogService = paymentLogService;
            _locationBillingService = locationBillingService;
        }

        private bool IsSuperAdminBillingBypass() =>
            User.IsInRole(UserRoles.SuperAdmin) &&
            !User.HasClaim(c => c.Type == "IsImpersonating" && c.Value == "true");

        private IActionResult? RejectSuperAdminBilling()
        {
            if (!IsSuperAdminBillingBypass())
                return null;

            return BadRequest(new { message = "Billing is not available for super admin accounts." });
        }

        [Authorize]
        [HttpGet("config")]
        public async Task<ActionResult<PaddleConfigResponse>> GetPaddleConfig()
        {
            try
            {
                var config = await _paddleService.GetConfigAsync();
                return Ok(config);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting Paddle config");
                return StatusCode(500, new { message = "Error getting payment configuration" });
            }
        }

        [Authorize]
        [HttpPost("start-trial")]
        public async Task<IActionResult> StartTrial([FromQuery] int days = 14)
        {
            try
            {
                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                if (user.SubscriptionStatus == "trial" && user.IsInTrialPeriod())
                    return BadRequest(new { message = "Trial is already active" });

                if (await HasPaymentHistory(userId))
                    return BadRequest(new { message = "Trial is only available for new users" });

                user.StartTrial(days);
                await _context.SaveChangesAsync();

                await _paymentLogService.LogPaymentEventAsync(userId, "trial.started", new
                {
                    days = days,
                    trialEndDate = user.TrialEndDate
                });

                return Ok(new
                {
                    message = $"Trial for {days} days activated",
                    trialStartDate = user.TrialStartedAt,
                    trialEndDate = user.TrialEndDate,
                    daysLeft = user.GetTrialDaysLeft()
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error starting trial");
                return StatusCode(500, new { message = "Error activating trial" });
            }
        }

        [Authorize]
        [HttpGet("subscription-status")]
        public async Task<ActionResult<SubscriptionInfoResponse>> GetSubscriptionStatus()
        {
            try
            {
                if (User.IsInRole(UserRoles.SuperAdmin) ||
                    User.HasClaim(c => c.Type == "IsImpersonating" && c.Value == "true"))
                {
                    return Ok(new SubscriptionInfoResponse
                    {
                        Status = "active",
                        DaysLeft = 365,
                        TotalLocations = 0
                    });
                }

                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var user = await _context.Users
                    .Include(u => u.UserLocations)
                    .AsNoTracking()
                    .FirstOrDefaultAsync(u => u.Id == userId);

                if (user == null) return NotFound(new { message = "User not found" });

                if (user.UpdateTrialStatus())
                {
                    var trackedUser = await _context.Users.FindAsync(userId);
                    if (trackedUser != null)
                    {
                        trackedUser.SubscriptionStatus = user.SubscriptionStatus;
                        trackedUser.UpdatedAt = DateTime.UtcNow;
                        await _context.SaveChangesAsync();
                    }
                }

                PaddleSubscription? paddleSubscription = null;

                if (!string.IsNullOrEmpty(user.PaddleCustomerId))
                {
                    try
                    {
                        var customerSubscriptions = await _paddleService.GetCustomerSubscriptionsAsync(user.PaddleCustomerId);
                        paddleSubscription = customerSubscriptions
                            .Where(s => s.Status is "active" or "trialing")
                            .OrderByDescending(s => s.UpdatedAt)
                            .FirstOrDefault()
                            ?? customerSubscriptions
                                .OrderByDescending(s => s.UpdatedAt)
                                .FirstOrDefault();
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Could not list subscriptions for Paddle customer {CustomerId}", user.PaddleCustomerId);
                    }
                }

                if (paddleSubscription == null && !string.IsNullOrEmpty(user.PaddleSubscriptionId))
                {
                    try
                    {
                        paddleSubscription = await _paddleService.GetSubscriptionAsync(user.PaddleSubscriptionId);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Could not fetch subscription from Paddle API");
                    }
                }

                if (paddleSubscription != null && !string.IsNullOrEmpty(paddleSubscription.Id))
                {
                    var trackedUser = await _context.Users.FindAsync(userId);
                    if (trackedUser != null)
                    {
                        ApplySubscriptionSync(trackedUser, paddleSubscription);
                        if (!string.IsNullOrWhiteSpace(paddleSubscription.CustomerId))
                            trackedUser.PaddleCustomerId = paddleSubscription.CustomerId;
                        trackedUser.UpdatedAt = DateTime.UtcNow;
                        await _context.SaveChangesAsync();
                    }

                    ApplySubscriptionSync(user, paddleSubscription);
                    if (!string.IsNullOrWhiteSpace(paddleSubscription.CustomerId))
                        user.PaddleCustomerId = paddleSubscription.CustomerId;
                }

                var daysLeft = CalculateDaysLeft(user);
                var response = MapToSubscriptionResponse(user, daysLeft);
                response.HasPaddleSubscription = !string.IsNullOrEmpty(user.PaddleSubscriptionId);
                response.DiscountPercent = await ResolveSubscriptionDiscountPercentAsync(user);

                return Ok(response);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting subscription status");
                return StatusCode(500, new { message = "Server error" });
            }
        }

        [Authorize]
        [HttpPost("sync-location-slots")]
        public async Task<IActionResult> SyncLocationSlotsFromPaddle()
        {
            try
            {
                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                if (string.IsNullOrEmpty(user.PaddleCustomerId))
                {
                    return Ok(new
                    {
                        message = "No Paddle customer yet — sync skipped until first checkout",
                        purchasedLocationSlots = user.PurchasedLocationSlots,
                        synced = false
                    });
                }

                var config = await _paddleService.GetConfigAsync();
                var addonPriceIds = PaddleLocationAddonHelper.ResolveAddonPriceIds(_paddleSettings, config);
                var transactions = await _paddleService.GetTransactionsAsync(user.PaddleCustomerId);
                var purchasedFromPaddle = 0;
                foreach (var tx in transactions.Where(t => PaddleLocationAddonHelper.IsCompletedTransactionStatus(t.Status)))
                {
                    if (!PaddleLocationAddonHelper.IsLocationAddonTransaction(tx.CustomData, tx.Items, addonPriceIds))
                        continue;

                    purchasedFromPaddle += PaddleLocationAddonHelper.GetLocationAddonQuantity(
                        tx.CustomData, tx.Items, addonPriceIds);
                }

                var previous = user.PurchasedLocationSlots;
                if (purchasedFromPaddle > user.PurchasedLocationSlots)
                {
                    user.PurchasedLocationSlots = purchasedFromPaddle;
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    await _paymentLogService.LogPaymentEventAsync(userId, "location_slots.synced", new
                    {
                        previous,
                        purchasedLocationSlots = user.PurchasedLocationSlots,
                        paddleCustomerId = user.PaddleCustomerId
                    });
                }

                return Ok(new
                {
                    message = purchasedFromPaddle > previous
                        ? $"Synced {purchasedFromPaddle - previous} location slot(s) from Paddle"
                        : "Location slots are already up to date",
                    purchasedLocationSlots = user.PurchasedLocationSlots,
                    paddleTotal = purchasedFromPaddle,
                    synced = true
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error syncing location slots from Paddle");
                return StatusCode(500, new { message = "Error syncing location slots" });
            }
        }

        [Authorize]
        [HttpPost("prepare-subscription-checkout")]
        public async Task<IActionResult> PrepareSubscriptionCheckout()
        {
            try
            {
                var superAdminRejected = RejectSuperAdminBilling();
                if (superAdminRejected != null)
                    return superAdminRejected;

                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                var customerId = await _paddleService.EnsureCustomerIdAsync(
                    user.Email,
                    userId,
                    user.PaddleCustomerId);

                if (user.PaddleCustomerId != customerId)
                {
                    user.PaddleCustomerId = customerId;
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();
                }

                var discountPercent = await ResolveSubscriptionDiscountPercentAsync(user);
                string? discountId = null;
                if (discountPercent > 0 && !string.IsNullOrWhiteSpace(_paddleSettings.ClaimDiscountId))
                    discountId = _paddleSettings.ClaimDiscountId.Trim();

                return Ok(new
                {
                    paddleCustomerId = customerId,
                    email = user.Email,
                    discountPercent,
                    discountId,
                    message = "Checkout customer prepared"
                });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error preparing subscription checkout");
                return StatusCode(500, new { message = "Error preparing subscription checkout" });
            }
        }

        [Authorize]
        [HttpPost("prepare-location-checkout")]
        public async Task<IActionResult> PrepareLocationCheckout([FromBody] PurchaseLocationSlotsRequest request)
        {
            try
            {
                var superAdminRejected = RejectSuperAdminBilling();
                if (superAdminRejected != null)
                    return superAdminRejected;

                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                if (request.Quantity < 1)
                    return BadRequest(new { message = "Quantity must be at least 1" });

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                if (!user.HasActiveSubscription())
                    return BadRequest(new { message = "An active subscription or trial is required to purchase additional locations" });

                if (_paddleSettings.EnableTestLocationPurchase)
                    return BadRequest(new { message = "Test location purchase mode is enabled; use purchase-location-slots instead" });

                var config = await _paddleService.GetConfigAsync();
                var addonPriceId = PaddleLocationAddonHelper.ResolveCheckoutAddonPriceId(_paddleSettings, config);
                if (string.IsNullOrEmpty(addonPriceId))
                    return BadRequest(new { message = "Additional location pricing is not configured" });

                if (string.IsNullOrEmpty(user.PaddleCustomerId))
                {
                    user.PaddleCustomerId = await _paddleService.EnsureCustomerIdAsync(
                        user.Email, userId);
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();
                }

                var transaction = await _paddleService.CreateLocationAddonTransactionAsync(
                    userId,
                    user.Email,
                    user.PaddleCustomerId,
                    addonPriceId,
                    request.Quantity);

                if (!string.IsNullOrEmpty(transaction.CustomerId) &&
                    user.PaddleCustomerId != transaction.CustomerId)
                {
                    user.PaddleCustomerId = transaction.CustomerId;
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();
                }

                return Ok(new
                {
                    transactionId = transaction.Id,
                    paddleCustomerId = user.PaddleCustomerId,
                    email = user.Email,
                    message = "Checkout transaction prepared"
                });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error preparing location checkout");
                return StatusCode(500, new { message = "Error preparing location checkout" });
            }
        }

        [Authorize]
        [HttpPost("purchase-location-slots")]
        public async Task<IActionResult> PurchaseLocationSlots([FromBody] PurchaseLocationSlotsRequest request)
        {
            try
            {
                var superAdminRejected = RejectSuperAdminBilling();
                if (superAdminRejected != null)
                    return superAdminRejected;

                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                if (request.Quantity < 1)
                    return BadRequest(new { message = "Quantity must be at least 1" });

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                if (!user.HasActiveSubscription())
                    return BadRequest(new { message = "An active subscription or trial is required to purchase additional locations" });

                if (_paddleSettings.EnableTestLocationPurchase)
                {
                    user.TestLocationSlots += request.Quantity;
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    await _paymentLogService.LogPaymentEventAsync(userId, "location_slots.test_purchased", new
                    {
                        quantity = request.Quantity,
                        testLocationSlots = user.TestLocationSlots,
                        environment = _paddleSettings.Environment
                    });

                    return Ok(new
                    {
                        message = $"Added {request.Quantity} test location slot(s)",
                        testLocationSlots = user.TestLocationSlots
                    });
                }

                if (string.IsNullOrEmpty(user.PaddleSubscriptionId))
                {
                    if (user.SubscriptionStatus == "trial")
                    {
                        return BadRequest(new
                        {
                            message = "Complete Paddle checkout for the location add-on",
                            requiresCheckout = true
                        });
                    }

                    return BadRequest(new { message = "An active paid Paddle subscription is required to purchase additional locations" });
                }

                var config = await _paddleService.GetConfigAsync();

                var subscription = await _paddleService.GetSubscriptionAsync(user.PaddleSubscriptionId);

                if (PaddleLocationAddonHelper.IsTrialingSubscription(subscription))
                {
                    user.PurchasedLocationSlots += request.Quantity;
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    await _paymentLogService.LogPaymentEventAsync(userId, "location_slots.reserved_trial", new
                    {
                        quantity = request.Quantity,
                        purchasedLocationSlots = user.PurchasedLocationSlots,
                        subscriptionId = user.PaddleSubscriptionId
                    });

                    return Ok(new
                    {
                        message = $"Added {request.Quantity} location slot(s). " +
                                  "Additional locations will be billed together with your main subscription when billing starts.",
                        purchasedLocationSlots = user.PurchasedLocationSlots
                    });
                }

                var subscriptionBillingCycle =
                    await PaddleLocationAddonHelper.GetSubscriptionBillingCycleAsync(subscription, _paddleService);
                var subscriptionAddonPriceId = PaddleLocationAddonHelper.ResolveSubscriptionAddonPriceId(
                    _paddleSettings,
                    config,
                    subscriptionBillingCycle);

                if (string.IsNullOrEmpty(subscriptionAddonPriceId))
                {
                    return BadRequest(new
                    {
                        message = "Additional location pricing is not configured for subscription billing"
                    });
                }

                var updatedSubscription = await _paddleService.AddLocationSlotsToSubscriptionAsync(
                    user.PaddleSubscriptionId,
                    subscriptionAddonPriceId,
                    request.Quantity);

                await _paymentLogService.LogPaymentEventAsync(userId, "location_slots.purchased", new
                {
                    quantity = request.Quantity,
                    subscriptionId = user.PaddleSubscriptionId,
                    addonPriceId = subscriptionAddonPriceId
                });

                return Ok(new
                {
                    message = $"Added {request.Quantity} location slot(s) to your subscription. " +
                              "You will be charged monthly together with your main subscription.",
                    subscriptionId = updatedSubscription.Id,
                    status = updatedSubscription.Status
                });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error purchasing location slots");
                return StatusCode(500, new { message = "Error purchasing additional locations" });
            }
        }

        [Authorize]
        [HttpPost("cancel-subscription")]
        public async Task<IActionResult> CancelSubscription([FromBody] CancelSubscriptionRequest request)
        {
            try
            {
                var superAdminRejected = RejectSuperAdminBilling();
                if (superAdminRejected != null)
                    return superAdminRejected;

                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                if (string.IsNullOrEmpty(user.PaddleSubscriptionId))
                    return BadRequest(new { message = "Subscription not found" });

                var effectiveFrom = request.EffectiveFrom ?? "next_billing_period";
                var success = await _paddleService.CancelSubscriptionAsync(user.PaddleSubscriptionId, effectiveFrom);

                if (!success)
                    return BadRequest(new { message = "Failed to cancel subscription with Paddle. Please try again or contact support." });

                user.SubscriptionStatus = "cancelled";
                user.SubscriptionCanceledAt = DateTime.UtcNow;
                user.UpdatedAt = DateTime.UtcNow;

                try
                {
                    var subscription = await _paddleService.GetSubscriptionAsync(user.PaddleSubscriptionId);
                    if (subscription != null)
                    {
                        user.PaddleStatus = subscription.Status;
                        var subscriptionEndsAt = ResolveSubscriptionEndsAt(subscription);
                        if (subscriptionEndsAt.HasValue)
                            user.SubscriptionEndsAt = subscriptionEndsAt;
                        user.NextBillingDate = subscription.NextBilledAt;
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Cancelled subscription but could not refresh Paddle details for user {UserId}", userId);
                }

                await _context.SaveChangesAsync();

                await _paymentLogService.LogPaymentEventAsync(userId, "subscription.cancelled", new
                {
                    subscriptionId = user.PaddleSubscriptionId,
                    effectiveFrom = effectiveFrom,
                    canceledAt = user.SubscriptionCanceledAt,
                    subscriptionEndsAt = user.SubscriptionEndsAt
                });

                return Ok(new
                {
                    message = "Subscription cancelled. You keep access until the end of your current billing period.",
                    status = user.SubscriptionStatus,
                    canceledAt = user.SubscriptionCanceledAt,
                    subscriptionEndsAt = user.SubscriptionEndsAt
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error canceling subscription");
                return StatusCode(500, new { message = "Error canceling subscription" });
            }
        }

        [Authorize]
        [HttpGet("transactions")]
        public async Task<IActionResult> GetTransactions(
    [FromQuery] int page = 1,
    [FromQuery] int pageSize = 20)
        {
            try
            {
                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var user = await _context.Users.FindAsync(userId);
                if (user == null) return NotFound(new { message = "User not found" });

                List<PaddleTransaction> paddleTransactions = new();

                if (!string.IsNullOrEmpty(user.PaddleCustomerId))
                {
                    try
                    {
                        paddleTransactions = await _paddleService.GetTransactionsAsync(user.PaddleCustomerId);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Could not fetch transactions from Paddle");
                    }
                }

                var allTransactions = paddleTransactions.Select(t => new
                {
                    id = t.Id,
                    type = "subscription",
                    status = t.Status,
                    total = t.Total,
                    currencyCode = t.CurrencyCode,
                    createdAt = t.CreatedAt,
                    description = $"Subscription - {t.InvoiceNumber}"
                })
                .OrderByDescending(t => t.createdAt)
                .ToList();

                var totalCount = allTransactions.Count;
                var pagedTransactions = allTransactions
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize)
                    .ToList();

                return Ok(new
                {
                    transactions = pagedTransactions,
                    totalCount = totalCount,
                    page = page,
                    pageSize = pageSize,
                    totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting transactions");
                return StatusCode(500, new { message = "Error getting transactions" });
            }
        }

        [Authorize]
        [HttpGet("payment-logs")]
        public async Task<IActionResult> GetPaymentLogs(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50,
            [FromQuery] string? eventType = null)
        {
            try
            {
                var userId = _userContext.UserId;
                if (userId == Guid.Empty) return Unauthorized();

                var query = _context.PaymentLogs
                    .Where(p => p.UserId == userId)
                    .AsQueryable();

                if (!string.IsNullOrEmpty(eventType))
                    query = query.Where(p => p.EventType.Contains(eventType));

                var totalCount = await query.CountAsync();

                var logs = await query
                    .OrderByDescending(p => p.CreatedAt)
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize)
                    .Select(p => new
                    {
                        p.Id,
                        p.EventType,
                        p.Amount,
                        p.Currency,
                        p.CreatedAt,
                        HasMetadata = !string.IsNullOrEmpty(p.Metadata)
                    })
                    .ToListAsync();

                return Ok(new
                {
                    logs = logs,
                    totalCount = totalCount,
                    page = page,
                    pageSize = pageSize,
                    totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
                });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payment logs");
                return StatusCode(500, new { message = "Error getting payment logs" });
            }
        }

        [DisableRateLimiting]
        [HttpPost("webhook")]
        public async Task<IActionResult> HandleWebhook()
        {
            try
            {
                using var reader = new StreamReader(Request.Body);
                var body = await reader.ReadToEndAsync();

                _logger.LogInformation("Paddle webhook received. Body length: {Length}", body.Length);

                var signature = Request.Headers["Paddle-Signature"].ToString();

                if (!await _paddleService.ValidateWebhookSignature(signature, body))
                {
                    _logger.LogWarning(
                        "Invalid Paddle webhook signature for {Environment}. Check PaddleSettings:WebhookSecret in production.",
                        _paddleSettings.Environment);
                    return Unauthorized();
                }

                var webhookEvent = JsonSerializer.Deserialize<WebhookEvent>(body, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true,
                    PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower
                });

                if (webhookEvent == null)
                {
                    _logger.LogWarning("Invalid webhook payload");
                    return BadRequest();
                }

                _logger.LogInformation("Processing Paddle webhook: {EventType} {EventId}",
                    webhookEvent.EventType, webhookEvent.EventId);

                await ProcessWebhookEvent(webhookEvent);

                return Ok();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error processing webhook");
                return StatusCode(500);
            }
        }

        private async Task ProcessWebhookEvent(WebhookEvent webhookEvent)
        {
            _logger.LogInformation("Processing webhook event: {EventType}", webhookEvent.EventType);

            switch (webhookEvent.EventType)
            {
                case "subscription.created":
                    await HandleSubscriptionCreated(webhookEvent.Data);
                    break;
                case "subscription.updated":
                    await HandleSubscriptionUpdated(webhookEvent.Data);
                    break;
                case "subscription.canceled":
                    await HandleSubscriptionCancelled(webhookEvent.Data);
                    break;
                case "subscription.paused":
                    await HandleSubscriptionPaused(webhookEvent.Data);
                    break;
                case "subscription.resumed":
                    await HandleSubscriptionResumed(webhookEvent.Data);
                    break;
                case "transaction.completed":
                    await HandleTransactionCompleted(webhookEvent.Data);
                    break;
                case "transaction.paid":
                    await HandleTransactionPaid(webhookEvent.Data);
                    break;
                case "transaction.payment_failed":
                    await HandlePaymentFailed(webhookEvent.Data);
                    break;
                case "transaction.payment_refunded":
                    await HandlePaymentRefunded(webhookEvent.Data);
                    break;
                case "transaction.updated":
                    await HandleTransactionUpdated(webhookEvent.Data);
                    break;
                case "customer.created":
                    await HandleCustomerCreated(webhookEvent.Data);
                    break;
                case "customer.updated":
                    await HandleCustomerUpdated(webhookEvent.Data);
                    break;
                default:
                    _logger.LogInformation("Unhandled webhook event type: {EventType}", webhookEvent.EventType);
                    await LogWebhookEvent(webhookEvent);
                    break;
            }
        }

        private async Task HandleSubscriptionCreated(JsonElement data)
        {
            try
            {
                var subscriptionId = data.GetProperty("id").GetString();
                var customerId = data.GetProperty("customer_id").GetString();
                var status = data.GetProperty("status").GetString();
                var customData = GetCustomDataFromWebhook(data);

                var userId = PaddleCustomDataHelper.GetGuid(customData, "user_id");
                if (userId == null)
                {
                    _logger.LogWarning("Could not extract user_id from subscription.created webhook");
                    return;
                }

                var user = await _context.Users.FindAsync(userId.Value);
                if (user == null)
                {
                    _logger.LogWarning("User {UserId} not found for subscription {SubscriptionId}", userId.Value, subscriptionId);
                    return;
                }

                var config = await _paddleService.GetConfigAsync();
                var addonPriceIds = PaddleLocationAddonHelper.ResolveAddonPriceIds(_paddleSettings, config);
                PaddleSubscription? paddleSubscription = null;
                try
                {
                    paddleSubscription = await _paddleService.GetSubscriptionAsync(subscriptionId!);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Could not load subscription {SubscriptionId} from Paddle", subscriptionId);
                }

                if (paddleSubscription != null &&
                    PaddleLocationAddonHelper.IsLocationAddonOnlySubscription(
                        paddleSubscription, addonPriceIds, _paddleSettings.SubscriptionPriceId))
                {
                    await _paddleService.CancelSubscriptionAsync(subscriptionId!, "immediately");
                    _logger.LogWarning(
                        "Cancelled addon-only subscription {SubscriptionId} for user {UserId}; location billing must stay on the main subscription",
                        subscriptionId, userId.Value);
                    return;
                }

                user.PaddleSubscriptionId = subscriptionId;
                user.PaddleCustomerId = customerId;
                user.PaddleStatus = status;
                user.SubscriptionCanceledAt = null;
                user.SubscriptionStatus = MapPaddleSubscriptionStatus(status, user.SubscriptionStatus);

                if (data.TryGetProperty("current_billing_period", out var billingPeriod))
                {
                    if (billingPeriod.TryGetProperty("ends_at", out var endsAt))
                        user.SubscriptionEndsAt = endsAt.GetDateTime();
                    if (billingPeriod.TryGetProperty("starts_at", out var startsAt))
                        user.SubscriptionStartedAt = startsAt.GetDateTime();
                }

                user.NextBillingDate = data.TryGetProperty("next_billed_at", out var nextBilledAt)
                    ? nextBilledAt.GetDateTime()
                    : (DateTime?)null;

                if (user.SubscriptionStatus == "trial")
                {
                    user.ActivateFromTrial();
                }

                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                await _locationBillingService.HandleMainSubscriptionBillingStateAsync(user, status);

                await _paymentLogService.LogPaymentEventAsync(userId.Value, "subscription.created", new
                {
                    subscriptionId = subscriptionId,
                    customerId = customerId,
                    status = status,
                    nextBillingDate = user.NextBillingDate
                });

                _logger.LogInformation("Subscription created for user {UserId}: {SubscriptionId} ({Status})",
                    userId.Value, subscriptionId, status);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error handling subscription.created webhook");
            }
        }

        private async Task HandleSubscriptionUpdated(JsonElement data)
        {
            try
            {
                var subscriptionId = data.GetProperty("id").GetString();
                var status = data.GetProperty("status").GetString();

                var user = await _context.Users
                    .FirstOrDefaultAsync(u => u.PaddleSubscriptionId == subscriptionId);

                if (user == null)
                {
                    _logger.LogWarning("User not found for subscription {SubscriptionId}", subscriptionId);
                    return;
                }

                var oldStatus = user.SubscriptionStatus;
                user.SubscriptionStatus = ResolveSubscriptionStatusFromWebhook(data, status, user);
                ApplySubscriptionEndsAtFromWebhook(user, data);

                if (user.SubscriptionStatus == "active")
                    user.SubscriptionCanceledAt = null;
                else if (user.SubscriptionStatus == "cancelled" && !user.SubscriptionCanceledAt.HasValue)
                    user.SubscriptionCanceledAt = DateTime.UtcNow;

                user.PaddleStatus = status;
                user.NextBillingDate = data.TryGetProperty("next_billed_at", out var nextBilledAt)
                    ? nextBilledAt.GetDateTime()
                    : user.NextBillingDate;

                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                await _locationBillingService.HandleMainSubscriptionBillingStateAsync(user, status);

                await _paymentLogService.LogPaymentEventAsync(user.Id, "subscription.updated", new
                {
                    subscriptionId = subscriptionId,
                    oldStatus = oldStatus,
                    newStatus = user.SubscriptionStatus,
                    nextBillingDate = user.NextBillingDate
                });

                _logger.LogInformation("Subscription updated for user {UserId}: {OldStatus} -> {NewStatus}",
                    user.Id, oldStatus, user.SubscriptionStatus);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error handling subscription.updated webhook");
            }
        }

        private async Task HandleSubscriptionCancelled(JsonElement data)
        {
            try
            {
                var subscriptionId = data.GetProperty("id").GetString();
                var scheduledChange = data.TryGetProperty("scheduled_change", out var scheduledChangeProp)
                    ? scheduledChangeProp.ToString()
                    : null;

                var user = await _context.Users
                    .FirstOrDefaultAsync(u => u.PaddleSubscriptionId == subscriptionId);

                if (user == null)
                {
                    _logger.LogWarning("User not found for subscription {SubscriptionId}", subscriptionId);
                    return;
                }

                user.SubscriptionStatus = "cancelled";
                user.PaddleStatus = "canceled";
                user.SubscriptionCanceledAt = DateTime.UtcNow;
                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                await _locationBillingService.HandleMainSubscriptionBillingStateAsync(user, "canceled");

                await _paymentLogService.LogPaymentEventAsync(user.Id, "subscription.cancelled", new
                {
                    subscriptionId = subscriptionId,
                    scheduledChange = scheduledChange,
                    canceledAt = user.SubscriptionCanceledAt
                });

                _logger.LogInformation("Subscription cancelled for user {UserId}", user.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error handling subscription.cancelled webhook");
            }
        }

        private async Task HandleTransactionPaid(JsonElement data)
        {
            await TryCreditLocationAddonFromWebhookAsync(data);
        }

        private async Task HandleTransactionCompleted(JsonElement data)
        {
            if (await TryCreditLocationAddonFromWebhookAsync(data))
                return;

            try
            {
                var transactionId = data.GetProperty("id").GetString();
                var customerId = data.GetProperty("customer_id").GetString();
                var status = data.GetProperty("status").GetString();
                var total = data.GetProperty("total").GetString();
                var customData = GetCustomDataFromWebhook(data);

                var user = await _context.Users
                    .FirstOrDefaultAsync(u => u.PaddleCustomerId == customerId);

                if (user == null)
                {
                    var txUserId = PaddleCustomDataHelper.GetGuid(customData, "user_id");
                    if (txUserId != null)
                        user = await _context.Users.FindAsync(txUserId.Value);
                }

                if (user == null)
                {
                    _logger.LogWarning("User not found for transaction {TransactionId}", transactionId);
                    return;
                }

                var transactionType = PaddleCustomDataHelper.GetString(customData, "type") ?? "unknown";

                if (transactionType == "subscription")
                {
                    await HandleSubscriptionPaymentCompleted(user, transactionId, total, data);
                }
                else
                {
                    await _paymentLogService.LogPaymentEventAsync(user.Id, "transaction.completed", new
                    {
                        transactionId = transactionId,
                        type = transactionType,
                        total = total,
                        status = status
                    });
                }

                if (transactionType == "subscription")
                {
                    if (user.SubscriptionStatus == "trial")
                        user.ActivateFromTrial();
                    else
                        user.SubscriptionStatus = "active";
                    user.PaddleStatus = "active";
                    user.SubscriptionCanceledAt = null;
                }

                user.LastPaymentAttempt = DateTime.UtcNow;
                user.FailedPaymentAttempts = 0;
                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                if (transactionType == "subscription")
                    await _locationBillingService.HandleMainSubscriptionBillingStateAsync(user, "active");

                _logger.LogInformation("Transaction completed for user {UserId}: ${Total} ({Type})",
                    user.Id, total, transactionType);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error handling transaction.completed webhook");
            }
        }

        private async Task HandleSubscriptionPaymentCompleted(User user, string transactionId, string total, JsonElement data)
        {
            _logger.LogInformation("Subscription payment completed for user {UserId}.", user.Id);
        }

        private async Task HandlePaymentFailed(JsonElement data)
        {
            try
            {
                var customerId = data.GetProperty("customer_id").GetString();

                var user = await _context.Users
                    .FirstOrDefaultAsync(u => u.PaddleCustomerId == customerId);

                if (user == null)
                {
                    _logger.LogWarning("User not found for customer {CustomerId}", customerId);
                    return;
                }

                user.SubscriptionStatus = "past_due";
                user.PaddleStatus = "past_due";
                user.FailedPaymentAttempts++;
                user.LastPaymentAttempt = DateTime.UtcNow;
                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                await _locationBillingService.HandleMainSubscriptionBillingStateAsync(user, "past_due");

                await _paymentLogService.LogPaymentEventAsync(user.Id, "transaction.payment_failed", new
                {
                    customerId = customerId,
                    attempt = user.FailedPaymentAttempts,
                    lastAttempt = user.LastPaymentAttempt
                });

                _logger.LogWarning("Payment failed for user {UserId}. Attempt {Attempt}",
                    user.Id, user.FailedPaymentAttempts);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error handling transaction.payment_failed webhook");
            }
        }

        private async Task HandleCustomerCreated(JsonElement data)
        {
            try
            {
                var customerId = data.GetProperty("id").GetString();
                var email = data.GetProperty("email").GetString();

                var user = await _context.Users
                    .FirstOrDefaultAsync(u => u.Email == email);

                if (user != null)
                {
                    user.PaddleCustomerId = customerId;
                    user.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    _logger.LogInformation("Paddle customer ID {CustomerId} assigned to user {UserId}",
                        customerId, user.Id);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error handling customer.created webhook");
            }
        }

        private async Task HandleSubscriptionPaused(JsonElement data) => await HandleSubscriptionStatusChange(data, "paused");
        private async Task HandleSubscriptionResumed(JsonElement data) => await HandleSubscriptionStatusChange(data, "active");
        private async Task HandlePaymentRefunded(JsonElement data) => await HandleTransactionStatusChange(data, "refunded");
        private async Task HandleTransactionUpdated(JsonElement data) => await HandleTransactionStatusChange(data, "updated");
        private async Task HandleCustomerUpdated(JsonElement data) => await LogWebhookEvent("customer.updated", data);

        private async Task HandleSubscriptionStatusChange(JsonElement data, string newStatus)
        {
            try
            {
                var subscriptionId = data.GetProperty("id").GetString();
                var user = await _context.Users.FirstOrDefaultAsync(u => u.PaddleSubscriptionId == subscriptionId);

                if (user != null)
                {
                    user.SubscriptionStatus = newStatus;
                    user.PaddleStatus = newStatus;
                    user.UpdatedAt = DateTime.UtcNow;

                    if (newStatus == "paused")
                        user.SubscriptionPausedAt = DateTime.UtcNow;
                    else if (newStatus == "active")
                        user.SubscriptionPausedAt = null;

                    await _context.SaveChangesAsync();
                    await _locationBillingService.HandleMainSubscriptionBillingStateAsync(user, newStatus);
                    await _paymentLogService.LogPaymentEventAsync(user.Id, $"subscription.{newStatus}", new { subscriptionId });
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error handling subscription.{newStatus} webhook");
            }
        }

        private async Task HandleTransactionStatusChange(JsonElement data, string status)
        {
            try
            {
                await LogWebhookEvent($"transaction.{status}", data);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"Error handling transaction.{status} webhook");
            }
        }

        private int CalculateDaysLeft(User user)
        {
            if (user.SubscriptionStatus == "trial")
                return user.GetTrialDaysLeft();

            if (user.SubscriptionEndsAt.HasValue && user.SubscriptionEndsAt > DateTime.UtcNow)
                return (int)(user.SubscriptionEndsAt.Value - DateTime.UtcNow).TotalDays;

            return 0;
        }

        private void ApplySubscriptionSync(User user, PaddleSubscription subscription)
        {
            var mappedStatus = ResolveSubscriptionStatus(subscription, user);

            user.PaddleSubscriptionId = subscription.Id;
            if (!string.IsNullOrWhiteSpace(subscription.CustomerId))
                user.PaddleCustomerId = subscription.CustomerId;
            user.PaddleStatus = subscription.Status;
            user.NextBillingDate = subscription.NextBilledAt;
            user.SubscriptionStatus = mappedStatus;

            if (mappedStatus == "active")
            {
                user.SubscriptionCanceledAt = null;
                if (subscription.CurrentBillingPeriod?.EndsAt != default)
                    user.SubscriptionEndsAt = subscription.CurrentBillingPeriod.EndsAt;
                return;
            }

            if (mappedStatus == "cancelled")
            {
                var subscriptionEndsAt = ResolveSubscriptionEndsAt(subscription);
                if (subscriptionEndsAt.HasValue)
                    user.SubscriptionEndsAt = subscriptionEndsAt;
                if (!user.SubscriptionCanceledAt.HasValue)
                    user.SubscriptionCanceledAt = subscription.CanceledAt ?? DateTime.UtcNow;
            }
        }

        private static string ResolveSubscriptionStatus(PaddleSubscription subscription, User user)
        {
            if (IsCancellationScheduled(subscription))
                return "cancelled";

            if (string.Equals(subscription.Status, "canceled", StringComparison.OrdinalIgnoreCase))
                return "cancelled";

            return MapPaddleSubscriptionStatus(subscription.Status, user.SubscriptionStatus);
        }

        private static string ResolveSubscriptionStatusFromWebhook(JsonElement data, string? paddleStatus, User user)
        {
            if (IsCancellationScheduledInWebhook(data))
                return "cancelled";

            if (string.Equals(paddleStatus, "canceled", StringComparison.OrdinalIgnoreCase))
                return "cancelled";

            return MapPaddleSubscriptionStatus(paddleStatus, user.SubscriptionStatus);
        }

        private static bool IsCancellationScheduled(PaddleSubscription subscription)
        {
            return subscription.ScheduledChange?.Action?.Equals("cancel", StringComparison.OrdinalIgnoreCase) == true;
        }

        private static bool IsCancellationScheduledInWebhook(JsonElement data)
        {
            if (!data.TryGetProperty("scheduled_change", out var scheduledChange))
                return false;

            if (!scheduledChange.TryGetProperty("action", out var actionElement))
                return false;

            return actionElement.GetString()?.Equals("cancel", StringComparison.OrdinalIgnoreCase) == true;
        }

        private static DateTime? ResolveSubscriptionEndsAt(PaddleSubscription subscription)
        {
            if (IsCancellationScheduled(subscription) && subscription.ScheduledChange.EffectiveAt != default)
                return subscription.ScheduledChange.EffectiveAt;

            if (subscription.CurrentBillingPeriod?.EndsAt != default)
                return subscription.CurrentBillingPeriod.EndsAt;

            return subscription.CanceledAt;
        }

        private static void ApplySubscriptionEndsAtFromWebhook(User user, JsonElement data)
        {
            if (data.TryGetProperty("scheduled_change", out var scheduledChange) &&
                scheduledChange.TryGetProperty("effective_at", out var effectiveAt) &&
                effectiveAt.ValueKind == JsonValueKind.String &&
                DateTime.TryParse(effectiveAt.GetString(), out var effectiveDate))
            {
                user.SubscriptionEndsAt = effectiveDate;
                return;
            }

            if (data.TryGetProperty("current_billing_period", out var billingPeriod) &&
                billingPeriod.TryGetProperty("ends_at", out var endsAt) &&
                endsAt.ValueKind == JsonValueKind.String &&
                DateTime.TryParse(endsAt.GetString(), out var endsDate))
            {
                user.SubscriptionEndsAt = endsDate;
            }
        }

        private static string MapPaddleSubscriptionStatus(string? paddleStatus, string fallback)
        {
            return paddleStatus switch
            {
                "active" => "active",
                "trialing" => "active",
                "past_due" => "past_due",
                "paused" => "paused",
                "canceled" => "cancelled",
                _ => fallback
            };
        }

        private SubscriptionInfoResponse MapToSubscriptionResponse(User user, int daysLeft)
        {
            var accessEndsAt = user.SubscriptionEndsAt ?? user.NextBillingDate;

            var response = new SubscriptionInfoResponse
            {
                Status = user.SubscriptionStatus,
                DaysLeft = daysLeft,
                TrialEndDate = user.SubscriptionStatus == "trial" ? user.TrialEndDate : null,
                TrialStartedAt = user.TrialStartedAt,
                NextPaymentDate = user.SubscriptionStatus == "cancelled" ? accessEndsAt : user.NextBillingDate,
                SubscriptionEndsAt = user.SubscriptionEndsAt,
                CanceledAt = user.SubscriptionCanceledAt,
                TotalLocations = user.UserLocations?.Count ?? 0,
                DiscountPercent = user.SubscriptionDiscountPercent
            };

            return response;
        }

        /// <summary>
        /// Prefer the value stored on the user; fall back to a claimed lead invite.
        /// </summary>
        private async Task<int> ResolveSubscriptionDiscountPercentAsync(User user)
        {
            if (user.SubscriptionDiscountPercent > 0)
                return Math.Clamp(user.SubscriptionDiscountPercent, 0, 100);

            var fromInvite = await _context.LeadInvites.AsNoTracking()
                .Where(i => i.ClaimedUserId == user.Id && i.DiscountPercent > 0)
                .OrderByDescending(i => i.ClaimedAt)
                .Select(i => (int?)i.DiscountPercent)
                .FirstOrDefaultAsync();

            return fromInvite is > 0 ? Math.Clamp(fromInvite.Value, 0, 100) : 0;
        }

        private async Task<bool> TryCreditLocationAddonFromWebhookAsync(JsonElement data)
        {
            try
            {
                if (!data.TryGetProperty("id", out var idElement))
                    return false;

                var transactionId = idElement.GetString();
                if (string.IsNullOrEmpty(transactionId))
                    return false;

                if (data.TryGetProperty("status", out var statusElement))
                {
                    var status = statusElement.GetString();
                    if (!PaddleLocationAddonHelper.IsCompletedTransactionStatus(status))
                        return false;
                }

                var customerId = data.TryGetProperty("customer_id", out var customerElement)
                    ? customerElement.GetString()
                    : null;
                var total = data.TryGetProperty("total", out var totalElement) ? totalElement.GetString() : null;
                var statusValue = data.TryGetProperty("status", out var st) ? st.GetString() : null;
                var customData = GetCustomDataFromWebhook(data);
                var txItems = ParseWebhookTransactionItems(data);

                var config = await _paddleService.GetConfigAsync();
                var addonPriceIds = PaddleLocationAddonHelper.ResolveAddonPriceIds(_paddleSettings, config);

                if (!PaddleLocationAddonHelper.IsLocationAddonTransaction(customData, txItems, addonPriceIds))
                    return false;

                User? user = null;
                if (!string.IsNullOrEmpty(customerId))
                {
                    user = await _context.Users
                        .FirstOrDefaultAsync(u => u.PaddleCustomerId == customerId);
                }

                if (user == null)
                {
                    var txUserId = PaddleCustomDataHelper.GetGuid(customData, "user_id");
                    if (txUserId != null)
                        user = await _context.Users.FindAsync(txUserId.Value);
                }

                if (user == null)
                {
                    _logger.LogWarning(
                        "Location add-on transaction {TransactionId} could not be linked to a user (customer {CustomerId})",
                        transactionId, customerId);
                    return false;
                }

                if (await WasLocationAddonTransactionProcessedAsync(user.Id, transactionId))
                {
                    _logger.LogInformation("Location add-on transaction {TransactionId} already credited", transactionId);
                    return true;
                }

                var quantity = PaddleLocationAddonHelper.GetLocationAddonQuantity(customData, txItems, addonPriceIds);

                user.PurchasedLocationSlots += quantity;
                if (!string.IsNullOrEmpty(customerId) && string.IsNullOrEmpty(user.PaddleCustomerId))
                    user.PaddleCustomerId = customerId;
                user.LastPaymentAttempt = DateTime.UtcNow;
                user.FailedPaymentAttempts = 0;
                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                await _paymentLogService.LogPaymentEventAsync(user.Id, "location_slots.purchased", new
                {
                    transactionId,
                    type = "location_addon",
                    total,
                    status = statusValue,
                    quantity,
                    purchasedLocationSlots = user.PurchasedLocationSlots,
                    duringTrial = user.SubscriptionStatus == "trial",
                    source = "webhook"
                });

                _logger.LogInformation(
                    "Location add-on credited for user {UserId}: +{Quantity} slot(s) (transaction {TransactionId})",
                    user.Id, quantity, transactionId);

                await _locationBillingService.CancelStandaloneAddonSubscriptionsAsync(user);
                await _locationBillingService.SyncPurchasedSlotsToMainSubscriptionAsync(user);

                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error crediting location add-on from webhook");
                return false;
            }
        }

        private static List<PaddleTransactionItem> ParseWebhookTransactionItems(JsonElement data)
        {
            if (!data.TryGetProperty("items", out var itemsElement))
                return new List<PaddleTransactionItem>();

            try
            {
                return JsonSerializer.Deserialize<List<PaddleTransactionItem>>(
                    itemsElement.GetRawText(),
                    new JsonSerializerOptions
                    {
                        PropertyNameCaseInsensitive = true,
                        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower
                    }) ?? new List<PaddleTransactionItem>();
            }
            catch
            {
                return new List<PaddleTransactionItem>();
            }
        }

        private async Task<bool> WasLocationAddonTransactionProcessedAsync(Guid userId, string transactionId)
        {
            return await _context.PaymentLogs.AnyAsync(p =>
                p.UserId == userId &&
                p.EventType == "location_slots.purchased" &&
                p.Metadata != null &&
                p.Metadata.Contains(transactionId, StringComparison.Ordinal));
        }

        private Dictionary<string, object>? GetCustomDataFromWebhook(JsonElement data)
        {
            try
            {
                if (data.TryGetProperty("custom_data", out var customDataElement))
                    return PaddleCustomDataHelper.FromJsonElement(customDataElement);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error parsing custom_data from webhook");
            }
            return null;
        }

        private async Task<bool> HasPaymentHistory(Guid userId)
        {
            return await _context.PaymentLogs.AnyAsync(p =>
                p.UserId == userId &&
                (p.EventType.Contains("subscription") ||
                 p.EventType.Contains("transaction") ||
                 p.EventType.Contains("purchase")));
        }

        private async Task LogWebhookEvent(WebhookEvent webhookEvent)
        {
            await LogWebhookEvent(webhookEvent.EventType, webhookEvent.Data);
        }

        private Task LogWebhookEvent(string eventType, JsonElement data)
        {
            _logger.LogInformation("Unhandled Paddle event {EventType}: {Data}", eventType, data.ToString());
            return Task.CompletedTask;
        }
    }

    public class SubscriptionInfoResponse
    {
        public string Status { get; set; } = string.Empty;
        public int DaysLeft { get; set; }
        public DateTime? TrialEndDate { get; set; }
        public DateTime? TrialStartedAt { get; set; }
        public DateTime? NextPaymentDate { get; set; }
        public DateTime? SubscriptionEndsAt { get; set; }
        public DateTime? CanceledAt { get; set; }
        public int TotalLocations { get; set; }
        public bool HasPaddleSubscription { get; set; }
        /// <summary>Claim-link lifetime discount (0 if none).</summary>
        public int DiscountPercent { get; set; }
    }

    public class CancelSubscriptionRequest
    {
        public string? EffectiveFrom { get; set; }
    }

    public class PurchaseLocationSlotsRequest
    {
        public int Quantity { get; set; } = 1;
    }

    public class CheckoutItem
    {
        public string PriceId { get; set; } = string.Empty;
        public int Quantity { get; set; } = 1;
    }
}