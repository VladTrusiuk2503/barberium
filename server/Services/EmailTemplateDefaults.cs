namespace server.Services
{
    public static class EmailTemplateDefaults
    {
        public static readonly string[] ValidNotificationTypes =
            { "Creation", "Cancellation", "Reminder", "Completion" };

        public static string GetDefaultSubject(string notificationType) =>
            notificationType switch
            {
                "Creation" => "{shopName} — Confirmed · {when}",
                "Cancellation" => "{shopName} — Cancelled · {when}",
                "Reminder" => "{shopName} — Reminder · {when}",
                "Completion" => "{shopName} — Thanks for your visit",
                _ => "{shopName}"
            };

        public static string GetDefaultBody(string notificationType) =>
            notificationType switch
            {
                "Creation" => @"Hi {clientName},

Confirmed · {when} · {barber} · {services}
Total {total} · Booking #{bookingId} · {shopName}

Unsubscribe: {unsubscribeUrl}",
                "Cancellation" => @"Hi {clientName},

Cancelled · {when} · {shopName}
Rebook: {rebookUrl}

Unsubscribe: {unsubscribeUrl}",
                "Reminder" => @"Hi {clientName},

Reminder · {when} · {shopName}
Manage booking: {manageUrl}

Unsubscribe: {unsubscribeUrl}",
                "Completion" => @"Hi {clientName},

Thanks for visiting {shopName} · {when} is complete.{reviewLine}
We hope to see you again!

Unsubscribe: {unsubscribeUrl}",
                _ => string.Empty
            };

        public static IReadOnlyList<EmailTemplatePlaceholder> GetPlaceholders(string notificationType)
        {
            var common = new List<EmailTemplatePlaceholder>
            {
                new("clientName", "Client name"),
                new("when", "Date & time"),
                new("shopName", "Location name"),
                new("unsubscribeUrl", "Unsubscribe link"),
            };

            return notificationType switch
            {
                "Creation" => common.Concat(new[]
                {
                    new EmailTemplatePlaceholder("barber", "Master name"),
                    new EmailTemplatePlaceholder("services", "Services list"),
                    new EmailTemplatePlaceholder("total", "Total price"),
                    new EmailTemplatePlaceholder("bookingId", "Booking number"),
                }).ToList(),
                "Cancellation" => common.Concat(new[]
                {
                    new EmailTemplatePlaceholder("rebookUrl", "Rebook link"),
                }).ToList(),
                "Reminder" => common.Concat(new[]
                {
                    new EmailTemplatePlaceholder("manageUrl", "Manage booking link"),
                }).ToList(),
                "Completion" => common.Concat(new[]
                {
                    new EmailTemplatePlaceholder("reviewLine", "Review link line (auto)"),
                    new EmailTemplatePlaceholder("reviewUrl", "Google review URL"),
                }).ToList(),
                _ => common
            };
        }
    }

    public record EmailTemplatePlaceholder(string Key, string Label);

    public class EmailTemplateContext
    {
        public string ClientName { get; init; } = string.Empty;
        public string When { get; init; } = string.Empty;
        public string ShopName { get; init; } = string.Empty;
        public string Barber { get; init; } = string.Empty;
        public string Services { get; init; } = string.Empty;
        public string Total { get; init; } = string.Empty;
        public string BookingId { get; init; } = string.Empty;
        public string RebookUrl { get; init; } = string.Empty;
        public string ManageUrl { get; init; } = string.Empty;
        public string ReviewUrl { get; init; } = string.Empty;
        public string ReviewLine { get; init; } = string.Empty;
        public string UnsubscribeUrl { get; init; } = string.Empty;
    }

    public static class EmailTemplateRenderer
    {
        public static string Render(string? template, string notificationType, EmailTemplateContext context)
        {
            var source = string.IsNullOrWhiteSpace(template)
                ? EmailTemplateDefaults.GetDefaultBody(notificationType)
                : template;

            return ApplyPlaceholders(source, context);
        }

        public static string RenderSubject(string? template, string notificationType, EmailTemplateContext context)
        {
            var source = string.IsNullOrWhiteSpace(template)
                ? EmailTemplateDefaults.GetDefaultSubject(notificationType)
                : template;

            return ApplyPlaceholders(source, context);
        }

        private static string ApplyPlaceholders(string template, EmailTemplateContext context) =>
            template
                .Replace("{clientName}", context.ClientName)
                .Replace("{when}", context.When)
                .Replace("{shopName}", context.ShopName)
                .Replace("{barber}", context.Barber)
                .Replace("{services}", context.Services)
                .Replace("{total}", context.Total)
                .Replace("{bookingId}", context.BookingId)
                .Replace("{rebookUrl}", context.RebookUrl)
                .Replace("{manageUrl}", context.ManageUrl)
                .Replace("{reviewUrl}", context.ReviewUrl)
                .Replace("{reviewLine}", context.ReviewLine)
                .Replace("{unsubscribeUrl}", context.UnsubscribeUrl);
    }
}
