using server.Utils;
using Xunit;

namespace server.Tests;

public class PhoneNumberHelperTests
{
    [Theory]
    [InlineData("NP:a1b2c3d4e5f6", true)]
    [InlineData("(000) 000-0005", true)]
    [InlineData("0000000005", true)]
    [InlineData("+1 (212) 555-1001", false)]
    [InlineData("", false)]
    public void IsImportNoPhonePlaceholder_DetectsSentinelValues(string phone, bool expected)
    {
        Assert.Equal(expected, PhoneNumberHelper.IsImportNoPhonePlaceholder(phone));
    }

    [Fact]
    public void CreateImportNoPhonePlaceholder_ReturnsUniqueNpPrefixedValue()
    {
        var first = PhoneNumberHelper.CreateImportNoPhonePlaceholder();
        var second = PhoneNumberHelper.CreateImportNoPhonePlaceholder();

        Assert.StartsWith(PhoneNumberHelper.ImportNoPhonePrefix, first);
        Assert.StartsWith(PhoneNumberHelper.ImportNoPhonePrefix, second);
        Assert.NotEqual(first, second);
        Assert.True(PhoneNumberHelper.IsImportNoPhonePlaceholder(first));
    }

    [Fact]
    public void NormalizeForStorage_PreservesImportPlaceholder()
    {
        var placeholder = PhoneNumberHelper.CreateImportNoPhonePlaceholder();

        Assert.Equal(placeholder, PhoneNumberHelper.NormalizeForStorage(placeholder));
    }
}
