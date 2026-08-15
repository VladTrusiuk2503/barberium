using server.Utils;
using Xunit;

namespace server.Tests;

public class ImportMappingHelperTests
{
    private static readonly (string Key, string? Value)[] Fields =
    [
        ("clientName", null),
        ("clientPhone", null),
        ("serviceName", null),
        ("masterName", null),
        ("bookingDateTime", null),
        ("status", null),
        ("totalPrice", null),
    ];

    private static readonly Dictionary<string, string[]> Aliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["clientName"] = ["client name", "name"],
        ["clientPhone"] = ["phone", "client phone"],
        ["serviceName"] = ["service name", "service"],
        ["masterName"] = ["master name", "master"],
        ["bookingDateTime"] = ["booking date/time", "date"],
        ["status"] = ["status"],
        ["totalPrice"] = ["total price", "service price", "price"],
    };

    [Fact]
    public void MergeMapping_FillsMissingOptionalFieldsFromSuggestion()
    {
        var columns = new List<string>
        {
            "Client Name", "Phone", "Service Name", "Master Name", "Booking Date/Time", "Status", "Total Price",
        };

        var partial = new Dictionary<string, string?>
        {
            ["clientName"] = "Client Name",
            ["serviceName"] = "Service Name",
            ["masterName"] = "Master Name",
            ["bookingDateTime"] = "Booking Date/Time",
        };

        var merged = ImportMappingHelper.MergeMapping(Fields, Aliases, columns, partial);

        Assert.Equal("Phone", merged["clientPhone"]);
        Assert.Equal("Total Price", merged["totalPrice"]);
        Assert.Equal("Status", merged["status"]);
    }

    [Fact]
    public void SuggestMapping_PrefersTotalPriceOverPriceColumn()
    {
        var columns = new List<string> { "Price", "Total Price", "Client Name" };
        var mapping = ImportMappingHelper.SuggestMapping(Fields, Aliases, columns);

        Assert.Equal("Total Price", mapping["totalPrice"]);
    }
}
