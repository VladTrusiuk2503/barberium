using server.Utils;
using Xunit;

namespace server.Tests;

public class ImportValueParserTests
{
    [Theory]
    [InlineData("+12125551001", "+1 (212) 555-1001")]
    [InlineData("(212) 555-1001", "(212) 555-1001")]
    [InlineData("1.2125551001E+10", "+1 (212) 555-1001")]
    [InlineData("12125551001.0", "+1 (212) 555-1001")]
    [InlineData("'2125551001", "(212) 555-1001")]
    public void NormalizePhoneForImport_HandlesCommonCsvFormats(string raw, string expected)
    {
        Assert.Equal(expected, ImportValueParser.NormalizePhoneForImport(raw));
    }

    [Theory]
    [InlineData("35.00", 35.00)]
    [InlineData("$35.00", 35.00)]
    [InlineData("35,00", 35.00)]
    [InlineData("1,234.56", 1234.56)]
    [InlineData("50 USD", 50)]
    public void TryParsePrice_HandlesCommonFormats(string raw, decimal expected)
    {
        Assert.True(ImportValueParser.TryParsePrice(raw, out var price));
        Assert.Equal(expected, price);
    }
}
