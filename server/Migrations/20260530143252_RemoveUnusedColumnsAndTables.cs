using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class RemoveUnusedColumnsAndTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SimpleLocations");

            migrationBuilder.DropTable(
                name: "WorkingTimeSlots");

            migrationBuilder.DropIndex(
                name: "IX_StripeSettings_StripeAccountId",
                table: "StripeSettings");

            migrationBuilder.DropColumn(
                name: "Currency",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PaddleCheckoutId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PaddleMetadata",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "StripeAccountId",
                table: "StripeSettings");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "PromoCodes");

            migrationBuilder.DropColumn(
                name: "TimesUsed",
                table: "Discounts");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Currency",
                table: "Users",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "USD");

            migrationBuilder.AddColumn<string>(
                name: "PaddleCheckoutId",
                table: "Users",
                type: "character varying(255)",
                maxLength: 255,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaddleMetadata",
                table: "Users",
                type: "jsonb",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StripeAccountId",
                table: "StripeSettings",
                type: "character varying(255)",
                maxLength: 255,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Description",
                table: "PromoCodes",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "TimesUsed",
                table: "Discounts",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "SimpleLocations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Address = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    IsCurrent = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Slug = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValue: "")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SimpleLocations", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WorkingTimeSlots",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    EndTime = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false, defaultValue: "18:00"),
                    StartTime = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false, defaultValue: "09:00"),
                    WorkingDayId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkingTimeSlots", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_StripeSettings_StripeAccountId",
                table: "StripeSettings",
                column: "StripeAccountId");
        }
    }
}
