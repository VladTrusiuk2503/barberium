using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class AddBookingButtonColor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Users_BookingSlug",
                table: "Users");

            migrationBuilder.AddColumn<string>(
                name: "BookingButtonColor",
                table: "Users",
                type: "character varying(7)",
                maxLength: 7,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BookingButtonColor",
                table: "Users");

            migrationBuilder.CreateIndex(
                name: "IX_Users_BookingSlug",
                table: "Users",
                column: "BookingSlug",
                unique: true,
                filter: "\"BookingSlug\" IS NOT NULL AND \"BookingSlug\" <> ''");
        }
    }
}
