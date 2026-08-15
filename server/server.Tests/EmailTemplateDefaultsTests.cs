using server.Services;
using Xunit;

namespace server.Tests;

public class EmailTemplateDefaultsTests
{
    [Fact]
    public void ValidNotificationTypes_ContainsExactlyFourIds()
    {
        Assert.Equal(4, EmailTemplateDefaults.ValidNotificationTypes.Length);
        Assert.Contains("Creation", EmailTemplateDefaults.ValidNotificationTypes);
        Assert.Contains("Cancellation", EmailTemplateDefaults.ValidNotificationTypes);
        Assert.Contains("Reminder", EmailTemplateDefaults.ValidNotificationTypes);
        Assert.Contains("Completion", EmailTemplateDefaults.ValidNotificationTypes);
    }

    [Theory]
    [InlineData("Creation")]
    [InlineData("Cancellation")]
    [InlineData("Reminder")]
    [InlineData("Completion")]
    public void GetDefaultSubject_ReturnsNonEmptyForAllTypes(string notificationType)
    {
        var subject = EmailTemplateDefaults.GetDefaultSubject(notificationType);
        Assert.False(string.IsNullOrWhiteSpace(subject));
    }

    [Theory]
    [InlineData("Creation")]
    [InlineData("Cancellation")]
    [InlineData("Reminder")]
    [InlineData("Completion")]
    public void GetDefaultBody_ReturnsNonEmptyForAllTypes(string notificationType)
    {
        var body = EmailTemplateDefaults.GetDefaultBody(notificationType);
        Assert.False(string.IsNullOrWhiteSpace(body));
    }

    [Theory]
    [InlineData("Creation", 4)]
    [InlineData("Cancellation", 1)]
    [InlineData("Reminder", 1)]
    [InlineData("Completion", 2)]
    public void GetPlaceholders_IncludesTypeSpecificKeys(string notificationType, int typeSpecificCount)
    {
        var placeholders = EmailTemplateDefaults.GetPlaceholders(notificationType);
        Assert.True(placeholders.Count >= 4 + typeSpecificCount);
        Assert.Contains(placeholders, p => p.Key == "clientName");
        Assert.Contains(placeholders, p => p.Key == "unsubscribeUrl");
    }
}
