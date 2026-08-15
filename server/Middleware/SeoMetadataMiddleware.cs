using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace server.Middleware
{
    public class SeoMetadataMiddleware
    {
        private readonly RequestDelegate _next;
        private readonly ILogger<SeoMetadataMiddleware> _logger;
        private readonly IServiceScopeFactory _scopeFactory;
        private static readonly HashSet<string> BotUserAgents = new(StringComparer.OrdinalIgnoreCase)
        {
            "facebookexternalhit", "facebot", "twitterbot", "linkedinbot",
            "whatsapp", "telegrambot", "slackbot", "discordbot", "googlebot",
            "bingbot", "yandexbot", "pinterest", "instagram", "slack",
            "viber", "skypeuripreview", "applebot", "embedly", "quora link preview",
            "slack-image-crawler", "twittercard", "pinterestbot"
        };

        public SeoMetadataMiddleware(
            RequestDelegate next,
            ILogger<SeoMetadataMiddleware> logger,
            IServiceScopeFactory scopeFactory)
        {
            _next = next;
            _logger = logger;
            _scopeFactory = scopeFactory;
        }

        public async Task InvokeAsync(HttpContext context)
        {
            var path = context.Request.Path.Value ?? "";
            
            // ========== CRITICAL FIX: Skip ALL API endpoints ==========
            if (path.StartsWith("/api/"))
            {
                _logger.LogDebug("Skipping middleware for API endpoint: {Path}", path);
                await _next(context);
                return;
            }
            
            // ========== Skip static files ==========
            if (path.StartsWith("/uploads/") || 
                path.StartsWith("/css/") || 
                path.StartsWith("/js/") || 
                path.StartsWith("/images/") ||
                path.Contains(".") && !path.Contains("/online-booking/"))  // Files with extensions
            {
                await _next(context);
                return;
            }

            var userAgent = context.Request.Headers["User-Agent"].ToString();
            var isBot = !string.IsNullOrEmpty(userAgent) &&
                       BotUserAgents.Any(ua => userAgent.Contains(ua, StringComparison.OrdinalIgnoreCase));

            if (isBot && path.Contains("/online-booking/"))
            {
                _logger.LogInformation("Bot detected: {UserAgent} for path: {Path}", userAgent, path);

                var originalBodyStream = context.Response.Body;

                try
                {
                    using (var responseBody = new MemoryStream())
                    {
                        context.Response.Body = responseBody;

                        await _next(context);

                        if (context.Response.ContentType?.Contains("text/html") == true &&
                            context.Response.StatusCode == 200)
                        {
                            responseBody.Seek(0, SeekOrigin.Begin);
                            var html = await new StreamReader(responseBody).ReadToEndAsync();

                            var match = Regex.Match(path, @"/online-booking/([^/?#]+)(?:/([^/?#]+))?");
                            if (match.Success)
                            {
                                var slug = match.Groups[2].Success && !string.IsNullOrEmpty(match.Groups[2].Value)
                                    ? match.Groups[2].Value
                                    : match.Groups[1].Value;
                                var (title, description, imageUrl) = await GetLocationMetadataAsync(slug);
                                html = InjectMetaTags(html, title, description, imageUrl);
                            }

                            context.Response.ContentLength = null;
                            await context.Response.WriteAsync(html, Encoding.UTF8);
                        }
                        else
                        {
                            responseBody.Seek(0, SeekOrigin.Begin);
                            await responseBody.CopyToAsync(originalBodyStream);
                        }
                    }
                }
                finally
                {
                    context.Response.Body = originalBodyStream;
                }
            }
            else
            {
                // ========== Only add security headers for non-API endpoints ==========
                AddSecurityHeaders(context);
                await _next(context);
            }
        }

        private void AddSecurityHeaders(HttpContext context)
        {
            // ========== Don't add headers if already added ==========
            if (context.Response.Headers.ContainsKey("Content-Security-Policy"))
                return;
                
            // ========== CSP for non-API pages only ==========
            var csp = GetContentSecurityPolicy(context.Request.IsHttps);
            context.Response.Headers.Add("Content-Security-Policy", csp);

            // Additional security headers
            if (!context.Response.Headers.ContainsKey("X-Content-Type-Options"))
                context.Response.Headers.Add("X-Content-Type-Options", "nosniff");

            if (!context.Response.Headers.ContainsKey("X-Frame-Options"))
                context.Response.Headers.Add("X-Frame-Options", "SAMEORIGIN");

            if (!context.Response.Headers.ContainsKey("X-XSS-Protection"))
                context.Response.Headers.Add("X-XSS-Protection", "1; mode=block");

            if (!context.Response.Headers.ContainsKey("Referrer-Policy"))
                context.Response.Headers.Add("Referrer-Policy", "strict-origin-when-cross-origin");

            if (!context.Response.Headers.ContainsKey("Permissions-Policy"))
                context.Response.Headers.Add("Permissions-Policy", 
                    "geolocation=(), microphone=(), camera=(), payment=(self), notifications=()");
        }

        private string GetContentSecurityPolicy(bool isHttps)
        {
            var paddleDomains = new[]
            {
                "https://cdn.paddle.com",
                "https://sandbox-cdn.paddle.com",
                "https://api.paddle.com",
                "https://sandbox-api.paddle.com",
                "https://buy.paddle.com",
                "https://sandbox-buy.paddle.com"
            };

            var paddleConnectDomains = new[]
            {
                "https://sandbox-api.paddle.com",
                "https://api.paddle.com",
                "https://sandbox-buy.paddle.com",
                "https://buy.paddle.com"
            };

            var paddleFrameDomains = new[]
            {
                "https://sandbox-buy.paddle.com",
                "https://buy.paddle.com"
            };

            return new StringBuilder()
                .Append("default-src 'self'; ")
                .Append($"script-src 'self' 'unsafe-inline' 'unsafe-eval' {string.Join(" ", paddleDomains)}; ")
                .Append($"style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; ")
                .Append($"img-src 'self' data: https: blob:; ")
                .Append($"font-src 'self' https://fonts.gstatic.com data:; ")
                .Append($"connect-src 'self' {string.Join(" ", paddleConnectDomains)} wss://barberium.app ws://localhost:* https://localhost:*; ")
                .Append($"frame-src 'self' {string.Join(" ", paddleFrameDomains)}; ")
                .Append($"frame-ancestors 'self' http://localhost:* https://localhost:*; ")
                .Append($"form-action 'self'; ")
                .Append($"base-uri 'self'; ")
                .Append($"upgrade-insecure-requests; ")
                .Append($"block-all-mixed-content; ")
                .ToString();
        }

        private async Task<(string Title, string Description, string ImageUrl)> GetLocationMetadataAsync(string slug)
        {
            using var scope = _scopeFactory.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

            var location = await context.LocationSettings
                .FirstOrDefaultAsync(l => l.Slug == slug && l.Status == LocationStatus.Active);

            if (location == null)
            {
                return (
                    "Barberium - Online Booking",
                    "Book your barber appointment online. Find the best barbers and book instantly.",
                    ""
                );
            }

            var title = $"{location.Name} - Online Booking | Barberium";
            var description = string.IsNullOrEmpty(location.Address)
                ? $"Book your appointment at {location.Name} through Barberium. Easy online booking, choose your preferred time and barber."
                : $"{location.Name} at {location.Address}. Book your appointment online through Barberium. Professional barber services with easy scheduling.";

            var imageUrl = location.LogoUrl ?? "";

            return (title, description, imageUrl);
        }

        private string InjectMetaTags(string html, string title, string description, string imageUrl)
        {
            var metaTags = new StringBuilder();

            // Basic meta tags
            metaTags.AppendLine($"<title>{EscapeHtml(title)}</title>");
            metaTags.AppendLine($"<meta name=\"description\" content=\"{EscapeHtml(description)}\">");
            metaTags.AppendLine($"<meta charset=\"UTF-8\">");
            metaTags.AppendLine($"<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">");

            // Open Graph meta tags (Facebook, LinkedIn, etc.)
            metaTags.AppendLine($"<meta property=\"og:title\" content=\"{EscapeHtml(title)}\">");
            metaTags.AppendLine($"<meta property=\"og:description\" content=\"{EscapeHtml(description)}\">");
            metaTags.AppendLine($"<meta property=\"og:type\" content=\"website\">");
            metaTags.AppendLine($"<meta property=\"og:site_name\" content=\"Barberium\">");
            metaTags.AppendLine($"<meta property=\"og:url\" content=\"{GetCurrentUrl()}\">");

            if (!string.IsNullOrEmpty(imageUrl))
            {
                var fullImageUrl = imageUrl.StartsWith("http") || imageUrl.StartsWith("https")
                    ? imageUrl
                    : $"https://barberium.app{imageUrl}";
                metaTags.AppendLine($"<meta property=\"og:image\" content=\"{EscapeHtml(fullImageUrl)}\">");
                metaTags.AppendLine($"<meta property=\"og:image:width\" content=\"1200\">");
                metaTags.AppendLine($"<meta property=\"og:image:height\" content=\"630\">");
                metaTags.AppendLine($"<meta property=\"og:image:alt\" content=\"{EscapeHtml(title)}\">");
            }

            // Twitter Card meta tags
            metaTags.AppendLine($"<meta name=\"twitter:card\" content=\"summary_large_image\">");
            metaTags.AppendLine($"<meta name=\"twitter:title\" content=\"{EscapeHtml(title)}\">");
            metaTags.AppendLine($"<meta name=\"twitter:description\" content=\"{EscapeHtml(description)}\">");
            metaTags.AppendLine($"<meta name=\"twitter:site\" content=\"@barberium\">");

            if (!string.IsNullOrEmpty(imageUrl))
            {
                var fullImageUrl = imageUrl.StartsWith("http") || imageUrl.StartsWith("https")
                    ? imageUrl
                    : $"https://barberium.app{imageUrl}";
                metaTags.AppendLine($"<meta name=\"twitter:image\" content=\"{EscapeHtml(fullImageUrl)}\">");
            }

            // Canonical URL
            metaTags.AppendLine($"<link rel=\"canonical\" href=\"{GetCurrentUrl()}\">");

            // Find </head> tag and insert meta tags
            var headEndIndex = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
            if (headEndIndex > 0)
            {
                return html.Insert(headEndIndex, metaTags.ToString());
            }

            // If no </head>, try to insert after <body>
            var bodyStartIndex = html.IndexOf("<body", StringComparison.OrdinalIgnoreCase);
            if (bodyStartIndex > 0)
            {
                var bodyEndIndex = html.IndexOf('>', bodyStartIndex);
                if (bodyEndIndex > 0)
                {
                    return html.Insert(bodyEndIndex + 1, metaTags.ToString());
                }
            }

            // If all else fails, prepend meta tags
            return metaTags.ToString() + html;
        }

        private string EscapeHtml(string text)
        {
            return string.IsNullOrEmpty(text) ? "" : System.Net.WebUtility.HtmlEncode(text);
        }

        private string GetCurrentUrl()
        {
            // Використовуємо контекст для отримання реальної URL
            var request = _scopeFactory.CreateScope().ServiceProvider
                .GetRequiredService<IHttpContextAccessor>()?.HttpContext?.Request;
            
            if (request != null)
            {
                var scheme = request.Scheme;
                var host = request.Host.Value;
                var path = request.Path.Value;
                var queryString = request.QueryString.Value;
                
                // Переконуємось, що використовується правильний домен
                host = host.Replace("localhost", "barberium.app");
                
                return $"{scheme}://{host}{path}{queryString}";
            }
            
            // Fallback URL
            return "https://barberium.app";
        }
    }
}