using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class AddVonageTollFreeRegistration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TenDlcRegistrations_LocationSettings_LocationId",
                table: "TenDlcRegistrations");

            migrationBuilder.DropColumn(
                name: "TwilioSid",
                table: "SmsLogs");

            migrationBuilder.RenameColumn(
                name: "TwilioCampaignId",
                table: "TenDlcRegistrations",
                newName: "PlivoProfileUuid");

            migrationBuilder.RenameColumn(
                name: "TwilioBrandId",
                table: "TenDlcRegistrations",
                newName: "PlivoLinkedNumber");

            migrationBuilder.AlterColumn<int>(
                name: "LocationId",
                table: "TenDlcRegistrations",
                type: "integer",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "integer");

            migrationBuilder.AddColumn<string>(
                name: "PlivoBrandId",
                table: "TenDlcRegistrations",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PlivoCampaignId",
                table: "TenDlcRegistrations",
                type: "text",
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Status",
                table: "SmsLogs",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<string>(
                name: "MessageType",
                table: "SmsLogs",
                type: "character varying(50)",
                maxLength: 50,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<string>(
                name: "ErrorMessage",
                table: "SmsLogs",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            migrationBuilder.AlterColumn<DateTime>(
                name: "CreatedAt",
                table: "SmsLogs",
                type: "timestamp without time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP",
                oldClrType: typeof(DateTime),
                oldType: "timestamp without time zone");

            migrationBuilder.AlterColumn<string>(
                name: "ClientPhoneNumber",
                table: "SmsLogs",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "",
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ErrorCode",
                table: "SmsLogs",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FromNumber",
                table: "SmsLogs",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "Segments",
                table: "SmsLogs",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "SmsCount",
                table: "SmsLogs",
                type: "integer",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<string>(
                name: "VonageMessageId",
                table: "SmsLogs",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VonageFromNumber",
                table: "LocationSettings",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AlterColumn<DateTime>(
                name: "OptOutDate",
                table: "ClientOptOuts",
                type: "timestamp without time zone",
                nullable: true,
                defaultValueSql: "CURRENT_TIMESTAMP",
                oldClrType: typeof(DateTime),
                oldType: "timestamp without time zone",
                oldDefaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AddColumn<DateTime>(
                name: "LastUpdated",
                table: "ClientOptOuts",
                type: "timestamp without time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AddColumn<string>(
                name: "OptOutReason",
                table: "ClientOptOuts",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "USER_REQUEST");

            migrationBuilder.AddColumn<string>(
                name: "PhoneNumber",
                table: "ClientOptOuts",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "ClientBrands",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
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
                    Vertical = table.Column<string>(type: "text", nullable: false),
                    VonageBrandId = table.Column<string>(type: "text", nullable: true),
                    VonageCampaignId = table.Column<string>(type: "text", nullable: true),
                    LinkedPhoneNumber = table.Column<string>(type: "text", nullable: true),
                    RegistrationStatus = table.Column<string>(type: "text", nullable: false),
                    RejectionReason = table.Column<string>(type: "text", nullable: true),
                    OptInMethod = table.Column<string>(type: "text", nullable: true),
                    OptInScreenshotUrl = table.Column<string>(type: "text", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    RegisteredAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true)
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

            migrationBuilder.CreateIndex(
                name: "IX_ClientBrands_UserId",
                table: "ClientBrands",
                column: "UserId");

            migrationBuilder.AddForeignKey(
                name: "FK_TenDlcRegistrations_LocationSettings_LocationId",
                table: "TenDlcRegistrations",
                column: "LocationId",
                principalTable: "LocationSettings",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_TenDlcRegistrations_LocationSettings_LocationId",
                table: "TenDlcRegistrations");

            migrationBuilder.DropTable(
                name: "ClientBrands");

            migrationBuilder.DropColumn(
                name: "PlivoBrandId",
                table: "TenDlcRegistrations");

            migrationBuilder.DropColumn(
                name: "PlivoCampaignId",
                table: "TenDlcRegistrations");

            migrationBuilder.DropColumn(
                name: "ErrorCode",
                table: "SmsLogs");

            migrationBuilder.DropColumn(
                name: "FromNumber",
                table: "SmsLogs");

            migrationBuilder.DropColumn(
                name: "Segments",
                table: "SmsLogs");

            migrationBuilder.DropColumn(
                name: "SmsCount",
                table: "SmsLogs");

            migrationBuilder.DropColumn(
                name: "VonageMessageId",
                table: "SmsLogs");

            migrationBuilder.DropColumn(
                name: "VonageFromNumber",
                table: "LocationSettings");

            migrationBuilder.DropColumn(
                name: "LastUpdated",
                table: "ClientOptOuts");

            migrationBuilder.DropColumn(
                name: "OptOutReason",
                table: "ClientOptOuts");

            migrationBuilder.DropColumn(
                name: "PhoneNumber",
                table: "ClientOptOuts");

            migrationBuilder.RenameColumn(
                name: "PlivoProfileUuid",
                table: "TenDlcRegistrations",
                newName: "TwilioCampaignId");

            migrationBuilder.RenameColumn(
                name: "PlivoLinkedNumber",
                table: "TenDlcRegistrations",
                newName: "TwilioBrandId");

            migrationBuilder.AlterColumn<int>(
                name: "LocationId",
                table: "TenDlcRegistrations",
                type: "integer",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Status",
                table: "SmsLogs",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(20)",
                oldMaxLength: 20);

            migrationBuilder.AlterColumn<string>(
                name: "MessageType",
                table: "SmsLogs",
                type: "text",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(50)",
                oldMaxLength: 50);

            migrationBuilder.AlterColumn<string>(
                name: "ErrorMessage",
                table: "SmsLogs",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.AlterColumn<DateTime>(
                name: "CreatedAt",
                table: "SmsLogs",
                type: "timestamp without time zone",
                nullable: false,
                oldClrType: typeof(DateTime),
                oldType: "timestamp without time zone",
                oldDefaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AlterColumn<string>(
                name: "ClientPhoneNumber",
                table: "SmsLogs",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(20)",
                oldMaxLength: 20);

            migrationBuilder.AddColumn<string>(
                name: "TwilioSid",
                table: "SmsLogs",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AlterColumn<DateTime>(
                name: "OptOutDate",
                table: "ClientOptOuts",
                type: "timestamp without time zone",
                nullable: false,
                defaultValueSql: "CURRENT_TIMESTAMP",
                oldClrType: typeof(DateTime),
                oldType: "timestamp without time zone",
                oldNullable: true,
                oldDefaultValueSql: "CURRENT_TIMESTAMP");

            migrationBuilder.AddForeignKey(
                name: "FK_TenDlcRegistrations_LocationSettings_LocationId",
                table: "TenDlcRegistrations",
                column: "LocationId",
                principalTable: "LocationSettings",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}