using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class AddVonageTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "TollFreeRegistrations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: true),
                    PhoneNumber = table.Column<string>(type: "text", nullable: false),
                    RegistrationId = table.Column<string>(type: "text", nullable: false),
                    RegistrationStatus = table.Column<string>(type: "text", nullable: false),
                    BusinessName = table.Column<string>(type: "text", nullable: false),
                    DoingBusinessAs = table.Column<string>(type: "text", nullable: false),
                    BusinessAddress = table.Column<string>(type: "text", nullable: false),
                    BusinessCity = table.Column<string>(type: "text", nullable: false),
                    BusinessState = table.Column<string>(type: "text", nullable: false),
                    BusinessZipCode = table.Column<string>(type: "text", nullable: false),
                    BusinessCountry = table.Column<string>(type: "text", nullable: false),
                    BusinessPhone = table.Column<string>(type: "text", nullable: false),
                    BusinessEmail = table.Column<string>(type: "text", nullable: false),
                    Website = table.Column<string>(type: "text", nullable: false),
                    EntityType = table.Column<string>(type: "text", nullable: false),
                    TaxIdentifierType = table.Column<string>(type: "text", nullable: false),
                    TaxIdentifierNumber = table.Column<string>(type: "text", nullable: false),
                    TaxIdentifierIssuingCountry = table.Column<string>(type: "text", nullable: false),
                    UseCaseCategory = table.Column<string>(type: "text", nullable: false),
                    UseCaseDescription = table.Column<string>(type: "text", nullable: false),
                    MessageSample = table.Column<string>(type: "text", nullable: false),
                    OptInMethod = table.Column<string>(type: "text", nullable: false),
                    OptInScreenshotUrl = table.Column<string>(type: "text", nullable: true),
                    OptInConfirmationMessage = table.Column<string>(type: "text", nullable: true),
                    HelpConfirmationMessage = table.Column<string>(type: "text", nullable: true),
                    HasAgeGatedContent = table.Column<bool>(type: "boolean", nullable: false),
                    CampaignVerifyToken = table.Column<string>(type: "text", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    RegisteredAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    RejectionReason = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TollFreeRegistrations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TollFreeRegistrations_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_TollFreeRegistrations_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TollFreeRegistrations_LocationId",
                table: "TollFreeRegistrations",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_TollFreeRegistrations_UserId",
                table: "TollFreeRegistrations",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TollFreeRegistrations");
        }
    }
}
