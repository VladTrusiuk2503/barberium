using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;
using server.Models;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class Initial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PromoCodes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Code = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    DiscountType = table.Column<string>(type: "text", nullable: false),
                    DiscountValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    MaxUses = table.Column<int>(type: "integer", nullable: true),
                    UsedCount = table.Column<int>(type: "integer", nullable: false),
                    ValidFrom = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    ValidUntil = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PromoCodes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SimpleLocations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Address = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    IsCurrent = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    Slug = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValue: "")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SimpleLocations", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    Username = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Email = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    LastActivityDate = table.Column<DateTime>(type: "timestamp", nullable: true),
                    LastLoginIp = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    LastUserAgent = table.Column<string>(type: "text", nullable: true),
                    PasswordHash = table.Column<string>(type: "text", nullable: false),
                    Role = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false, defaultValue: "Admin"),
                    RefreshToken = table.Column<string>(type: "text", nullable: true),
                    RefreshTokenExpiryTime = table.Column<DateTime>(type: "timestamp", nullable: true),
                    SmsBalance = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    SmsPurchasedTotal = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    SmsUsedTotal = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    SmsBonusTotal = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    Currency = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false, defaultValue: "USD"),
                    SubscriptionStatus = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false, defaultValue: "trial"),
                    TrialStartedAt = table.Column<DateTime>(type: "timestamp", nullable: true),
                    TrialEndDate = table.Column<DateTime>(type: "timestamp", nullable: false),
                    TrialExtended = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    TrialExtendedDays = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    PaddleSubscriptionId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaddleCustomerId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    FailedPaymentAttempts = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    LastPaymentAttempt = table.Column<DateTime>(type: "timestamp", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
                    PaddleCheckoutId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaddleStatus = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    SubscriptionStartedAt = table.Column<DateTime>(type: "timestamp", nullable: true),
                    SubscriptionEndsAt = table.Column<DateTime>(type: "timestamp", nullable: true),
                    NextBillingDate = table.Column<DateTime>(type: "timestamp", nullable: true),
                    PaddleMetadata = table.Column<string>(type: "jsonb", nullable: true),
                    SubscriptionCanceledAt = table.Column<DateTime>(type: "timestamp", nullable: true),
                    SubscriptionPausedAt = table.Column<DateTime>(type: "timestamp", nullable: true),
                    PasswordResetToken = table.Column<string>(type: "text", nullable: true),
                    PasswordResetTokenExpiry = table.Column<DateTime>(type: "timestamp without time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "WorkingTimeSlots",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    StartTime = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false, defaultValue: "09:00"),
                    EndTime = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false, defaultValue: "18:00"),
                    WorkingDayId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkingTimeSlots", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "LocationSettings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Address = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    LogoUrl = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    Status = table.Column<string>(type: "text", nullable: false, defaultValue: "Active"),
                    OwnerId = table.Column<Guid>(type: "uuid", nullable: true),
                    Slug = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValue: ""),
                    ApiKey = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    ApiKeyGeneratedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    TimeZone = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValue: "UTC"),
                    BufferTime = table.Column<int>(type: "integer", nullable: false, defaultValue: 10)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LocationSettings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LocationSettings_Users_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "PaymentLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    EventType = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Amount = table.Column<decimal>(type: "numeric(10,2)", nullable: true),
                    Currency = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false, defaultValue: "USD"),
                    Metadata = table.Column<string>(type: "jsonb", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PaymentLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PaymentLogs_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RefreshTokens",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Token = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ExpiryDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    IsRevoked = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RefreshTokens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RefreshTokens_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SmsTransactions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    SmsCount = table.Column<int>(type: "integer", nullable: false),
                    Amount = table.Column<decimal>(type: "numeric(10,2)", nullable: false),
                    Currency = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false, defaultValue: "USD"),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    PaddleTransactionId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaddlePriceId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaddleProductId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    Metadata = table.Column<string>(type: "text", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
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
                name: "Clients",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    FullName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PhoneNumber = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    BookingsCount = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    LastBookingDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    LocationId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Clients", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Clients_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DaySchedules",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Day = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    IsWorking = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    LocationSettingsId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DaySchedules", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DaySchedules_LocationSettings_LocationSettingsId",
                        column: x => x.LocationSettingsId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Discounts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    PromoCode = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    StartDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    EndDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    TimesUsed = table.Column<int>(type: "integer", nullable: false, defaultValue: 0),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    LocationId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Discounts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Discounts_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Masters",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    AvatarUrl = table.Column<string>(type: "text", nullable: true),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    QrIdentifier = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValueSql: "gen_random_uuid()"),
                    QrCodeUrl = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    RefreshToken = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    RefreshTokenExpiryTime = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    MagicLoginToken = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    MagicLoginTokenExpiry = table.Column<DateTime>(type: "timestamp without time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Masters", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Masters_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "NotificationSettings",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    IsSmsEnabled = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_NotificationSettings", x => new { x.Id, x.LocationId });
                    table.CheckConstraint("CK_NotificationSetting_Id", "\"Id\" IN ('Creation', 'Cancellation', 'Reminder')");
                    table.ForeignKey(
                        name: "FK_NotificationSettings_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Services",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Description = table.Column<string>(type: "text", nullable: false, defaultValue: ""),
                    Price = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    DurationMinutes = table.Column<int>(type: "integer", nullable: false),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true, defaultValueSql: "NOW()"),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    LocationId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Services", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Services_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "StripeSettings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.SerialColumn),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    PublishableKey = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    SecretKey = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    WebhookSecret = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    DepositAmount = table.Column<decimal>(type: "numeric(18,2)", nullable: false, defaultValue: 10.00m),
                    IsEnabled = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    IsTestMode = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "NOW() AT TIME ZONE 'UTC'"),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "NOW() AT TIME ZONE 'UTC'"),
                    StripeAccountId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    LastTestedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    LastTestSuccessful = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false),
                    LastTestErrorMessage = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StripeSettings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_StripeSettings_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "StripeWebhookEvents",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.SerialColumn),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    StripeEventId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    EventType = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    EventData = table.Column<string>(type: "text", nullable: false),
                    Status = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "NOW() AT TIME ZONE 'UTC'"),
                    ProcessedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    ErrorMessage = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StripeWebhookEvents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_StripeWebhookEvents_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "UserLocations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    IsDefault = table.Column<bool>(type: "boolean", nullable: false, defaultValue: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserLocations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_UserLocations_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_UserLocations_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TimeSlots",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    starttime = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false),
                    endtime = table.Column<string>(type: "character varying(5)", maxLength: 5, nullable: false),
                    DayScheduleId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TimeSlots", x => x.Id);
                    table.CheckConstraint("CK_TimeSlot_ValidTimeRange", "CAST(SUBSTRING(StartTime, 1, 2) AS INT) * 60 + CAST(SUBSTRING(StartTime, 4, 2) AS INT) < CAST(SUBSTRING(EndTime, 1, 2) AS INT) * 60 + CAST(SUBSTRING(EndTime, 4, 2) AS INT)");
                    table.ForeignKey(
                        name: "FK_TimeSlots_DaySchedules_DayScheduleId",
                        column: x => x.DayScheduleId,
                        principalTable: "DaySchedules",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PromotionDetails",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    DiscountId = table.Column<int>(type: "integer", nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PromoCode = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    ValueType = table.Column<int>(type: "integer", nullable: false),
                    Value = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    AppliesToAllServices = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    ApplicableServiceIdsJson = table.Column<string>(type: "text", nullable: false, defaultValue: "[]"),
                    StartDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    EndDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    LocationId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PromotionDetails", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PromotionDetails_Discounts_DiscountId",
                        column: x => x.DiscountId,
                        principalTable: "Discounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PromotionDetails_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Bookings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false, defaultValueSql: "gen_random_uuid()"),
                    ClientId = table.Column<int>(type: "integer", nullable: true),
                    StartTime = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    EndTime = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    MasterId = table.Column<int>(type: "integer", nullable: false),
                    TotalPrice = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    PromoCode = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    IsPaymentAuthorized = table.Column<bool>(type: "boolean", maxLength: 500, nullable: true, defaultValue: false),
                    StripePaymentIntentId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true, comment: "Stripe PaymentIntent ID для холдування коштів"),
                    StripePaymentMethodId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true, comment: "Stripe PaymentMethod ID прив'язаної карти"),
                    AuthorizedAmount = table.Column<decimal>(type: "numeric(18,2)", nullable: true, comment: "Сума заморожених коштів"),
                    PaymentAuthorizedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true, comment: "Дата авторизації платежу"),
                    PaymentCapturedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true, comment: "Дата списання коштів (штраф)"),
                    PaymentCancelledAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true, comment: "Дата скасування авторизації")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Bookings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Bookings_Clients_ClientId",
                        column: x => x.ClientId,
                        principalTable: "Clients",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Bookings_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Bookings_Masters_MasterId",
                        column: x => x.MasterId,
                        principalTable: "Masters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Holidays",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Date = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    MasterId = table.Column<int>(type: "integer", nullable: true),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    LocationId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Holidays", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Holidays_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Holidays_Masters_MasterId",
                        column: x => x.MasterId,
                        principalTable: "Masters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MasterServicePricing",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ServiceId = table.Column<int>(type: "integer", nullable: false),
                    CustomPrice = table.Column<decimal>(type: "numeric(10,2)", nullable: true),
                    MasterId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MasterServicePricing", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MasterServicePricing_Masters_MasterId",
                        column: x => x.MasterId,
                        principalTable: "Masters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "WorkingDays",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Day = table.Column<int>(type: "integer", nullable: false),
                    DayName = table.Column<string>(type: "text", nullable: true),
                    IsWorking = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    Slots = table.Column<List<WorkingTimeSlot>>(type: "jsonb", nullable: true),
                    MasterId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkingDays", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WorkingDays_Masters_MasterId",
                        column: x => x.MasterId,
                        principalTable: "Masters",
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
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    OptOutDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "CURRENT_TIMESTAMP"),
                    OptInDate = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    IsOptedOut = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    NotificationSettingId = table.Column<string>(type: "character varying(50)", nullable: true),
                    NotificationSettingLocationId = table.Column<int>(type: "integer", nullable: true)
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
                name: "ServiceDiscounts",
                columns: table => new
                {
                    ServiceId = table.Column<int>(type: "integer", nullable: false),
                    DiscountId = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true, defaultValueSql: "NOW()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ServiceDiscounts", x => new { x.ServiceId, x.DiscountId });
                    table.ForeignKey(
                        name: "FK_ServiceDiscounts_Discounts_DiscountId",
                        column: x => x.DiscountId,
                        principalTable: "Discounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ServiceDiscounts_Services_ServiceId",
                        column: x => x.ServiceId,
                        principalTable: "Services",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ServiceMasters",
                columns: table => new
                {
                    ServiceId = table.Column<int>(type: "integer", nullable: false),
                    MasterId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ServiceMasters", x => new { x.ServiceId, x.MasterId });
                    table.ForeignKey(
                        name: "FK_ServiceMasters_Masters_MasterId",
                        column: x => x.MasterId,
                        principalTable: "Masters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ServiceMasters_Services_ServiceId",
                        column: x => x.ServiceId,
                        principalTable: "Services",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "BookingServices",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.SerialColumn),
                    BookingId = table.Column<Guid>(type: "uuid", nullable: false),
                    ServiceId = table.Column<int>(type: "integer", nullable: false),
                    Price = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BookingServices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BookingServices_Bookings_BookingId",
                        column: x => x.BookingId,
                        principalTable: "Bookings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_BookingServices_Services_ServiceId",
                        column: x => x.ServiceId,
                        principalTable: "Services",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "StripePaymentIntents",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.SerialColumn),
                    BookingId = table.Column<Guid>(type: "uuid", nullable: false),
                    LocationId = table.Column<int>(type: "integer", nullable: false),
                    StripePaymentIntentId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    StripeCustomerId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    PaymentMethodId = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    Amount = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Currency = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false, defaultValue: "usd"),
                    Status = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    Type = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false, defaultValueSql: "NOW() AT TIME ZONE 'UTC'"),
                    CapturedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    CancelledAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    FailureReason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    ClientSecret = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StripePaymentIntents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_StripePaymentIntents_Bookings_BookingId",
                        column: x => x.BookingId,
                        principalTable: "Bookings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_StripePaymentIntents_LocationSettings_LocationId",
                        column: x => x.LocationId,
                        principalTable: "LocationSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_ClientId",
                table: "Bookings",
                column: "ClientId");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_EndTime",
                table: "Bookings",
                column: "EndTime");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_IsPaymentAuthorized",
                table: "Bookings",
                column: "IsPaymentAuthorized");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_LocationId",
                table: "Bookings",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_MasterId",
                table: "Bookings",
                column: "MasterId");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_PaymentAuthorizedAt",
                table: "Bookings",
                column: "PaymentAuthorizedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_StartTime",
                table: "Bookings",
                column: "StartTime");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_Status",
                table: "Bookings",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_Bookings_StripePaymentIntentId",
                table: "Bookings",
                column: "StripePaymentIntentId",
                unique: true,
                filter: "\"StripePaymentIntentId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_BookingServices_BookingId_ServiceId",
                table: "BookingServices",
                columns: new[] { "BookingId", "ServiceId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BookingServices_ServiceId",
                table: "BookingServices",
                column: "ServiceId");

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
                name: "IX_Clients_FullName",
                table: "Clients",
                column: "FullName");

            migrationBuilder.CreateIndex(
                name: "IX_Clients_LocationId",
                table: "Clients",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_Clients_PhoneNumber",
                table: "Clients",
                column: "PhoneNumber",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DaySchedules_LocationSettingsId_Day",
                table: "DaySchedules",
                columns: new[] { "LocationSettingsId", "Day" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Discounts_LocationId",
                table: "Discounts",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_Holidays_Date",
                table: "Holidays",
                column: "Date");

            migrationBuilder.CreateIndex(
                name: "IX_Holidays_LocationId",
                table: "Holidays",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_Holidays_MasterId_Date",
                table: "Holidays",
                columns: new[] { "MasterId", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_LocationSettings_ApiKey",
                table: "LocationSettings",
                column: "ApiKey");

            migrationBuilder.CreateIndex(
                name: "IX_LocationSettings_OwnerId",
                table: "LocationSettings",
                column: "OwnerId");

            migrationBuilder.CreateIndex(
                name: "IX_Masters_IsActive",
                table: "Masters",
                column: "IsActive");

            migrationBuilder.CreateIndex(
                name: "IX_Masters_LocationId",
                table: "Masters",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_Masters_QrIdentifier",
                table: "Masters",
                column: "QrIdentifier",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MasterServicePricing_MasterId_ServiceId",
                table: "MasterServicePricing",
                columns: new[] { "MasterId", "ServiceId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_NotificationSettings_LocationId",
                table: "NotificationSettings",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_amount",
                table: "PaymentLogs",
                column: "Amount");

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_created_at",
                table: "PaymentLogs",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_event_date",
                table: "PaymentLogs",
                columns: new[] { "EventType", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_event_type",
                table: "PaymentLogs",
                column: "EventType");

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_user_date",
                table: "PaymentLogs",
                columns: new[] { "UserId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_user_event",
                table: "PaymentLogs",
                columns: new[] { "UserId", "EventType" });

            migrationBuilder.CreateIndex(
                name: "idx_payment_logs_user_id",
                table: "PaymentLogs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_PromoCodes_Code",
                table: "PromoCodes",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PromoCodes_IsActive",
                table: "PromoCodes",
                column: "IsActive");

            migrationBuilder.CreateIndex(
                name: "IX_PromoCodes_ValidFrom",
                table: "PromoCodes",
                column: "ValidFrom");

            migrationBuilder.CreateIndex(
                name: "IX_PromoCodes_ValidUntil",
                table: "PromoCodes",
                column: "ValidUntil");

            migrationBuilder.CreateIndex(
                name: "IX_PromotionDetails_DiscountId",
                table: "PromotionDetails",
                column: "DiscountId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PromotionDetails_LocationId",
                table: "PromotionDetails",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_RefreshTokens_ExpiryDate",
                table: "RefreshTokens",
                column: "ExpiryDate");

            migrationBuilder.CreateIndex(
                name: "IX_RefreshTokens_Token",
                table: "RefreshTokens",
                column: "Token",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RefreshTokens_UserId",
                table: "RefreshTokens",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_ServiceDiscounts_DiscountId",
                table: "ServiceDiscounts",
                column: "DiscountId");

            migrationBuilder.CreateIndex(
                name: "IX_ServiceMasters_MasterId",
                table: "ServiceMasters",
                column: "MasterId");

            migrationBuilder.CreateIndex(
                name: "IX_ServiceMasters_ServiceId",
                table: "ServiceMasters",
                column: "ServiceId");

            migrationBuilder.CreateIndex(
                name: "IX_Services_IsActive",
                table: "Services",
                column: "IsActive");

            migrationBuilder.CreateIndex(
                name: "IX_Services_LocationId",
                table: "Services",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_Services_Name",
                table: "Services",
                column: "Name");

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
                name: "IX_StripePaymentIntents_BookingId",
                table: "StripePaymentIntents",
                column: "BookingId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_StripePaymentIntents_CreatedAt",
                table: "StripePaymentIntents",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_StripePaymentIntents_LocationId",
                table: "StripePaymentIntents",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_StripePaymentIntents_Status",
                table: "StripePaymentIntents",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_StripePaymentIntents_StripeCustomerId",
                table: "StripePaymentIntents",
                column: "StripeCustomerId");

            migrationBuilder.CreateIndex(
                name: "IX_StripePaymentIntents_StripePaymentIntentId",
                table: "StripePaymentIntents",
                column: "StripePaymentIntentId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_StripePaymentIntents_Type",
                table: "StripePaymentIntents",
                column: "Type");

            migrationBuilder.CreateIndex(
                name: "IX_StripeSettings_IsEnabled",
                table: "StripeSettings",
                column: "IsEnabled");

            migrationBuilder.CreateIndex(
                name: "IX_StripeSettings_LocationId",
                table: "StripeSettings",
                column: "LocationId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_StripeSettings_StripeAccountId",
                table: "StripeSettings",
                column: "StripeAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_StripeWebhookEvents_CreatedAt",
                table: "StripeWebhookEvents",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_StripeWebhookEvents_EventType",
                table: "StripeWebhookEvents",
                column: "EventType");

            migrationBuilder.CreateIndex(
                name: "IX_StripeWebhookEvents_LocationId",
                table: "StripeWebhookEvents",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_StripeWebhookEvents_Status",
                table: "StripeWebhookEvents",
                column: "Status");

            migrationBuilder.CreateIndex(
                name: "IX_StripeWebhookEvents_StripeEventId",
                table: "StripeWebhookEvents",
                column: "StripeEventId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TimeSlots_DayScheduleId",
                table: "TimeSlots",
                column: "DayScheduleId");

            migrationBuilder.CreateIndex(
                name: "IX_UserLocations_LocationId",
                table: "UserLocations",
                column: "LocationId");

            migrationBuilder.CreateIndex(
                name: "IX_UserLocations_UserId_LocationId",
                table: "UserLocations",
                columns: new[] { "UserId", "LocationId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "idx_users_created_at",
                table: "Users",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "idx_users_email",
                table: "Users",
                column: "Email",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "idx_users_next_billing_date",
                table: "Users",
                column: "NextBillingDate");

            migrationBuilder.CreateIndex(
                name: "idx_users_paddle_customer_id",
                table: "Users",
                column: "PaddleCustomerId");

            migrationBuilder.CreateIndex(
                name: "idx_users_paddle_status",
                table: "Users",
                column: "PaddleStatus");

            migrationBuilder.CreateIndex(
                name: "idx_users_paddle_subscription_id",
                table: "Users",
                column: "PaddleSubscriptionId");

            migrationBuilder.CreateIndex(
                name: "idx_users_sms_balance",
                table: "Users",
                column: "SmsBalance");

            migrationBuilder.CreateIndex(
                name: "idx_users_sms_balance_status",
                table: "Users",
                columns: new[] { "SmsBalance", "SubscriptionStatus" });

            migrationBuilder.CreateIndex(
                name: "idx_users_status_next_billing",
                table: "Users",
                columns: new[] { "SubscriptionStatus", "NextBillingDate" });

            migrationBuilder.CreateIndex(
                name: "idx_users_status_trial_end",
                table: "Users",
                columns: new[] { "SubscriptionStatus", "TrialEndDate" });

            migrationBuilder.CreateIndex(
                name: "idx_users_subscription_status",
                table: "Users",
                column: "SubscriptionStatus");

            migrationBuilder.CreateIndex(
                name: "idx_users_trial_end_date",
                table: "Users",
                column: "TrialEndDate");

            migrationBuilder.CreateIndex(
                name: "idx_users_trial_started_at",
                table: "Users",
                column: "TrialStartedAt");

            migrationBuilder.CreateIndex(
                name: "idx_users_updated_at",
                table: "Users",
                column: "UpdatedAt");

            migrationBuilder.CreateIndex(
                name: "idx_users_username",
                table: "Users",
                column: "Username",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_WorkingDays_MasterId",
                table: "WorkingDays",
                column: "MasterId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "BookingServices");

            migrationBuilder.DropTable(
                name: "ClientOptOuts");

            migrationBuilder.DropTable(
                name: "Holidays");

            migrationBuilder.DropTable(
                name: "MasterServicePricing");

            migrationBuilder.DropTable(
                name: "PaymentLogs");

            migrationBuilder.DropTable(
                name: "PromoCodes");

            migrationBuilder.DropTable(
                name: "PromotionDetails");

            migrationBuilder.DropTable(
                name: "RefreshTokens");

            migrationBuilder.DropTable(
                name: "ServiceDiscounts");

            migrationBuilder.DropTable(
                name: "ServiceMasters");

            migrationBuilder.DropTable(
                name: "SimpleLocations");

            migrationBuilder.DropTable(
                name: "SmsTransactions");

            migrationBuilder.DropTable(
                name: "StripePaymentIntents");

            migrationBuilder.DropTable(
                name: "StripeSettings");

            migrationBuilder.DropTable(
                name: "StripeWebhookEvents");

            migrationBuilder.DropTable(
                name: "TimeSlots");

            migrationBuilder.DropTable(
                name: "UserLocations");

            migrationBuilder.DropTable(
                name: "WorkingDays");

            migrationBuilder.DropTable(
                name: "WorkingTimeSlots");

            migrationBuilder.DropTable(
                name: "NotificationSettings");

            migrationBuilder.DropTable(
                name: "Discounts");

            migrationBuilder.DropTable(
                name: "Services");

            migrationBuilder.DropTable(
                name: "Bookings");

            migrationBuilder.DropTable(
                name: "DaySchedules");

            migrationBuilder.DropTable(
                name: "Clients");

            migrationBuilder.DropTable(
                name: "Masters");

            migrationBuilder.DropTable(
                name: "LocationSettings");

            migrationBuilder.DropTable(
                name: "Users");
        }
    }
}
