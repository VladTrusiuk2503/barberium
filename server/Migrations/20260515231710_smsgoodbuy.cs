using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class smsgoodbuy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ClientBrands");

            migrationBuilder.DropTable(
                name: "ClientOptOuts");

            migrationBuilder.DropTable(
                name: "SmsLogs");

            migrationBuilder.DropTable(
                name: "SmsTransactions");

            migrationBuilder.DropTable(
                name: "TenDlcRegistrations");

            migrationBuilder.DropTable(
                name: "TollFreeRegistrations");

            migrationBuilder.DropIndex(
                name: "idx_users_sms_balance",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "idx_users_sms_balance_status",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "SmsBalance",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "SmsBonusTotal",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "SmsPurchasedTotal",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "SmsUsedTotal",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PrivacyPolicyUrl",
                table: "LocationSettings");

            migrationBuilder.DropColumn(
                name: "TermsUrl",
                table: "LocationSettings");

            migrationBuilder.DropColumn(
                name: "VonageFromNumber",
                table: "LocationSettings");

            migrationBuilder.RenameColumn(
                name: "IsSmsEnabled",
                table: "NotificationSettings",
                newName: "IsEmailEnabled");

            migrationBuilder.AddColumn<string>(
                name: "Email",
                table: "Clients",
                type: "character varying(255)",
                maxLength: 255,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ClientEmailOptOut",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ClientId = table.Column<int>(type: "integer", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    Email = table.Column<string>(type: "text", nullable: false),
                    IsOptedOut = table.Column<bool>(type: "boolean", nullable: false),
                    OptOutDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    OptInDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    LastUpdated = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    NotificationSettingId = table.Column<string>(type: "character varying(50)", nullable: true),
                    NotificationSettingLocationId = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientEmailOptOut", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClientEmailOptOut_NotificationSettings_NotificationSettingI~",
                        columns: x => new { x.NotificationSettingId, x.NotificationSettingLocationId },
                        principalTable: "NotificationSettings",
                        principalColumns: new[] { "Id", "LocationId" });
                });

            migrationBuilder.CreateTable(
                name: "EmailLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    MessageId = table.Column<string>(type: "text", nullable: false),
                    ToEmail = table.Column<string>(type: "text", nullable: false),
                    Subject = table.Column<string>(type: "text", nullable: false),
                    NotificationType = table.Column<string>(type: "text", nullable: false),
                    ClientId = table.Column<int>(type: "integer", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    SentAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    ErrorMessage = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EmailLogs", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ClientEmailOptOut_NotificationSettingId_NotificationSetting~",
                table: "ClientEmailOptOut",
                columns: new[] { "NotificationSettingId", "NotificationSettingLocationId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ClientEmailOptOut");

            migrationBuilder.DropTable(
                name: "EmailLogs");

            migrationBuilder.DropColumn(
                name: "Email",
                table: "Clients");

            migrationBuilder.RenameColumn(
                name: "IsEmailEnabled",
                table: "NotificationSettings",
                newName: "IsSmsEnabled");

            migrationBuilder.AddColumn<int>(
                name: "SmsBalance",
                table: "Users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "SmsBonusTotal",
                table: "Users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "SmsPurchasedTotal",
                table: "Users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "SmsUsedTotal",
                table: "Users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "PrivacyPolicyUrl",
                table: "LocationSettings",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TermsUrl",
                table: "LocationSettings",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VonageFromNumber",
                table: "LocationSettings",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ClientBrands",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    BusinessAddress = table.Column<string>(type: "text", nullable: false),
                    BusinessCity = table.Column<string>(type: "text", nullable: false),
                    BusinessCountry = table.Column<string>(type: "text", nullable: false),
                    BusinessEmail = table.Column<string>(type: "text", nullable: false),
                    BusinessName = table.Column<string>(type: "text", nullable: false),
                    BusinessPhone = table.Column<string>(type: "text", nullable: false),
                    BusinessState = table.Column<string>(type: "text", nullable: false),
                    BusinessZipCode = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    DoingBusinessAs = table.Column<string>(type: "text", nullable: false),
                    LinkedPhoneNumber = table.Column<string>(type: "text", nullable: true),
                    OptInMethod = table.Column<string>(type: "text", nullable: true),
                    OptInScreenshotUrl = table.Column<string>(type: "text", nullable: true),
                    RegisteredAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    RegistrationStatus = table.Column<string>(type: "text", nullable: false),
                    RejectionReason = table.Column<string>(type: "text", nullable: true),
                    Vertical = table.Column<string>(type: "text", nullable: false),
                    VonageBrandId = table.Column<string>(type: "text", nullable: true),
                    VonageCampaignId = table.Column<string>(type: "text", nullable: true),
                    Website = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientBrands", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClientBrands_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ClientOptOuts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ClientId = table.Column<int>(type: "integer", nullable: false),
                    IsOptedOut = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    LastUpdated = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    NotificationSettingId = table.Column<string>(type: "character varying(50)", nullable: true),
                    NotificationSettingLocationId = table.Column<int>(type: "integer", nullable: true),
                    OptInDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    OptOutDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true, defaultValueSql: "CURRENT_TIMESTAMP"),
                    OptOutReason = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValue: "USER_REQUEST"),
                    PhoneNumber = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientOptOuts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClientOptOuts_Clients_ClientId",
                        column: x => x.ClientId,
                        principalTable: "Clients",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ClientOptOuts_NotificationSettings_NotificationSettingId_No~",
                        columns: x => new { x.NotificationSettingId, x.NotificationSettingLocationId },
                        principalTable: "NotificationSettings",
                        principalColumns: new[] { "Id", "LocationId" });
                });

            migrationBuilder.CreateTable(
                name: "SmsLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClientId = table.Column<int>(type: "integer", nullable: true),
                    ClientPhoneNumber = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
                    DeliveredAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    ErrorCode = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    ErrorMessage = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    FromNumber = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    MessageBody = table.Column<string>(type: "text", nullable: false),
                    MessageType = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    Segments = table.Column<int>(type: "integer", nullable: false, defaultValue: 1),
                    SmsCount = table.Column<int>(type: "integer", nullable: false, defaultValue: 1),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    VonageMessageId = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SmsLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SmsLogs_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "SmsTransactions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Amount = table.Column<decimal>(type: "numeric(10,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
                    Currency = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false, defaultValue: "USD"),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    Metadata = table.Column<string>(type: "text", nullable: true),
                    PaddlePriceId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaddleProductId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaddleTransactionId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    SmsCount = table.Column<int>(type: "integer", nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Type = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SmsTransactions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SmsTransactions_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TenDlcRegistrations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    LocationId = table.Column<int>(type: "integer", nullable: true),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    BusinessAddress = table.Column<string>(type: "text", nullable: false),
                    BusinessCity = table.Column<string>(type: "text", nullable: false),
                    BusinessCountry = table.Column<string>(type: "text", nullable: false),
                    BusinessEin = table.Column<string>(type: "text", nullable: false),
                    BusinessEmail = table.Column<string>(type: "text", nullable: false),
                    BusinessName = table.Column<string>(type: "text", nullable: false),
                    BusinessPhone = table.Column<string>(type: "text", nullable: false),
                    BusinessState = table.Column<string>(type: "text", nullable: false),
                    BusinessVertical = table.Column<string>(type: "text", nullable: false),
                    BusinessZipCode = table.Column<string>(type: "text", nullable: false),
                    CampaignDescription = table.Column<string>(type: "text", nullable: false),
                    CampaignName = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    MessageFlow = table.Column<string>(type: "text", nullable: false),
                    MessageSample = table.Column<string>(type: "text", nullable: false),
                    PlivoBrandId = table.Column<string>(type: "text", nullable: true),
                    PlivoCampaignId = table.Column<string>(type: "text", nullable: true),
                    PlivoLinkedNumber = table.Column<string>(type: "text", nullable: true),
                    PlivoProfileUuid = table.Column<string>(type: "text", nullable: true),
                    RegisteredAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    RejectionReason = table.Column<string>(type: "text", nullable: true),
                    Status = table.Column<string>(type: "text", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TenDlcRegistrations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TenDlcRegistrations_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_TenDlcRegistrations_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "TollFreeRegistrations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    LocationId = table.Column<int>(type: "integer", nullable: true),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    BusinessAddress = table.Column<string>(type: "text", nullable: false),
                    BusinessCity = table.Column<string>(type: "text", nullable: false),
                    BusinessCountry = table.Column<string>(type: "text", nullable: false),
                    BusinessEmail = table.Column<string>(type: "text", nullable: false),
                    BusinessName = table.Column<string>(type: "text", nullable: false),
                    BusinessPhone = table.Column<string>(type: "text", nullable: false),
                    BusinessState = table.Column<string>(type: "text", nullable: false),
                    BusinessZipCode = table.Column<string>(type: "text", nullable: false),
                    CampaignVerifyToken = table.Column<string>(type: "text", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    DoingBusinessAs = table.Column<string>(type: "text", nullable: false),
                    EntityType = table.Column<string>(type: "text", nullable: false),
                    HasAgeGatedContent = table.Column<bool>(type: "boolean", nullable: false),
                    HelpConfirmationMessage = table.Column<string>(type: "text", nullable: true),
                    MessageSample = table.Column<string>(type: "text", nullable: false),
                    OptInConfirmationMessage = table.Column<string>(type: "text", nullable: true),
                    OptInMethod = table.Column<string>(type: "text", nullable: false),
                    OptInScreenshotUrl = table.Column<string>(type: "text", nullable: true),
                    PhoneNumber = table.Column<string>(type: "text", nullable: false),
                    RegisteredAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    RegistrationId = table.Column<string>(type: "text", nullable: false),
                    RegistrationStatus = table.Column<string>(type: "text", nullable: false),
                    RejectionReason = table.Column<string>(type: "text", nullable: true),
                    TaxIdentifierIssuingCountry = table.Column<string>(type: "text", nullable: false),
                    TaxIdentifierNumber = table.Column<string>(type: "text", nullable: false),
                    TaxIdentifierType = table.Column<string>(type: "text", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    UseCaseCategory = table.Column<string>(type: "text", nullable: false),
                    UseCaseDescription = table.Column<string>(type: "text", nullable: false),
                    Website = table.Column<string>(type: "text", nullable: false)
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
                name: "idx_users_sms_balance",
                table: "Users",
                column: "SmsBalance");

            migrationBuilder.CreateIndex(
                name: "idx_users_sms_balance_status",
                table: "Users",
                columns: new[] { "SmsBalance", "SubscriptionStatus" });

            migrationBuilder.CreateIndex(
                name: "IX_ClientBrands_UserId",
                table: "ClientBrands",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_ClientOptOuts_ClientId_LocationId",
                table: "ClientOptOuts",
                columns: new[] { "ClientId", "LocationId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ClientOptOuts_NotificationSettingId_NotificationSettingLoca~",
                table: "ClientOptOuts",
                columns: new[] { "NotificationSettingId", "NotificationSettingLocationId" });

            migrationBuilder.CreateIndex(
                name: "IX_SmsLogs_UserId",
                table: "SmsLogs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_amount",
                table: "SmsTransactions",
                column: "Amount");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_created_at",
                table: "SmsTransactions",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_paddle_id",
                table: "SmsTransactions",
                column: "PaddleTransactionId");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_price_id",
                table: "SmsTransactions",
                column: "PaddlePriceId");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_price_user",
                table: "SmsTransactions",
                columns: new[] { "PaddlePriceId", "UserId" });

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_product_id",
                table: "SmsTransactions",
                column: "PaddleProductId");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_sms_count",
                table: "SmsTransactions",
                column: "SmsCount");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_status",
                table: "SmsTransactions",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_status_date",
                table: "SmsTransactions",
                columns: new[] { "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_type",
                table: "SmsTransactions",
                column: "Type");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_type_status_date",
                table: "SmsTransactions",
                columns: new[] { "Type", "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_user_id",
                table: "SmsTransactions",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_user_type_date",
                table: "SmsTransactions",
                columns: new[] { "UserId", "Type", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_sms_transactions_user_type_status",
                table: "SmsTransactions",
                columns: new[] { "UserId", "Type", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_TenDlcRegistrations_LocationId",
                table: "TenDlcRegistrations",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_TenDlcRegistrations_UserId",
                table: "TenDlcRegistrations",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_TollFreeRegistrations_LocationId",
                table: "TollFreeRegistrations",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_TollFreeRegistrations_UserId",
                table: "TollFreeRegistrations",
                column: "UserId");
        }
    }
}
