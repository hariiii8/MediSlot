CREATE TYPE "public"."hospital_application_status" AS ENUM('DRAFT', 'SUBMITTED');--> statement-breakpoint
CREATE TYPE "public"."hospital_type" AS ENUM('GENERAL_HOSPITAL', 'MULTI_SPECIALTY', 'SPECIALTY_CLINIC', 'DIAGNOSTIC_CENTER', 'MEDICAL_COLLEGE');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."schedule_exception_type" AS ENUM('LEAVE', 'HOLIDAY', 'UNAVAILABLE', 'OVERRIDE_HOURS');--> statement-breakpoint
CREATE TABLE "branch_holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"holiday_date" date NOT NULL,
	"name" varchar(160) NOT NULL,
	"reason" text,
	"is_full_day" boolean DEFAULT true NOT NULL,
	"start_time" varchar(5),
	"end_time" varchar(5),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doctor_schedule_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"doctor_branch_assignment_id" uuid NOT NULL,
	"exception_date" date NOT NULL,
	"exception_type" "schedule_exception_type" NOT NULL,
	"override_start_time" varchar(5),
	"override_end_time" varchar(5),
	"reason" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_schedule_exceptions_override_chk" CHECK ("doctor_schedule_exceptions"."exception_type" <> 'OVERRIDE_HOURS' OR ("doctor_schedule_exceptions"."override_start_time" IS NOT NULL AND "doctor_schedule_exceptions"."override_end_time" IS NOT NULL AND "doctor_schedule_exceptions"."override_end_time" > "doctor_schedule_exceptions"."override_start_time"))
);
--> statement-breakpoint
CREATE TABLE "doctor_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"doctor_branch_assignment_id" uuid NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" varchar(5) NOT NULL,
	"end_time" varchar(5) NOT NULL,
	"breaks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"effective_from" date,
	"effective_until" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_schedules_day_range_chk" CHECK ("doctor_schedules"."day_of_week" >= 0 AND "doctor_schedules"."day_of_week" <= 6),
	CONSTRAINT "doctor_schedules_time_order_chk" CHECK ("doctor_schedules"."end_time" > "doctor_schedules"."start_time")
);
--> statement-breakpoint
CREATE TABLE "staff_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid,
	"role" "staff_role" NOT NULL,
	"invited_email" varchar(320),
	"invited_phone_number" varchar(20),
	"token_hash" varchar(128) NOT NULL,
	"status" "invitation_status" DEFAULT 'PENDING' NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"accepted_by_user_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_invitations_contact_present_chk" CHECK ("staff_invitations"."invited_email" IS NOT NULL OR "staff_invitations"."invited_phone_number" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "hospital_verification_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"from_status" "hospital_verification_status" NOT NULL,
	"to_status" "hospital_verification_status" NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "hospital_type" "hospital_type" DEFAULT 'MULTI_SPECIALTY' NOT NULL;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "website_url" text;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "country" varchar(100) DEFAULT 'India' NOT NULL;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "applicant_user_id" uuid;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "authorized_representative" jsonb DEFAULT '{"name":"","designation":"","email":"","phoneNumber":""}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "supporting_documents" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "additional_notes" text;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "application_status" "hospital_application_status" DEFAULT 'SUBMITTED' NOT NULL;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hospitals" ADD COLUMN "verification_reason" text;--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD COLUMN "full_name" varchar(160) DEFAULT 'Doctor' NOT NULL;--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD COLUMN "contact_email" varchar(320);--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD COLUMN "contact_phone" varchar(20);--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD COLUMN "verification_notes" text;--> statement-breakpoint
ALTER TABLE "branch_holidays" ADD CONSTRAINT "branch_holidays_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_holidays" ADD CONSTRAINT "branch_holidays_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_branch_assignments" ADD CONSTRAINT "doctor_branch_assignments_id_hospital_uq" UNIQUE("id","hospital_id");--> statement-breakpoint
ALTER TABLE "doctor_schedule_exceptions" ADD CONSTRAINT "doctor_schedule_exceptions_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_schedule_exceptions" ADD CONSTRAINT "doctor_schedule_exceptions_assignment_hospital_fk" FOREIGN KEY ("doctor_branch_assignment_id","hospital_id") REFERENCES "public"."doctor_branch_assignments"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_schedules" ADD CONSTRAINT "doctor_schedules_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_schedules" ADD CONSTRAINT "doctor_schedules_assignment_hospital_fk" FOREIGN KEY ("doctor_branch_assignment_id","hospital_id") REFERENCES "public"."doctor_branch_assignments"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_verification_events" ADD CONSTRAINT "hospital_verification_events_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_verification_events" ADD CONSTRAINT "hospital_verification_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branch_holidays_branch_date_uq" ON "branch_holidays" USING btree ("branch_id","holiday_date");--> statement-breakpoint
CREATE INDEX "branch_holidays_hospital_date_idx" ON "branch_holidays" USING btree ("hospital_id","holiday_date");--> statement-breakpoint
CREATE INDEX "doctor_schedule_exceptions_assignment_date_idx" ON "doctor_schedule_exceptions" USING btree ("doctor_branch_assignment_id","exception_date");--> statement-breakpoint
CREATE INDEX "doctor_schedule_exceptions_hospital_id_idx" ON "doctor_schedule_exceptions" USING btree ("hospital_id");--> statement-breakpoint
CREATE INDEX "doctor_schedules_assignment_day_idx" ON "doctor_schedules" USING btree ("doctor_branch_assignment_id","day_of_week");--> statement-breakpoint
CREATE INDEX "doctor_schedules_hospital_id_idx" ON "doctor_schedules" USING btree ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invitations_token_hash_uq" ON "staff_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "staff_invitations_hospital_status_idx" ON "staff_invitations" USING btree ("hospital_id","status");--> statement-breakpoint
CREATE INDEX "hospital_verification_events_hospital_idx" ON "hospital_verification_events" USING btree ("hospital_id","created_at");--> statement-breakpoint
ALTER TABLE "hospitals" ADD CONSTRAINT "hospitals_applicant_user_id_users_id_fk" FOREIGN KEY ("applicant_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hospitals_registration_number_norm_uq" ON "hospitals" USING btree (upper(trim("registration_number")));--> statement-breakpoint
CREATE INDEX "hospitals_application_status_idx" ON "hospitals" USING btree ("application_status");--> statement-breakpoint
CREATE INDEX "hospitals_applicant_user_id_idx" ON "hospitals" USING btree ("applicant_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_profiles_reg_norm_uq" ON "doctor_profiles" USING btree (upper(trim("registration_number")));--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_full_name_nonempty_chk" CHECK (char_length(trim("doctor_profiles"."full_name")) > 0);