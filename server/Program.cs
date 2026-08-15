using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using server.Controllers;
using server.Data;
using server.Middleware;
using server.Models;
using server.Services;
using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Resend;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
var builder = WebApplication.CreateBuilder(args);

builder.Configuration
    .AddJsonFile("appsettings.json", optional: false, reloadOnChange: true)
    .AddJsonFile($"appsettings.{builder.Environment.EnvironmentName}.json", optional: true, reloadOnChange: true)
    .AddJsonFile("appsettings.local.json", optional: true, reloadOnChange: true)
    .AddEnvironmentVariables();

// Перевірка локального конфігу в розробці
if (builder.Environment.IsDevelopment())
{
    var localConfigPath = Path.Combine(builder.Environment.ContentRootPath, "appsettings.local.json");
    if (!File.Exists(localConfigPath))
    {
        Console.WriteLine(" Warning: appsettings.local.json not found. Create it with your secrets.");
        Console.WriteLine(" You can copy secrets from your local working configuration.");
    }
}

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
        options.JsonSerializerOptions.WriteIndented = true;
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        options.JsonSerializerOptions.PropertyNameCaseInsensitive = true;
    });

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddRateLimiter(options =>
{
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(
        httpContext => RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 500,
                QueueLimit = 10,
                Window = TimeSpan.FromMinutes(1)
            }));

    options.AddPolicy("public", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 100,
                QueueLimit = 5,
                Window = TimeSpan.FromMinutes(1)
            }));

    options.AddPolicy("booking", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 30,
                QueueLimit = 5,
                Window = TimeSpan.FromMinutes(1)
            }));

    options.AddPolicy("MasterPolicy", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.User?.FindFirst("MasterId")?.Value ??
                          httpContext.Connection.RemoteIpAddress?.ToString() ?? "master",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 1000,
                QueueLimit = 20,
                Window = TimeSpan.FromMinutes(1)
            }));

    options.AddPolicy("password-reset", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 3,
                QueueLimit = 0,
                Window = TimeSpan.FromMinutes(15)
            }));

    options.AddPolicy("forgot-password", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Request.Query["email"].ToString() ??
                         httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 2,
                QueueLimit = 0,
                Window = TimeSpan.FromHours(1)
            }));

    options.AddPolicy("check-email", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 20,
                QueueLimit = 0,
                Window = TimeSpan.FromMinutes(1)
            }));

    options.AddPolicy("claim", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: partition => new FixedWindowRateLimiterOptions
            {
                AutoReplenishment = true,
                PermitLimit = 5,
                QueueLimit = 0,
                Window = TimeSpan.FromMinutes(15)
            }));

    options.OnRejected = async (context, token) =>
    {
        var logger = context.HttpContext.RequestServices.GetRequiredService<ILogger<Program>>();
        logger.LogWarning($"Rate limit exceeded for {context.HttpContext.Connection.RemoteIpAddress}");

        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        context.HttpContext.Response.ContentType = "application/json";
        context.HttpContext.Response.Headers["Retry-After"] = "30";
        var response = new
        {
            error = "Too many requests. Please try again later.",
            retryAfter = 30,
            message = "You have exceeded the request limit. Please wait 30 seconds before making more requests."
        };
        await context.HttpContext.Response.WriteAsJsonAsync(response, token);
    };
});

builder.Services.Configure<RouteOptions>(options =>
{
    options.LowercaseUrls = true;
    options.LowercaseQueryStrings = true;
});

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
var dataSourceBuilder = new NpgsqlDataSourceBuilder(connectionString);
dataSourceBuilder.EnableDynamicJson();
var dataSource = dataSourceBuilder.Build();
builder.Services.AddDbContext<ApplicationDbContext>(options =>
{
    options.UseNpgsql(dataSource)
           .ConfigureWarnings(w => w.Ignore(RelationalEventId.PendingModelChangesWarning));
});

var jwtKey = builder.Configuration["Jwt:MasterKey"] ?? builder.Configuration["Jwt:Key"];
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/ws/master"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserContext, CurrentUserContext>();
builder.Services.AddScoped<ISlugService, SlugService>();
builder.Services.AddScoped<IPaymentLogService, PaymentLogService>();
builder.Services.AddScoped<IPasswordHasher<object>, PasswordHasher<object>>();
builder.Services.AddSingleton<IUploadsPathProvider, UploadsPathProvider>();
builder.Services.AddSingleton<IMediaUrlResolver, MediaUrlResolver>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IBookingPageService, BookingPageService>();
builder.Services.AddScoped<IBookingService, server.Services.BookingService>();
builder.Services.AddScoped<IClientService, ClientService>();
builder.Services.AddScoped<IDiscountService, DiscountService>();
builder.Services.AddScoped<IHolidayService, HolidayService>();
builder.Services.AddScoped<IExportService, ExportService>();
builder.Services.AddScoped<IImportService, ImportService>();
builder.Services.AddScoped<ILocationService, LocationService>();
builder.Services.AddScoped<IPublicApiService, PublicApiService>();
builder.Services.AddScoped<ITimeZoneHelper, TimeZoneHelper>();
builder.Services.AddSingleton<IWebSocketService, WebSocketService>();
builder.Services.AddScoped<IMasterService, MasterService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddSingleton<IBookingNotificationDispatcher, BookingNotificationDispatcher>();
builder.Services.AddHostedService<AppointmentReminderBackgroundService>();
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddScoped<IServiceService, ServiceService>();
builder.Services.AddScoped<ISidebarService, SidebarService>();
builder.Services.AddScoped<IMasterAuthService, MasterAuthService>();
builder.Services.AddScoped<IStripeService, StripeService>();
builder.Services.Configure<server.Services.VapidSettings>(builder.Configuration.GetSection("Vapid"));
builder.Services.AddScoped<IWebPushService, WebPushService>();

// ========== НАЛАШТУВАННЯ RESEND (ПРАВИЛЬНЕ) ==========
builder.Services.AddOptions();
builder.Services.AddHttpClient<ResendClient>();
builder.Services.Configure<ResendClientOptions>(o =>
{
    // Спочатку шукаємо в звичайній конфігурації
    var apiKey = builder.Configuration["Resend:ResendApiKey"];

    // Якщо не знайшли, шукаємо в змінних оточення
    if (string.IsNullOrEmpty(apiKey))
    {
        apiKey = Environment.GetEnvironmentVariable("RESEND_API_KEY");
    }

    // Якщо все ще пусто, шукаємо в інших можливих назвах
    if (string.IsNullOrEmpty(apiKey))
    {
        apiKey = Environment.GetEnvironmentVariable("ResendApiKey");
    }

    if (string.IsNullOrEmpty(apiKey))
    {
        apiKey = builder.Configuration["RESEND_API_KEY"];
    }

    // Якщо нічого не знайшли - не викидаємо помилку, просто логуємо
    if (string.IsNullOrEmpty(apiKey))
    {
        Console.WriteLine("⚠️ WARNING: Resend API key is not configured. Email sending will not work.");
    }
    else
    {
        o.ApiToken = apiKey;
        Console.WriteLine($"✅ Resend API key configured (length: {apiKey.Length})");
    }
});

builder.Services.AddTransient<IResend, ResendClient>();
builder.Services.AddScoped<IResendService, ResendService>();

// Додаємо конфігурацію Resend для доступу з інших місць
builder.Services.AddSingleton(new ResendConfig
{
    ApiKey = Environment.GetEnvironmentVariable("RESEND_API_KEY") ?? builder.Configuration["Resend:ResendApiKey"] ?? "",
    FromEmail = Environment.GetEnvironmentVariable("RESEND_FROM_EMAIL")
        ?? builder.Configuration["Resend:FromEmail"]
        ?? "appointments@reminder.barberium.app"
});

builder.Services.Configure<PaddleSettings>(
    builder.Configuration.GetSection("PaddleSettings"));

builder.Services.AddScoped<IPaddleLocationBillingService, PaddleLocationBillingService>();

builder.Services.AddHttpClient<IPaddleService, PaddleService>((serviceProvider, client) =>
{
    var settings = serviceProvider.GetRequiredService<IOptions<PaddleSettings>>().Value;
    var baseUrl = settings.Environment == "sandbox"
        ? "https://sandbox-api.paddle.com/"
        : "https://api.paddle.com/";
    client.BaseAddress = new Uri(baseUrl);
    client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", settings.ApiKey);
    client.DefaultRequestHeaders.Add("Paddle-Version", "1");
    client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
});

// ========== НАЛАШТУВАННЯ CORS ==========
builder.Services.AddCors(options =>
{
    // Політика для розробки
    options.AddPolicy("DevelopmentPolicy", policy =>
    {
        policy.SetIsOriginAllowed(origin => true)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .SetPreflightMaxAge(TimeSpan.FromMinutes(10));
    });

    // ПРОДАКШН ПОЛІТИКА
    options.AddPolicy("ProductionPolicy", policy =>
    {
        policy.WithOrigins(
                "https://barberium.app",
                "https://www.barberium.app",
                "http://localhost:5173",
                "http://localhost:3000"
            )
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .SetPreflightMaxAge(TimeSpan.FromMinutes(10));
    });

    // Політика для Paddle
    options.AddPolicy("PaddlePolicy", policy =>
    {
        policy.WithOrigins(
                "http://localhost:3000",
                "https://localhost:3000",
                "http://localhost:5173",
                "https://localhost:5173",
                "https://cdn.paddle.com",
                "https://sandbox-cdn.paddle.com",
                "https://api.paddle.com",
                "https://sandbox-api.paddle.com",
                "https://buy.paddle.com",
                "https://sandbox-buy.paddle.com"
            )
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

var app = builder.Build();

// Перевірка секретів в продакшні
if (app.Environment.IsProduction())
{
    var requiredSecrets = new[]
    {
        "ConnectionStrings:DefaultConnection",
        "Jwt:Key",
        "PaddleSettings:ApiKey"
    };

    // Stripe не обов'язковий
    var stripeSecret = app.Configuration["Stripe:SecretKey"];
    if (!string.IsNullOrEmpty(stripeSecret))
    {
        Console.WriteLine($"✅ Stripe configured (length: {stripeSecret.Length})");
    }
    else
    {
        Console.WriteLine("⚠️ Stripe not configured - payment features will be disabled");
    }

    var missingSecrets = requiredSecrets.Where(secret => string.IsNullOrEmpty(app.Configuration[secret])).ToList();

    if (missingSecrets.Any())
    {
        var error = $"Missing required configuration: {string.Join(", ", missingSecrets)}";
        Console.WriteLine(error);
        throw new InvalidOperationException(error);
    }
}

// RateLimiter
if (app.Environment.IsDevelopment())
{
    Console.WriteLine("RateLimiter is disabled in development mode");
}
else
{
    app.UseRateLimiter();
}

// ========== CORS ==========
if (app.Environment.IsDevelopment())
{
    app.UseCors("DevelopmentPolicy");
    Console.WriteLine("CORS: DevelopmentPolicy (allow all)");
}
else
{
    app.UseCors("ProductionPolicy");
    Console.WriteLine("CORS: ProductionPolicy (only barberium.app)");
}

app.UseWebSockets(new WebSocketOptions
{
    KeepAliveInterval = TimeSpan.FromMinutes(2),
});

// WebSocket ендпоінт для bookings
app.MapGet("/ws/bookings", async (HttpContext context, IWebSocketService webSocketService) =>
{
    if (context.WebSockets.IsWebSocketRequest)
    {
        var token = context.Request.Query["token"].ToString();
        if (string.IsNullOrEmpty(token))
        {
            token = context.Request.Query["access_token"].ToString();
        }

        using var webSocket = await context.WebSockets.AcceptWebSocketAsync();
        await webSocketService.HandleWebSocketAsync(webSocket, string.IsNullOrEmpty(token) ? null : token);
    }
    else
    {
        context.Response.StatusCode = 400;
    }
});

// ========== ЛОГУВАННЯ ТА ОБРОБКА OPTIONS ==========
app.Use(async (context, next) =>
{
    if (app.Environment.IsDevelopment())
    {
        Console.WriteLine($"[{DateTime.Now:HH:mm:ss}] {context.Request.Method} {context.Request.Path}");
    }

    if (context.Request.Method == "OPTIONS")
    {
        context.Response.StatusCode = 200;
        await context.Response.WriteAsync("OK");
        return;
    }

    await next();
});

// Міграція бази даних
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    await db.Database.MigrateAsync();
    await db.Database.ExecuteSqlRawAsync(
        """ALTER TABLE "Bookings" ADD COLUMN IF NOT EXISTS "ReminderEmailSentAt" timestamp without time zone NULL""");
    Console.WriteLine("Database migrated successfully.");

    await SuperAdminSeeder.SeedAsync(scope.ServiceProvider, app.Configuration);
    await DemoBarbershopSeeder.SeedAsync(scope.ServiceProvider, app.Configuration);
}

if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}

// Статичні файли
var wwwrootPath = Path.Combine(builder.Environment.ContentRootPath, "wwwroot");
if (!Directory.Exists(wwwrootPath))
{
    Directory.CreateDirectory(wwwrootPath);
}

var uploadsPathProvider = app.Services.GetRequiredService<IUploadsPathProvider>();

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(wwwrootPath),
    RequestPath = "",
    OnPrepareResponse = ctx =>
    {
        if (ctx.Context.Request.Path == "/index.html")
        {
            ctx.Context.Response.Headers.Append("Cache-Control", "no-cache, no-store, must-revalidate");
            ctx.Context.Response.Headers.Append("Pragma", "no-cache");
            ctx.Context.Response.Headers.Append("Expires", "0");
        }
        else if (ctx.Context.Request.Path.Value?.Contains("/assets/") == true)
        {
            ctx.Context.Response.Headers.Append("Cache-Control", "public, max-age=31536000, immutable");
        }
        else
        {
            ctx.Context.Response.Headers.Append("Cache-Control", "no-cache");
        }
    }
});

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsPathProvider.UploadsRoot),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.Append("Cache-Control", "public, max-age=86400");
    }
});

app.UseRouting();
app.UseMiddleware<SeoMetadataMiddleware>();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

if (args.Contains("--test-notifications"))
{
    var exitCode = await server.NotificationTestRunner.RunAsync(app.Services, args);
    Environment.Exit(exitCode);
}

app.Run();