using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class AddMasterTimeBlocks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_MasterPushSubscriptions_MasterId",
                table: "MasterPushSubscriptions");

            migrationBuilder.CreateTable(
                name: "MasterTimeBlocks",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    MasterId = table.Column<int>(type: "integer", nullable: false),
                    LocationId = table.Column<Guid>(type: "uuid", nullable: false),
                    StartTime = table.Column<DateTime>(type: "timestamp", nullable: false),
                    EndTime = table.Column<DateTime>(type: "timestamp", nullable: false),
                    Reason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MasterTimeBlocks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MasterTimeBlocks_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MasterTimeBlocks_Masters_MasterId",
                        column: x => x.MasterId,
                        principalTable: "Masters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MasterPushSubscriptions_MasterId_Endpoint",
                table: "MasterPushSubscriptions",
                columns: new[] { "MasterId", "Endpoint" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MasterTimeBlocks_LocationId",
                table: "MasterTimeBlocks",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_MasterTimeBlocks_Master_Range",
                table: "MasterTimeBlocks",
                columns: new[] { "MasterId", "StartTime", "EndTime" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MasterTimeBlocks");

            migrationBuilder.DropIndex(
                name: "IX_MasterPushSubscriptions_MasterId_Endpoint",
                table: "MasterPushSubscriptions");

            migrationBuilder.CreateIndex(
                name: "IX_MasterPushSubscriptions_MasterId",
                table: "MasterPushSubscriptions",
                column: "MasterId");
        }
    }
}
