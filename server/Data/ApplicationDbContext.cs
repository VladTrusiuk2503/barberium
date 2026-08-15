using Microsoft.EntityFrameworkCore;
using server.Models;
namespace server.Data { 
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
            : base(options)
        {
        }

        public DbSet<User> Users { get; set; }
        public DbSet<RefreshToken> RefreshTokens { get; set; }
        public DbSet<UserLocation> UserLocations { get; set; }
        public DbSet<PaymentLog> PaymentLogs { get; set; }
        public DbSet<EmailLog> EmailLogs { get; set; }
        public DbSet<Booking> Bookings { get; set; }
        public DbSet<PromoCode> PromoCodes { get; set; }
        public DbSet<Client> Clients { get; set; }
        public DbSet<Discount> Discounts { get; set; }
        public DbSet<PromotionDetails> PromotionDetails { get; set; }
        public DbSet<Holiday> Holidays { get; set; }
        public DbSet<LocationSettings> LocationSettings { get; set; }
        public DbSet<ReminderTimeSetting> ReminderTimeSettings { get; set; }
        public DbSet<DaySchedule> DaySchedules { get; set; }
        public DbSet<TimeSlot> TimeSlots { get; set; }
        public DbSet<Master> Masters { get; set; }
        public DbSet<WorkingDay> WorkingDays { get; set; }
        public DbSet<MasterServicePricing> MasterServicePricings { get; set; }
        public DbSet<NotificationSetting> NotificationSettings { get; set; }
        public DbSet<ServiceMaster> ServiceMasters { get; set; }
        public DbSet<server.Models.BookingService> BookingServices { get; set; }
        public DbSet<Service> Services { get; set; }
        public DbSet<ServiceDiscount> ServiceDiscounts { get; set; }
        public DbSet<StripeSettings> StripeSettings { get; set; }
        public DbSet<StripePaymentIntent> StripePaymentIntents { get; set; }
        public DbSet<StripeWebhookEvent> StripeWebhookEvents { get; set; }
        public DbSet<LeadInvite> LeadInvites { get; set; }
        public DbSet<MasterPushSubscription> MasterPushSubscriptions { get; set; }
        public DbSet<MasterTimeBlock> MasterTimeBlocks { get; set; }
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<MasterPushSubscription>(entity =>
            {
                entity.ToTable("MasterPushSubscriptions");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Endpoint).IsRequired().HasMaxLength(2048);
                entity.Property(e => e.P256dh).IsRequired().HasMaxLength(512);
                entity.Property(e => e.Auth).IsRequired().HasMaxLength(512);
                entity.HasIndex(e => new { e.MasterId, e.Endpoint }).IsUnique();
                entity.HasOne(e => e.Master)
                    .WithMany()
                    .HasForeignKey(e => e.MasterId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<MasterTimeBlock>(entity =>
            {
                entity.ToTable("MasterTimeBlocks");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Reason).HasMaxLength(200);
                entity.Property(e => e.StartTime).HasColumnType("timestamp");
                entity.Property(e => e.EndTime).HasColumnType("timestamp");
                entity.Property(e => e.CreatedAt).HasColumnType("timestamp").HasDefaultValueSql("CURRENT_TIMESTAMP");
                entity.HasIndex(e => new { e.MasterId, e.StartTime, e.EndTime })
                    .HasDatabaseName("IX_MasterTimeBlocks_Master_Range");
                entity.HasOne(e => e.Master)
                    .WithMany()
                    .HasForeignKey(e => e.MasterId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<LeadInvite>(entity =>
            {
                entity.ToTable("LeadInvites");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id).HasDefaultValueSql("gen_random_uuid()");
                entity.Property(e => e.Token).IsRequired().HasMaxLength(64);
                entity.Property(e => e.ShopName).IsRequired().HasMaxLength(200);
                entity.Property(e => e.Address).IsRequired().HasMaxLength(500);
                entity.Property(e => e.TimeZone).IsRequired().HasMaxLength(100);
                entity.Property(e => e.DiscountPercent).HasDefaultValue(0);
                entity.Property(e => e.Status).IsRequired().HasMaxLength(20).HasDefaultValue(LeadInviteStatuses.Pending);
                entity.Property(e => e.CreatedAt).HasColumnType("timestamp").HasDefaultValueSql("CURRENT_TIMESTAMP");
                entity.Property(e => e.ExpiresAt).HasColumnType("timestamp");
                entity.Property(e => e.ClaimedAt).HasColumnType("timestamp");
                entity.HasIndex(e => e.Token).IsUnique().HasDatabaseName("IX_LeadInvites_Token");
                entity.HasIndex(e => e.Status).HasDatabaseName("IX_LeadInvites_Status");
                entity.HasIndex(e => e.CreatedAt).HasDatabaseName("IX_LeadInvites_CreatedAt");
            });
            modelBuilder.Entity<User>(entity =>
            {
                entity.ToTable("Users");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
            .HasColumnName("Id")
            .HasDefaultValueSql("gen_random_uuid()");
                entity.Property(e => e.Username)
                    .HasColumnName("Username")
                    .HasMaxLength(100)
                    .IsRequired();
                entity.Property(e => e.Email)
                    .HasColumnName("Email")
                    .HasMaxLength(255)
                    .IsRequired();
                entity.Property(e => e.Password)
                    .HasColumnName("Password")
                    .IsRequired();
                entity.Property(e => e.Role)
                    .HasColumnName("Role")
                    .HasMaxLength(20)
                    .HasDefaultValue("Admin");
                entity.Property(e => e.RefreshToken)
                    .HasColumnName("RefreshToken");
                entity.Property(e => e.RefreshTokenExpiryTime)
                    .HasColumnName("RefreshTokenExpiryTime")
                    .HasColumnType("timestamp");
                entity.Property(e => e.LastActivityDate)
                    .HasColumnName("LastActivityDate")
                    .HasColumnType("timestamp");
                entity.Property(e => e.LastLoginIp)
                    .HasColumnName("LastLoginIp")
                    .HasMaxLength(50);
                entity.Property(e => e.LastUserAgent)
                    .HasColumnName("LastUserAgent")
                    .HasColumnType("text");
                entity.Property(e => e.SubscriptionStatus)
                    .HasColumnName("SubscriptionStatus")
                    .HasMaxLength(20)
                    .HasDefaultValue("trial");
                entity.Property(e => e.TrialStartedAt)
                    .HasColumnName("TrialStartedAt")
                    .HasColumnType("timestamp");
                entity.Property(e => e.TrialEndDate)
                    .HasColumnName("TrialEndDate")
                    .HasColumnType("timestamp")
                    .IsRequired();
                entity.Property(e => e.TrialExtended)
                    .HasColumnName("TrialExtended")
                    .HasDefaultValue(false);
                entity.Property(e => e.TrialExtendedDays)
                    .HasColumnName("TrialExtendedDays")
                    .HasColumnType("integer")
                    .HasDefaultValue(0);
                entity.Property(e => e.PaddleSubscriptionId)
                    .HasColumnName("PaddleSubscriptionId")
                    .HasMaxLength(255);
                entity.Property(e => e.PaddleCustomerId)
                    .HasColumnName("PaddleCustomerId")
                    .HasMaxLength(255);
                entity.Property(e => e.FailedPaymentAttempts)
                    .HasColumnName("FailedPaymentAttempts")
                    .HasColumnType("integer")
                    .HasDefaultValue(0);
                entity.Property(e => e.LastPaymentAttempt)
                    .HasColumnName("LastPaymentAttempt")
                    .HasColumnType("timestamp");
                entity.Property(e => e.CreatedAt)
                    .HasColumnName("CreatedAt")
                    .HasColumnType("timestamp")
                    .HasDefaultValueSql("CURRENT_TIMESTAMP");
                entity.Property(e => e.UpdatedAt)
                    .HasColumnName("UpdatedAt")
                    .HasColumnType("timestamp")
                    .HasDefaultValueSql("CURRENT_TIMESTAMP");
                entity.Property(e => e.PaddleStatus)
                    .HasColumnName("PaddleStatus")
                    .HasMaxLength(50);
                entity.Property(e => e.SubscriptionStartedAt)
                    .HasColumnName("SubscriptionStartedAt")
                    .HasColumnType("timestamp");
                entity.Property(e => e.SubscriptionEndsAt)
                    .HasColumnName("SubscriptionEndsAt")
                    .HasColumnType("timestamp");
                entity.Property(e => e.NextBillingDate)
                    .HasColumnName("NextBillingDate")
                    .HasColumnType("timestamp");
                entity.Property(e => e.SubscriptionCanceledAt)
                    .HasColumnName("SubscriptionCanceledAt")
                    .HasColumnType("timestamp");
                entity.Property(e => e.SubscriptionPausedAt)
                    .HasColumnName("SubscriptionPausedAt")
                    .HasColumnType("timestamp");
                entity.HasIndex(e => e.Username)
                    .IsUnique()
                    .HasDatabaseName("idx_users_username");
                entity.HasIndex(e => e.Email)
                    .IsUnique()
                    .HasDatabaseName("idx_users_email");
                entity.HasIndex(e => e.SubscriptionStatus)
                    .HasDatabaseName("idx_users_subscription_status");
                entity.HasIndex(e => e.PaddleCustomerId)
                    .HasDatabaseName("idx_users_paddle_customer_id");
                entity.HasIndex(e => e.PaddleSubscriptionId)
                    .HasDatabaseName("idx_users_paddle_subscription_id");
                entity.HasIndex(e => e.TrialEndDate)
                    .HasDatabaseName("idx_users_trial_end_date");
                entity.HasIndex(e => e.TrialStartedAt)
                    .HasDatabaseName("idx_users_trial_started_at");
                entity.HasIndex(e => e.PaddleStatus)
                    .HasDatabaseName("idx_users_paddle_status");
                entity.HasIndex(e => e.NextBillingDate)
                    .HasDatabaseName("idx_users_next_billing_date");
                entity.HasIndex(e => e.CreatedAt)
                    .HasDatabaseName("idx_users_created_at");
                entity.HasIndex(e => e.UpdatedAt)
                    .HasDatabaseName("idx_users_updated_at");
                entity.HasIndex(e => new { e.SubscriptionStatus, e.TrialEndDate })
                    .HasDatabaseName("idx_users_status_trial_end");
                entity.HasIndex(e => new { e.SubscriptionStatus, e.NextBillingDate })
                    .HasDatabaseName("idx_users_status_next_billing");
                entity.HasMany(e => e.PaymentLogs)
                    .WithOne(p => p.User)
                    .HasForeignKey(p => p.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasMany(e => e.UserLocations)
                    .WithOne(ul => ul.User)
                    .HasForeignKey(ul => ul.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasMany(e => e.RefreshTokens)
                    .WithOne(rt => rt.User)
                    .HasForeignKey(rt => rt.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<StripeWebhookEvent>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .ValueGeneratedOnAdd()
                   .UseSerialColumn();
                entity.Property(e => e.LocationId).IsRequired();
                entity.Property(e => e.StripeEventId)
                    .IsRequired()
                    .HasMaxLength(255);
                entity.Property(e => e.EventType)
                    .IsRequired()
                    .HasMaxLength(100);
                entity.Property(e => e.EventData)
                    .IsRequired();
                entity.Property(e => e.CreatedAt)
    .IsRequired()
    .HasDefaultValueSql("NOW() AT TIME ZONE 'UTC'");
                entity.Property(e => e.Status)
                    .IsRequired()
                    .HasConversion<string>()
                    .HasMaxLength(50);
                entity.Property(e => e.ErrorMessage)
                    .HasMaxLength(500);
                entity.Property(e => e.ProcessedAt)
                    .IsRequired(false);
                entity.HasIndex(e => e.StripeEventId)
                    .IsUnique()
                    .HasDatabaseName("IX_StripeWebhookEvents_StripeEventId");
                entity.HasIndex(e => e.EventType)
                    .HasDatabaseName("IX_StripeWebhookEvents_EventType");
                entity.HasIndex(e => e.Status)
                    .HasDatabaseName("IX_StripeWebhookEvents_Status");
                entity.HasIndex(e => e.LocationId)
                    .HasDatabaseName("IX_StripeWebhookEvents_LocationId");
                entity.HasIndex(e => e.CreatedAt)
                    .HasDatabaseName("IX_StripeWebhookEvents_CreatedAt");
                entity.HasOne<LocationSettings>()
                    .WithMany()
                    .HasForeignKey(e => e.LocationId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<StripePaymentIntent>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .ValueGeneratedOnAdd()
                   .UseSerialColumn();
                entity.Property(e => e.BookingId).IsRequired();
                entity.Property(e => e.LocationId).IsRequired();
                entity.Property(e => e.StripePaymentIntentId)
                    .IsRequired()
                    .HasMaxLength(255);
                entity.Property(e => e.Amount)
                    .IsRequired()
                    .HasColumnType("decimal(18,2)");
                entity.Property(e => e.Currency)
                    .IsRequired()
                    .HasMaxLength(3)
                    .HasDefaultValue("usd");
                entity.Property(e => e.CreatedAt)
                    .IsRequired()
                    .HasDefaultValueSql("NOW() AT TIME ZONE 'UTC'");
                entity.Property(e => e.Status)
                    .IsRequired()
                    .HasConversion<string>()
                    .HasMaxLength(50);
                entity.Property(e => e.Type)
                    .IsRequired()
                    .HasConversion<string>()
                    .HasMaxLength(20);
                entity.Property(e => e.StripeCustomerId)
                    .HasMaxLength(255);
                entity.Property(e => e.PaymentMethodId)
                    .HasMaxLength(255);
                entity.Property(e => e.ClientSecret)
                    .HasMaxLength(500);
                entity.Property(e => e.FailureReason)
                    .HasMaxLength(500);
                entity.Property(e => e.CapturedAt)
                    .IsRequired(false);
                entity.Property(e => e.CancelledAt)
                    .IsRequired(false);
                entity.HasIndex(e => e.StripePaymentIntentId)
                    .IsUnique()
                    .HasDatabaseName("IX_StripePaymentIntents_StripePaymentIntentId");
                entity.HasIndex(e => e.BookingId)
                    .IsUnique()
                    .HasDatabaseName("IX_StripePaymentIntents_BookingId");
                entity.HasIndex(e => e.StripeCustomerId)
                    .HasDatabaseName("IX_StripePaymentIntents_StripeCustomerId");
                entity.HasIndex(e => e.Status)
                    .HasDatabaseName("IX_StripePaymentIntents_Status");
                entity.HasIndex(e => e.Type)
                    .HasDatabaseName("IX_StripePaymentIntents_Type");
                entity.HasIndex(e => e.LocationId)
                    .HasDatabaseName("IX_StripePaymentIntents_LocationId");
                entity.HasIndex(e => e.CreatedAt)
                    .HasDatabaseName("IX_StripePaymentIntents_CreatedAt");
                entity.HasOne(e => e.Booking)
                    .WithOne()
                    .HasForeignKey<StripePaymentIntent>(e => e.BookingId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne<LocationSettings>()
                    .WithMany()
                    .HasForeignKey(e => e.LocationId)
                    .OnDelete(DeleteBehavior.Restrict);
            });
            modelBuilder.Entity<StripeSettings>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .ValueGeneratedOnAdd()
                  .UseSerialColumn();
                entity.Property(e => e.LocationId).IsRequired();
                entity.Property(e => e.PublishableKey)
                    .IsRequired()
                    .HasMaxLength(255);
                entity.Property(e => e.SecretKey)
                    .IsRequired()
                    .HasMaxLength(255);
                entity.Property(e => e.CreatedAt)
                    .IsRequired()
                    .HasDefaultValueSql("NOW() AT TIME ZONE 'UTC'");
                entity.Property(e => e.UpdatedAt)
                    .IsRequired()
                    .HasDefaultValueSql("NOW() AT TIME ZONE 'UTC'");
                entity.Property(e => e.DepositAmount)
                    .IsRequired()
                    .HasColumnType("decimal(18,2)")
                    .HasDefaultValue(10.00m);
                entity.Property(e => e.IsEnabled)
                    .IsRequired()
                    .HasDefaultValue(false);
                entity.Property(e => e.IsTestMode)
                    .IsRequired()
                    .HasDefaultValue(true);
                entity.Property(e => e.LastTestSuccessful)
                    .IsRequired()
                    .HasDefaultValue(false);
                entity.Property(e => e.WebhookSecret)
                    .HasMaxLength(255);
                entity.Property(e => e.LastTestErrorMessage)
                    .HasMaxLength(500);
                entity.Property(e => e.LastTestedAt)
                    .IsRequired(false);
                entity.HasIndex(e => e.LocationId)
                    .IsUnique()
                    .HasDatabaseName("IX_StripeSettings_LocationId");
                entity.HasIndex(e => e.IsEnabled)
                    .HasDatabaseName("IX_StripeSettings_IsEnabled");
                entity.HasOne(e => e.Location)
                    .WithOne()
                    .HasForeignKey<StripeSettings>(e => e.LocationId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            
            modelBuilder.Entity<PaymentLog>(entity =>
            {
                entity.ToTable("PaymentLogs");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .HasColumnName("Id")
                    .ValueGeneratedOnAdd();
                entity.Property(e => e.UserId)
         .HasColumnName("UserId")
         .HasColumnType("uuid")  
         .IsRequired();
                entity.Property(e => e.EventType)
                    .HasColumnName("EventType")
                    .HasMaxLength(100)
                    .IsRequired();
                entity.Property(e => e.Amount)
                    .HasColumnName("Amount")
                    .HasColumnType("decimal(10,2)");
                entity.Property(e => e.Currency)
                    .HasColumnName("Currency")
                    .HasMaxLength(10)
                    .HasDefaultValue("USD");
                entity.Property(e => e.Metadata)
                    .HasColumnName("Metadata")
                    .HasColumnType("jsonb");
                entity.Property(e => e.CreatedAt)
                    .HasColumnName("CreatedAt")
                    .HasColumnType("timestamp")
                    .HasDefaultValueSql("CURRENT_TIMESTAMP");
                entity.HasOne(e => e.User)  
        .WithMany(u => u.PaymentLogs)  
        .HasForeignKey(e => e.UserId)
        .OnDelete(DeleteBehavior.Cascade);
                entity.HasIndex(e => e.UserId)
                    .HasDatabaseName("idx_payment_logs_user_id");
                entity.HasIndex(e => e.EventType)
                    .HasDatabaseName("idx_payment_logs_event_type");
                entity.HasIndex(e => e.CreatedAt)
                    .HasDatabaseName("idx_payment_logs_created_at");
                entity.HasIndex(e => e.Amount)
                    .HasDatabaseName("idx_payment_logs_amount");
                entity.HasIndex(e => new { e.UserId, e.EventType })
                    .HasDatabaseName("idx_payment_logs_user_event");
                entity.HasIndex(e => new { e.UserId, e.CreatedAt })
                    .HasDatabaseName("idx_payment_logs_user_date");
                entity.HasIndex(e => new { e.EventType, e.CreatedAt })
                    .HasDatabaseName("idx_payment_logs_event_date");
            });
            modelBuilder.Entity<User>()
                .Property(e => e.UpdatedAt)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .ValueGeneratedOnAddOrUpdate();
            
            modelBuilder.Entity<RefreshToken>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Token)
                    .IsRequired()
                    .HasMaxLength(500);
                entity.Property(e => e.ExpiryDate)
                    .IsRequired();
                entity.Property(e => e.IsRevoked)
                    .HasDefaultValue(false);
                entity.HasIndex(e => e.Token)
                    .IsUnique();
                entity.HasIndex(e => e.UserId);
                entity.HasIndex(e => e.ExpiryDate);
                entity.HasOne(rt => rt.User)
                    .WithMany(u => u.RefreshTokens)
                    .HasForeignKey(rt => rt.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<UserLocation>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.IsDefault)
                    .HasDefaultValue(false);
                entity.HasIndex(e => new { e.UserId, e.LocationId })
                    .IsUnique();
                entity.HasOne(ul => ul.User)
                    .WithMany(u => u.UserLocations)
                    .HasForeignKey(ul => ul.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(ul => ul.Location)
                    .WithMany(l => l.UserLocations)
                    .HasForeignKey(ul => ul.LocationId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<Booking>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
         .HasDefaultValueSql("gen_random_uuid()"); 
                entity.Property(e => e.StartTime).IsRequired();
                entity.Property(e => e.EndTime).IsRequired();
                entity.Property(e => e.MasterId).IsRequired();
                entity.Property(e => e.ClientId).IsRequired(false);
                entity.Property(e => e.CreatedAt).IsRequired();
                entity.Property(e => e.UpdatedAt).IsRequired();
                entity.Property(e => e.TotalPrice)
                    .IsRequired()
                    .HasColumnType("decimal(18,2)");
                entity.Property(e => e.Status)
                    .IsRequired()
                    .HasConversion<string>();
                entity.Property(e => e.PromoCode).HasMaxLength(50);
                entity.HasOne(e => e.Master)
                    .WithMany()
                    .HasForeignKey(e => e.MasterId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.HasOne(e => e.Client)
                    .WithMany(c => c.Bookings)
                    .HasForeignKey(e => e.ClientId)
                    .OnDelete(DeleteBehavior.SetNull);
                entity.HasMany(e => e.BookingServices)
                    .WithOne(bs => bs.Booking)
                    .HasForeignKey(bs => bs.BookingId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(e => e.Location)
                    .WithMany(l => l.Bookings)
                    .HasForeignKey(e => e.LocationId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.Property(e => e.IsPaymentAuthorized)
                    .IsRequired(false)
                    .HasDefaultValue(false);
                entity.Property(e => e.StripePaymentIntentId)
                    .IsRequired(false)
                    .HasMaxLength(255)
                    .HasComment("Stripe PaymentIntent ID ��� ���������� �����");
                entity.Property(e => e.StripePaymentMethodId)
                    .IsRequired(false)
                    .HasMaxLength(255)
                    .HasComment("Stripe PaymentMethod ID ����'����� �����");
                entity.Property(e => e.AuthorizedAmount)
                    .IsRequired(false)
                    .HasColumnType("decimal(18,2)")
                    .HasComment("���� ����������� �����");
                entity.Property(e => e.PaymentAuthorizedAt)
                    .IsRequired(false)
                    .HasComment("���� ����������� �������");
                entity.Property(e => e.PaymentCapturedAt)
                    .IsRequired(false)
                    .HasComment("���� �������� ����� (�����)");
                entity.Property(e => e.PaymentCancelledAt)
                    .IsRequired(false)
                    .HasComment("���� ���������� �����������");
                entity.HasIndex(e => e.StripePaymentIntentId)
     .IsUnique()
     .HasFilter("\"StripePaymentIntentId\" IS NOT NULL");
                entity.HasIndex(e => e.IsPaymentAuthorized)
                    .HasDatabaseName("IX_Bookings_IsPaymentAuthorized");
                entity.HasIndex(e => e.PaymentAuthorizedAt)
                    .HasDatabaseName("IX_Bookings_PaymentAuthorizedAt");
                entity.HasIndex(e => e.MasterId);
                entity.HasIndex(e => e.ClientId);
                entity.HasIndex(e => e.StartTime);
                entity.HasIndex(e => e.EndTime);
                entity.HasIndex(e => e.Status);
            });
            modelBuilder.Entity<PromoCode>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Code)
                    .IsRequired()
                    .HasMaxLength(50);
                entity.Property(e => e.DiscountType)
                    .IsRequired()
                    .HasConversion<string>();
                entity.Property(e => e.DiscountValue)
                    .IsRequired()
                    .HasColumnType("decimal(18,2)");
                entity.Property(e => e.IsActive)
                    .IsRequired()
                    .HasDefaultValue(true);
                entity.Property(e => e.ValidFrom)
                    .IsRequired();
                entity.Property(e => e.ValidUntil)
                    .IsRequired();
                entity.Property(e => e.CreatedAt)
                    .IsRequired();
                entity.HasIndex(e => e.Code)
                    .IsUnique();
                entity.HasIndex(e => e.IsActive);
                entity.HasIndex(e => e.ValidUntil);
                entity.HasIndex(e => e.ValidFrom);
            });
            modelBuilder.Entity<Models.BookingService>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                .ValueGeneratedOnAdd().UseSerialColumn();
                entity.Property(e => e.BookingId)
                    .IsRequired();
                entity.Property(e => e.ServiceId)
                    .IsRequired();
                entity.Property(e => e.CreatedAt)
                    .IsRequired();
                entity.Property(e => e.Price)
                    .HasColumnType("decimal(18,2)");
                entity.HasIndex(e => new { e.BookingId, e.ServiceId })
                    .IsUnique();
                entity.HasOne(e => e.Booking)
                    .WithMany(b => b.BookingServices)
                    .HasForeignKey(e => e.BookingId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(e => e.Service)
                    .WithMany(s => s.BookingServices)
                    .HasForeignKey(e => e.ServiceId)
                    .OnDelete(DeleteBehavior.Restrict);
            });
            modelBuilder.Entity<Client>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .ValueGeneratedOnAdd();
                entity.Property(e => e.FullName)
                    .IsRequired()
                    .HasMaxLength(200);
                entity.Property(e => e.PhoneNumber)
                    .IsRequired()
                    .HasMaxLength(20);
                entity.Property(e => e.BookingsCount)
                    .IsRequired()
                    .HasDefaultValue(0);
                entity.Property(e => e.LastBookingDate)
                    .IsRequired(false);
                entity.Property(e => e.Email)
                    .HasMaxLength(255)
                    .IsRequired(false);
                entity.HasOne(c => c.Location)
                    .WithMany()
                    .HasForeignKey(c => c.LocationId)
                    .OnDelete(DeleteBehavior.Restrict)
                    .IsRequired();
                entity.HasIndex(e => e.PhoneNumber)
                    .IsUnique();
                entity.HasIndex(e => e.FullName);
            });
            modelBuilder.Entity<Discount>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Name)
                    .IsRequired()
                    .HasMaxLength(200);
                entity.Property(e => e.Type)
                    .IsRequired()
                    .HasConversion<int>();
                entity.Property(e => e.PromoCode)
                    .HasMaxLength(50)
                    .IsRequired(false);
                entity.Property(e => e.IsActive)
                    .HasDefaultValue(true);
                entity.HasOne(e => e.Location)
                    .WithMany()
                    .HasForeignKey(e => e.LocationId)
                    .OnDelete(DeleteBehavior.Restrict);
            });
            modelBuilder.Entity<PromotionDetails>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.HasOne(e => e.Discount)
                    .WithOne(e => e.PromotionDetails)
                    .HasForeignKey<PromotionDetails>(e => e.DiscountId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.Property(e => e.Type)
                    .IsRequired()
                    .HasConversion<int>();
                entity.Property(e => e.Name)
                    .IsRequired()
                    .HasMaxLength(200);
                entity.Property(e => e.PromoCode)
                    .HasMaxLength(50);
                entity.Property(e => e.ValueType)
                    .IsRequired()
                    .HasConversion<int>();
                entity.Property(e => e.Value)
                    .IsRequired()
                    .HasColumnType("decimal(18,2)");
                entity.Property(e => e.AppliesToAllServices)
                    .HasDefaultValue(true);
                entity.Property(e => e.ApplicableServiceIdsJson)
                    .HasDefaultValue("[]");
                entity.HasOne(e => e.Location)
                    .WithMany()
                    .HasForeignKey(e => e.LocationId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.Ignore(e => e.ApplicableServiceIds);
            });
         
     
            modelBuilder.Entity<Holiday>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Date)
                    .IsRequired();
                entity.Property(e => e.Reason)
                    .HasMaxLength(500)
                    .IsRequired(false);
                entity.HasOne(e => e.Master)
                    .WithMany() 
                    .HasForeignKey(e => e.MasterId)
                    .IsRequired(false) 
                    .OnDelete(DeleteBehavior.Cascade); 
                entity.HasIndex(e => new { e.MasterId, e.Date })
                    .IsUnique(false); 
                entity.HasIndex(e => e.Date);
            });
modelBuilder.Entity<LocationSettings>(entity =>
{
    // Primary Key
    entity.HasKey(e => e.Id);
    entity.Property(e => e.Id)
        .HasDefaultValueSql("gen_random_uuid()");

    // Required Strings
    entity.Property(e => e.Name)
        .IsRequired()
        .HasMaxLength(100);

    entity.Property(e => e.Slug)
        .IsRequired()
        .HasMaxLength(100)
        .HasDefaultValue("");

    entity.Property(e => e.TimeZone)
        .IsRequired()
        .HasMaxLength(100)
        .HasDefaultValue("UTC");

    // Optional Strings & URLs
    entity.Property(e => e.Address).HasMaxLength(255);
    entity.Property(e => e.LogoUrl).HasMaxLength(500);
    
    // Contact Info (Added)
    entity.Property(e => e.Phone).HasMaxLength(20);
    entity.Property(e => e.Email).HasMaxLength(256);

    // API Key Configuration
    entity.Property(e => e.ApiKey).HasMaxLength(100);
    entity.HasIndex(e => e.ApiKey)
        .HasDatabaseName("IX_LocationSettings_ApiKey")
        .IsUnique(false);
    
    entity.Property(e => e.ApiKeyGeneratedAt);

    // Enums and System Values
    entity.Property(e => e.Status)
        .HasConversion<string>()
        .HasDefaultValue(LocationStatus.Active);

    entity.Property(e => e.BufferTime)
        .IsRequired()
        .HasDefaultValue(10);

    // Relationships
    entity.HasOne(e => e.Owner)
        .WithMany()
        .HasForeignKey(e => e.OwnerId)
        .OnDelete(DeleteBehavior.SetNull);

    entity.HasMany(e => e.UserLocations)
        .WithOne(e => e.Location)
        .HasForeignKey(e => e.LocationId)
        .OnDelete(DeleteBehavior.Cascade);

    entity.HasMany(e => e.Schedule)
        .WithOne(e => e.LocationSettings)
        .HasForeignKey(e => e.LocationSettingsId)
        .OnDelete(DeleteBehavior.Cascade);

    entity.HasMany(e => e.Bookings)
        .WithOne(b => b.Location)
        .HasForeignKey(b => b.LocationId)
        .OnDelete(DeleteBehavior.Cascade);
});
            modelBuilder.Entity<DaySchedule>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Day)
                    .IsRequired()
                    .HasMaxLength(20);
                entity.Property(e => e.IsWorking)
                    .HasDefaultValue(true);
                entity.HasOne(e => e.LocationSettings)
                    .WithMany(e => e.Schedule)
                    .HasForeignKey(e => e.LocationSettingsId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasMany(e => e.Slots)
                    .WithOne(e => e.DaySchedule)
                    .HasForeignKey(e => e.DayScheduleId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasIndex(e => new { e.LocationSettingsId, e.Day })
                    .IsUnique();
            });
            modelBuilder.Entity<TimeSlot>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.StartTime)
                    .IsRequired()
                    .HasMaxLength(5)
                    .HasColumnName("starttime")
                    .HasConversion(
                        v => v,
                        v => v); 
                entity.Property(e => e.EndTime)
                    .IsRequired()
                    .HasMaxLength(5)
                    .HasColumnName("endtime")
                    .HasConversion(
                        v => v,
                        v => v); 
                entity.HasOne(e => e.DaySchedule)
                    .WithMany(e => e.Slots)
                    .HasForeignKey(e => e.DayScheduleId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.ToTable(t => t.HasCheckConstraint(
                    "CK_TimeSlot_ValidTimeRange",
                    "CAST(SUBSTRING(StartTime, 1, 2) AS INT) * 60 + CAST(SUBSTRING(StartTime, 4, 2) AS INT) < " +
                    "CAST(SUBSTRING(EndTime, 1, 2) AS INT) * 60 + CAST(SUBSTRING(EndTime, 4, 2) AS INT)"
                ));
            });
            modelBuilder.Entity<Master>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Name)
                    .IsRequired()
                    .HasMaxLength(100);
                entity.Property(e => e.AvatarUrl)
                    .IsRequired(false);
                entity.Property(e => e.IsActive)
                    .IsRequired()
                    .HasDefaultValue(true);
                entity.Property(e => e.QrIdentifier)
                .IsRequired()
                .HasMaxLength(100)
                .HasDefaultValueSql("gen_random_uuid()"); 
                entity.HasIndex(e => e.QrIdentifier)
                    .IsUnique(); 
                entity.Property(e => e.QrCodeUrl)
                    .IsRequired(false)
                    .HasMaxLength(500);
                entity.Property(e => e.MagicLoginToken)
                    .IsRequired(false)
                    .HasMaxLength(100);
                entity.Property(e => e.MagicLoginTokenExpiry)
                    .IsRequired(false);
                entity.Property(e => e.RefreshToken)
                    .IsRequired(false)
                    .HasMaxLength(500);
                entity.Property(e => e.RefreshTokenExpiryTime)
                    .IsRequired(false);
                entity.HasMany(e => e.WorkSchedule)
                    .WithOne()
                    .HasForeignKey("MasterId")
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasMany(e => e.MasterServicePricings)
                    .WithOne()
                    .HasForeignKey("MasterId")
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasMany(e => e.ServiceMasters)
                    .WithOne()
                    .HasForeignKey("MasterId")
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(m => m.Location)
                    .WithMany()
                    .HasForeignKey(m => m.LocationId)
                    .OnDelete(DeleteBehavior.Restrict);
            });
            modelBuilder.Entity<WorkingDay>(entity =>
            {
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .ValueGeneratedOnAdd();
                entity.Property(e => e.Day)
                    .IsRequired();
                entity.Property(e => e.DayName)
                    .IsRequired(false);
                entity.Property(e => e.IsWorking)
                    .IsRequired()
                    .HasDefaultValue(true);
                entity.Property(e => e.Slots)
                    .HasColumnType("jsonb")
                    .IsRequired(false);
                entity.Property<int>("MasterId");
            });
            modelBuilder.Entity<MasterServicePricing>(entity =>
            {
                entity.ToTable("MasterServicePricing"); 
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Id)
                    .ValueGeneratedOnAdd();
                entity.Property(e => e.ServiceId)
                    .IsRequired();
                entity.Property(e => e.CustomPrice)
                        .IsRequired(false) 
                        .HasColumnType("decimal(10,2)");
                entity.Property<int>("MasterId");
                entity.HasIndex(new[] { "MasterId", "ServiceId" })
                    .IsUnique();
            });
            modelBuilder.Entity<Master>()
                .HasIndex(e => e.IsActive);
            modelBuilder.Entity<NotificationSetting>(entity =>
            {
                entity.HasKey(e => new { e.Id, e.LocationId });
                entity.Property(e => e.Id)
                    .IsRequired()
                    .HasMaxLength(50);
                entity.Property(e => e.LocationId)
                    .IsRequired();
                entity.Property(e => e.Title)
                    .IsRequired()
                    .HasMaxLength(200);
                entity.Property(e => e.Description)
                    .HasMaxLength(500);
                entity.Property(e => e.EmailSubjectTemplate)
                    .HasMaxLength(500);
                entity.Property(e => e.EmailBodyTemplate)
                    .HasMaxLength(4000);
                entity.HasOne(ns => ns.Location)
                    .WithMany()
                    .HasForeignKey(ns => ns.LocationId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.HasCheckConstraint("CK_NotificationSetting_Id",
        "\"Id\" IN ('Creation', 'Cancellation', 'Reminder', 'Completion')");
            });
            modelBuilder.Entity<Service>(entity =>
            {
                entity.HasKey(s => s.Id);
                entity.Property(s => s.Name)
                    .IsRequired()
                    .HasMaxLength(100);
                entity.Property(s => s.Description)
                    .HasDefaultValue(string.Empty);
                entity.Property(s => s.Price)
                    .IsRequired()
                    .HasColumnType("decimal(18,2)");
                entity.Property(s => s.DurationMinutes)
                    .IsRequired();
                entity.Property(s => s.IsActive)
                    .HasDefaultValue(true);
                entity.Property(s => s.CreatedAt)
                    .HasDefaultValueSql("NOW()");
                entity.Property(s => s.UpdatedAt)
                    .IsRequired(false);
                entity.HasMany(s => s.ServiceMasters)
                    .WithOne(sm => sm.Service)
                    .HasForeignKey(sm => sm.ServiceId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasMany(s => s.BookingServices)
                    .WithOne(bs => bs.Service)
                    .HasForeignKey(bs => bs.ServiceId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.HasMany(s => s.ServiceDiscounts)
                    .WithOne(sd => sd.Service)
                    .HasForeignKey(sd => sd.ServiceId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(s => s.Location)
                    .WithMany()
                    .HasForeignKey(s => s.LocationId)
                    .OnDelete(DeleteBehavior.Restrict);
                entity.HasIndex(s => s.IsActive);
                entity.HasIndex(s => s.Name);
                entity.HasIndex(s => s.LocationId);
            });
            modelBuilder.Entity<ServiceMaster>(entity =>
            {
                entity.HasKey(sm => new { sm.ServiceId, sm.MasterId });
                entity.HasOne(sm => sm.Service)
                    .WithMany(s => s.ServiceMasters)
                    .HasForeignKey(sm => sm.ServiceId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(sm => sm.Master)
                    .WithMany(m => m.ServiceMasters)
                    .HasForeignKey(sm => sm.MasterId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasIndex(sm => sm.ServiceId);
                entity.HasIndex(sm => sm.MasterId);
            });
            modelBuilder.Entity<ServiceDiscount>(entity =>
            {
                entity.HasKey(sd => new { sd.ServiceId, sd.DiscountId });
                entity.HasOne(sd => sd.Service)
                    .WithMany(s => s.ServiceDiscounts)
                    .HasForeignKey(sd => sd.ServiceId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(sd => sd.Discount)
                    .WithMany()
                    .HasForeignKey(sd => sd.DiscountId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.Property(sd => sd.CreatedAt)
                    .HasDefaultValueSql("NOW()");
            });
        }
    }
}