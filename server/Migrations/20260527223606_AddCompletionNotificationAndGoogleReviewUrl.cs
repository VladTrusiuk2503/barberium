using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class AddCompletionNotificationAndGoogleReviewUrl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_NotificationSetting_Id",
                table: "NotificationSettings");

            migrationBuilder.AddColumn<string>(
                name: "GoogleReviewUrl",
                table: "LocationSettings",
                type: "text",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_NotificationSetting_Id",
                table: "NotificationSettings",
                sql: "\"Id\" IN ('Creation', 'Cancellation', 'Reminder', 'Completion')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_NotificationSetting_Id",
                table: "NotificationSettings");

            migrationBuilder.DropColumn(
                name: "GoogleReviewUrl",
                table: "LocationSettings");

            migrationBuilder.AddCheckConstraint(
                name: "CK_NotificationSetting_Id",
                table: "NotificationSettings",
                sql: "\"Id\" IN ('Creation', 'Cancellation', 'Reminder')");
        }
    }
}
