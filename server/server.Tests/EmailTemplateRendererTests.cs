using server.Services;
using Xunit;

namespace server.Tests;

public class EmailTemplateRendererTests
{
    private static EmailTemplateContext SampleContext(bool withReview = true) => new()
    {
        ClientName = "Jane Doe",
        When = "Mon, Jun 9 · 2:00 PM",
        ShopName = "Vivien Studio",
        Barber = "Alex",
        Services = "Haircut, Beard trim",
        Total = "$50.00",
        BookingId = "42",
        RebookUrl = "https://example.com/rebook",
        ManageUrl = "https://example.com/manage",
        ReviewUrl = withReview ? "https://g.page/review" : string.Empty,
        ReviewLine = withReview ? "\nLeave a review: https://g.page/review" : string.Empty,
        UnsubscribeUrl = "https://example.com/unsubscribe",
    };

    [Theory]
    [InlineData("Creation")]
    [InlineData("Cancellation")]
    [InlineData("Reminder")]
    [InlineData("Completion")]
    public void Render_DefaultBody_SubstitutesPlaceholders(string notificationType)
    {
        var context = SampleContext();
        var body = EmailTemplateRenderer.Render(null, notificationType, context);

        Assert.Contains("Jane Doe", body);
        Assert.Contains("Vivien Studio", body);
        Assert.Contains("https://example.com/unsubscribe", body);
        Assert.DoesNotContain("{clientName}", body);
        Assert.DoesNotContain("{shopName}", body);
    }

    [Theory]
    [InlineData("Creation", "Confirmed")]
    [InlineData("Cancellation", "Cancelled")]
    [InlineData("Reminder", "Reminder")]
    [InlineData("Completion", "Thanks")]
    public void RenderSubject_DefaultTemplate_ContainsExpectedLabel(string notificationType, string expectedFragment)
    {
        var context = SampleContext();
        var subject = EmailTemplateRenderer.RenderSubject(null, notificationType, context);

        Assert.Contains(expectedFragment, subject);
        Assert.Contains("Vivien Studio", subject);
    }

    [Fact]
    public void Render_CustomTemplate_OverridesDefault()
    {
        var context = SampleContext();
        const string custom = "Hello {clientName}, see you {when} at {shopName}";

        var body = EmailTemplateRenderer.Render(custom, "Creation", context);

        Assert.Equal("Hello Jane Doe, see you Mon, Jun 9 · 2:00 PM at Vivien Studio", body);
    }

    [Fact]
    public void Render_Completion_WithReviewLine_IncludesReviewUrl()
    {
        var context = SampleContext(withReview: true);
        var body = EmailTemplateRenderer.Render(null, "Completion", context);

        Assert.Contains("https://g.page/review", body);
    }

    [Fact]
    public void Render_Completion_WithoutReviewLine_OmitsReviewUrl()
    {
        var context = SampleContext(withReview: false);
        var body = EmailTemplateRenderer.Render(null, "Completion", context);

        Assert.DoesNotContain("g.page", body);
        Assert.Contains("Jane Doe", body);
    }
}
