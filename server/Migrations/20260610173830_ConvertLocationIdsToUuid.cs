using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace server.Migrations
{
    /// <inheritdoc />
    public partial class ConvertLocationIdsToUuid : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                CREATE TABLE "_LocationIdMap" (
                    "OldId" integer NOT NULL PRIMARY KEY,
                    "NewId" uuid NOT NULL UNIQUE
                );

                INSERT INTO "_LocationIdMap" ("OldId", "NewId")
                SELECT "Id", gen_random_uuid() FROM "LocationSettings";

                DO $drop_fks$
                DECLARE r record;
                BEGIN
                    FOR r IN
                        SELECT c.conrelid::regclass::text AS tbl, c.conname
                        FROM pg_constraint c
                        WHERE c.contype = 'f'
                          AND (
                              c.confrelid = '"LocationSettings"'::regclass
                              OR c.conname LIKE '%LocationSettings%'
                              OR c.conname LIKE '%NotificationSettings_NotificationSetting%'
                          )
                    LOOP
                        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
                    END LOOP;
                END
                $drop_fks$;

                ALTER TABLE "NotificationSettings" DROP CONSTRAINT IF EXISTS "PK_NotificationSettings";

                -- Child tables: LocationId
                ALTER TABLE "Bookings" ADD COLUMN "LocationId_new" uuid;
                UPDATE "Bookings" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "Bookings" DROP COLUMN "LocationId";
                ALTER TABLE "Bookings" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "Bookings" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "Clients" ADD COLUMN "LocationId_new" uuid;
                UPDATE "Clients" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "Clients" DROP COLUMN "LocationId";
                ALTER TABLE "Clients" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "Clients" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "Discounts" ADD COLUMN "LocationId_new" uuid;
                UPDATE "Discounts" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "Discounts" DROP COLUMN "LocationId";
                ALTER TABLE "Discounts" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "Discounts" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "Holidays" ADD COLUMN "LocationId_new" uuid;
                UPDATE "Holidays" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "Holidays" DROP COLUMN "LocationId";
                ALTER TABLE "Holidays" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "Holidays" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "Masters" ADD COLUMN "LocationId_new" uuid;
                UPDATE "Masters" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "Masters" DROP COLUMN "LocationId";
                ALTER TABLE "Masters" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "Masters" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "PromotionDetails" ADD COLUMN "LocationId_new" uuid;
                UPDATE "PromotionDetails" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "PromotionDetails" DROP COLUMN "LocationId";
                ALTER TABLE "PromotionDetails" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "PromotionDetails" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "ReminderTimeSettings" ADD COLUMN "LocationId_new" uuid;
                UPDATE "ReminderTimeSettings" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "ReminderTimeSettings" DROP COLUMN "LocationId";
                ALTER TABLE "ReminderTimeSettings" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "ReminderTimeSettings" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "Services" ADD COLUMN "LocationId_new" uuid;
                UPDATE "Services" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "Services" DROP COLUMN "LocationId";
                ALTER TABLE "Services" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "Services" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "StripePaymentIntents" ADD COLUMN "LocationId_new" uuid;
                UPDATE "StripePaymentIntents" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "StripePaymentIntents" DROP COLUMN "LocationId";
                ALTER TABLE "StripePaymentIntents" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "StripePaymentIntents" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "StripeSettings" ADD COLUMN "LocationId_new" uuid;
                UPDATE "StripeSettings" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "StripeSettings" DROP COLUMN "LocationId";
                ALTER TABLE "StripeSettings" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "StripeSettings" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "StripeWebhookEvents" ADD COLUMN "LocationId_new" uuid;
                UPDATE "StripeWebhookEvents" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "StripeWebhookEvents" DROP COLUMN "LocationId";
                ALTER TABLE "StripeWebhookEvents" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "StripeWebhookEvents" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "UserLocations" ADD COLUMN "LocationId_new" uuid;
                UPDATE "UserLocations" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "UserLocations" DROP COLUMN "LocationId";
                ALTER TABLE "UserLocations" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "UserLocations" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "EmailLogs" ADD COLUMN "LocationId_new" uuid;
                UPDATE "EmailLogs" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "EmailLogs" DROP COLUMN "LocationId";
                ALTER TABLE "EmailLogs" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "EmailLogs" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "ClientEmailOptOut" ADD COLUMN "LocationId_new" uuid;
                UPDATE "ClientEmailOptOut" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "ClientEmailOptOut" DROP COLUMN "LocationId";
                ALTER TABLE "ClientEmailOptOut" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "ClientEmailOptOut" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "ClientEmailOptOut" ADD COLUMN "NotificationSettingLocationId_new" uuid;
                UPDATE "ClientEmailOptOut" t
                SET "NotificationSettingLocationId_new" = m."NewId"
                FROM "_LocationIdMap" m
                WHERE t."NotificationSettingLocationId" = m."OldId";
                ALTER TABLE "ClientEmailOptOut" DROP COLUMN "NotificationSettingLocationId";
                ALTER TABLE "ClientEmailOptOut" RENAME COLUMN "NotificationSettingLocationId_new" TO "NotificationSettingLocationId";

                ALTER TABLE "NotificationSettings" ADD COLUMN "LocationId_new" uuid;
                UPDATE "NotificationSettings" t SET "LocationId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationId" = m."OldId";
                ALTER TABLE "NotificationSettings" DROP COLUMN "LocationId";
                ALTER TABLE "NotificationSettings" RENAME COLUMN "LocationId_new" TO "LocationId";
                ALTER TABLE "NotificationSettings" ALTER COLUMN "LocationId" SET NOT NULL;

                ALTER TABLE "DaySchedules" ADD COLUMN "LocationSettingsId_new" uuid;
                UPDATE "DaySchedules" t SET "LocationSettingsId_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE t."LocationSettingsId" = m."OldId";
                ALTER TABLE "DaySchedules" DROP COLUMN "LocationSettingsId";
                ALTER TABLE "DaySchedules" RENAME COLUMN "LocationSettingsId_new" TO "LocationSettingsId";
                ALTER TABLE "DaySchedules" ALTER COLUMN "LocationSettingsId" SET NOT NULL;

                ALTER TABLE "LocationSettings" DROP CONSTRAINT IF EXISTS "PK_LocationSettings";
                ALTER TABLE "LocationSettings" ADD COLUMN "Id_new" uuid;
                UPDATE "LocationSettings" ls SET "Id_new" = m."NewId"
                FROM "_LocationIdMap" m WHERE ls."Id" = m."OldId";
                ALTER TABLE "LocationSettings" DROP COLUMN "Id";
                ALTER TABLE "LocationSettings" RENAME COLUMN "Id_new" TO "Id";
                ALTER TABLE "LocationSettings" ALTER COLUMN "Id" SET NOT NULL;
                ALTER TABLE "LocationSettings" ADD CONSTRAINT "PK_LocationSettings" PRIMARY KEY ("Id");
                ALTER TABLE "LocationSettings" ALTER COLUMN "Id" SET DEFAULT gen_random_uuid();

                DROP SEQUENCE IF EXISTS "LocationSettings_Id_seq";

                ALTER TABLE "NotificationSettings" ADD CONSTRAINT "PK_NotificationSettings" PRIMARY KEY ("Id", "LocationId");

                ALTER TABLE "Bookings" ADD CONSTRAINT "FK_Bookings_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;
                ALTER TABLE "Clients" ADD CONSTRAINT "FK_Clients_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "DaySchedules" ADD CONSTRAINT "FK_DaySchedules_LocationSettings_LocationSettingsId"
                    FOREIGN KEY ("LocationSettingsId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;
                ALTER TABLE "Discounts" ADD CONSTRAINT "FK_Discounts_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "Holidays" ADD CONSTRAINT "FK_Holidays_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;
                ALTER TABLE "Masters" ADD CONSTRAINT "FK_Masters_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "NotificationSettings" ADD CONSTRAINT "FK_NotificationSettings_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "PromotionDetails" ADD CONSTRAINT "FK_PromotionDetails_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "ReminderTimeSettings" ADD CONSTRAINT "FK_ReminderTimeSettings_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;
                ALTER TABLE "Services" ADD CONSTRAINT "FK_Services_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "StripePaymentIntents" ADD CONSTRAINT "FK_StripePaymentIntents_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE RESTRICT;
                ALTER TABLE "StripeSettings" ADD CONSTRAINT "FK_StripeSettings_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;
                ALTER TABLE "StripeWebhookEvents" ADD CONSTRAINT "FK_StripeWebhookEvents_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;
                ALTER TABLE "UserLocations" ADD CONSTRAINT "FK_UserLocations_LocationSettings_LocationId"
                    FOREIGN KEY ("LocationId") REFERENCES "LocationSettings" ("Id") ON DELETE CASCADE;

                ALTER TABLE "ClientEmailOptOut" ADD CONSTRAINT "FK_ClientEmailOptOut_NotificationSettings_NotificationSettingId_NotificationSettingLocationId"
                    FOREIGN KEY ("NotificationSettingId", "NotificationSettingLocationId")
                    REFERENCES "NotificationSettings" ("Id", "LocationId");

                DROP TABLE "_LocationIdMap";
                """
            );
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            throw new NotSupportedException("Reverting location ID UUID migration is not supported.");
        }
    }
}
