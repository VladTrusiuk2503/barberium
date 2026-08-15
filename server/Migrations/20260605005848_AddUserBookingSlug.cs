using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class AddUserBookingSlug : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BookingSlug",
                table: "Users",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE "Users" u
                SET "BookingSlug" = sub."Slug"
                FROM (
                    SELECT DISTINCT ON (l."OwnerId") l."OwnerId", l."Slug"
                    FROM "LocationSettings" l
                    WHERE l."OwnerId" IS NOT NULL
                      AND l."Slug" IS NOT NULL
                      AND l."Slug" <> ''
                    ORDER BY l."OwnerId", l."Id"
                ) sub
                WHERE u."Id" = sub."OwnerId"
                  AND (u."BookingSlug" IS NULL OR u."BookingSlug" = '');
                """);

            migrationBuilder.CreateIndex(
                name: "IX_Users_BookingSlug",
                table: "Users",
                column: "BookingSlug",
                unique: true,
                filter: "\"BookingSlug\" IS NOT NULL AND \"BookingSlug\" <> ''");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Users_BookingSlug",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "BookingSlug",
                table: "Users");
        }
    }
}
