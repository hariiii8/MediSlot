CREATE TYPE "public"."account_status" AS ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION');--> statement-breakpoint
CREATE TYPE "public"."currency_code" AS ENUM('INR');--> statement-breakpoint
CREATE TYPE "public"."department_status" AS ENUM('ACTIVE', 'INACTIVE', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."doctor_professional_status" AS ENUM('ACTIVE', 'ON_LEAVE', 'INACTIVE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY');--> statement-breakpoint
CREATE TYPE "public"."hospital_operational_status" AS ENUM('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."hospital_verification_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('ACTIVE', 'INVITED', 'SUSPENDED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('HOSPITAL_ADMIN', 'HOSPITAL_MANAGER', 'RECEPTIONIST', 'QUEUE_MANAGER', 'BILLING_STAFF');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"firebase_uid" varchar(128),
	"email" varchar(320),
	"phone_number" varchar(20),
	"display_name" varchar(160) NOT NULL,
	"avatar_url" text,
	"is_platform_super_admin" boolean DEFAULT false NOT NULL,
	"account_status" "account_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_display_name_nonempty_chk" CHECK (char_length(trim("users"."display_name")) > 0),
	CONSTRAINT "users_email_normalized_chk" CHECK ("users"."email" IS NULL OR "users"."email" = lower(trim("users"."email")))
);
--> statement-breakpoint
CREATE TABLE "patient_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"relationship_to_user" varchar(40) DEFAULT 'SELF' NOT NULL,
	"is_primary_profile" boolean DEFAULT true NOT NULL,
	"date_of_birth" date,
	"gender" "gender",
	"address" jsonb,
	"emergency_contact" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patient_profiles_full_name_nonempty_chk" CHECK (char_length(trim("patient_profiles"."full_name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hospitals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"registration_number" varchar(100) NOT NULL,
	"description" text,
	"contact_email" varchar(320) NOT NULL,
	"contact_phone" varchar(20) NOT NULL,
	"address" text NOT NULL,
	"city" varchar(100) NOT NULL,
	"state" varchar(100) NOT NULL,
	"postal_code" varchar(20) NOT NULL,
	"verification_status" "hospital_verification_status" DEFAULT 'PENDING' NOT NULL,
	"operational_status" "hospital_operational_status" DEFAULT 'INACTIVE' NOT NULL,
	"verified_by_user_id" uuid,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospitals_name_nonempty_chk" CHECK (char_length(trim("hospitals"."name")) > 0),
	CONSTRAINT "hospitals_slug_lowercase_chk" CHECK ("hospitals"."slug" = lower(trim("hospitals"."slug")) AND char_length("hospitals"."slug") > 0)
);
--> statement-breakpoint
CREATE TABLE "hospital_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"name" varchar(200) NOT NULL,
	"branch_code" varchar(40) NOT NULL,
	"address" text NOT NULL,
	"city" varchar(100) NOT NULL,
	"state" varchar(100) NOT NULL,
	"postal_code" varchar(20) NOT NULL,
	"contact_phone" varchar(20) NOT NULL,
	"timezone" varchar(64) DEFAULT 'Asia/Kolkata' NOT NULL,
	"operating_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospital_branches_name_nonempty_chk" CHECK (char_length(trim("hospital_branches"."name")) > 0),
	CONSTRAINT "hospital_branches_code_nonempty_chk" CHECK (char_length(trim("hospital_branches"."branch_code")) > 0)
);
--> statement-breakpoint
CREATE TABLE "branch_departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"hospital_department_id" uuid NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "department_catalog" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(60) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"default_specialties" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "department_catalog_name_nonempty_chk" CHECK (char_length(trim("department_catalog"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hospital_departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"catalog_department_id" uuid,
	"code" varchar(60) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"specialties" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "department_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospital_departments_name_nonempty_chk" CHECK (char_length(trim("hospital_departments"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "doctor_branch_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"hospital_department_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"consultation_fee_paise" integer NOT NULL,
	"consultation_fee_currency" "currency_code" DEFAULT 'INR' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_branch_consultation_fee_nonneg_chk" CHECK ("doctor_branch_assignments"."consultation_fee_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "doctor_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"registration_number" varchar(100) NOT NULL,
	"qualifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"specialties" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"biography" text,
	"experience_years" integer DEFAULT 0 NOT NULL,
	"profile_image_url" text,
	"professional_status" "doctor_professional_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_profiles_experience_nonneg_chk" CHECK ("doctor_profiles"."experience_years" >= 0)
);
--> statement-breakpoint
CREATE TABLE "staff_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid,
	"role" "staff_role" NOT NULL,
	"membership_status" "membership_status" DEFAULT 'ACTIVE' NOT NULL,
	"granted_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "token_fee_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hospital_id" uuid,
	"branch_id" uuid,
	"hospital_department_id" uuid,
	"doctor_id" uuid,
	"policy_name" varchar(120) NOT NULL,
	"token_booking_fee_paise" integer NOT NULL,
	"currency" "currency_code" DEFAULT 'INR' NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_until" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "token_fee_policies_amount_nonneg_chk" CHECK ("token_fee_policies"."token_booking_fee_paise" >= 0),
	CONSTRAINT "token_fee_policies_effective_window_chk" CHECK ("token_fee_policies"."effective_until" IS NULL OR "token_fee_policies"."effective_until" > "token_fee_policies"."effective_from"),
	CONSTRAINT "token_fee_policies_scope_requires_hospital_chk" CHECK (("token_fee_policies"."branch_id" IS NULL AND "token_fee_policies"."hospital_department_id" IS NULL) OR "token_fee_policies"."hospital_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"hospital_id" uuid,
	"action" varchar(120) NOT NULL,
	"resource_type" varchar(80) NOT NULL,
	"resource_id" varchar(120) NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"request_id" varchar(120) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patient_profiles" ADD CONSTRAINT "patient_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospitals" ADD CONSTRAINT "hospitals_verified_by_user_id_users_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_branches" ADD CONSTRAINT "hospital_branches_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_departments" ADD CONSTRAINT "branch_departments_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_departments" ADD CONSTRAINT "branch_departments_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_departments" ADD CONSTRAINT "branch_departments_dept_hospital_fk" FOREIGN KEY ("hospital_department_id","hospital_id") REFERENCES "public"."hospital_departments"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_departments" ADD CONSTRAINT "hospital_departments_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_departments" ADD CONSTRAINT "hospital_departments_catalog_department_id_department_catalog_id_fk" FOREIGN KEY ("catalog_department_id") REFERENCES "public"."department_catalog"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_branch_assignments" ADD CONSTRAINT "doctor_branch_assignments_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_branch_assignments" ADD CONSTRAINT "doctor_branch_assignments_doctor_id_doctor_profiles_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctor_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_branch_assignments" ADD CONSTRAINT "doctor_branch_assignments_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_branch_assignments" ADD CONSTRAINT "doctor_branch_assignments_dept_hospital_fk" FOREIGN KEY ("hospital_department_id","hospital_id") REFERENCES "public"."hospital_departments"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_memberships" ADD CONSTRAINT "staff_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_memberships" ADD CONSTRAINT "staff_memberships_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_memberships" ADD CONSTRAINT "staff_memberships_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_memberships" ADD CONSTRAINT "staff_memberships_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_fee_policies" ADD CONSTRAINT "token_fee_policies_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_fee_policies" ADD CONSTRAINT "token_fee_policies_doctor_id_doctor_profiles_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctor_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_fee_policies" ADD CONSTRAINT "token_fee_policies_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_fee_policies" ADD CONSTRAINT "token_fee_policies_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_fee_policies" ADD CONSTRAINT "token_fee_policies_dept_hospital_fk" FOREIGN KEY ("hospital_department_id","hospital_id") REFERENCES "public"."hospital_departments"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "users_firebase_uid_uq" ON "users" USING btree ("firebase_uid") WHERE "users"."firebase_uid" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uq" ON "users" USING btree ("email") WHERE "users"."email" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_number_uq" ON "users" USING btree ("phone_number") WHERE "users"."phone_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "users_account_status_idx" ON "users" USING btree ("account_status");--> statement-breakpoint
CREATE INDEX "patient_profiles_user_id_idx" ON "patient_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_profiles_primary_user_uq" ON "patient_profiles" USING btree ("user_id") WHERE "patient_profiles"."is_primary_profile" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "hospitals_slug_uq" ON "hospitals" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "hospitals_registration_number_uq" ON "hospitals" USING btree ("registration_number");--> statement-breakpoint
CREATE INDEX "hospitals_verification_status_idx" ON "hospitals" USING btree ("verification_status");--> statement-breakpoint
CREATE INDEX "hospitals_operational_status_idx" ON "hospitals" USING btree ("operational_status");--> statement-breakpoint
CREATE INDEX "hospitals_city_idx" ON "hospitals" USING btree ("city");--> statement-breakpoint
CREATE UNIQUE INDEX "hospital_branches_hospital_code_uq" ON "hospital_branches" USING btree ("hospital_id","branch_code");--> statement-breakpoint
CREATE UNIQUE INDEX "hospital_branches_id_hospital_uq" ON "hospital_branches" USING btree ("id","hospital_id");--> statement-breakpoint
CREATE INDEX "hospital_branches_hospital_id_idx" ON "hospital_branches" USING btree ("hospital_id");--> statement-breakpoint
CREATE INDEX "hospital_branches_city_idx" ON "hospital_branches" USING btree ("city");--> statement-breakpoint
CREATE UNIQUE INDEX "branch_departments_branch_dept_uq" ON "branch_departments" USING btree ("branch_id","hospital_department_id");--> statement-breakpoint
CREATE INDEX "branch_departments_hospital_id_idx" ON "branch_departments" USING btree ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "department_catalog_code_uq" ON "department_catalog" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "hospital_departments_hospital_code_uq" ON "hospital_departments" USING btree ("hospital_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "hospital_departments_id_hospital_uq" ON "hospital_departments" USING btree ("id","hospital_id");--> statement-breakpoint
CREATE INDEX "hospital_departments_hospital_id_idx" ON "hospital_departments" USING btree ("hospital_id");--> statement-breakpoint
CREATE INDEX "hospital_departments_status_idx" ON "hospital_departments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_branch_assignments_active_uq" ON "doctor_branch_assignments" USING btree ("doctor_id","branch_id","hospital_department_id") WHERE "doctor_branch_assignments"."is_active" = true;--> statement-breakpoint
CREATE INDEX "doctor_branch_assignments_hospital_id_idx" ON "doctor_branch_assignments" USING btree ("hospital_id");--> statement-breakpoint
CREATE INDEX "doctor_branch_assignments_doctor_id_idx" ON "doctor_branch_assignments" USING btree ("doctor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_profiles_user_id_uq" ON "doctor_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_profiles_registration_number_uq" ON "doctor_profiles" USING btree ("registration_number");--> statement-breakpoint
CREATE INDEX "doctor_profiles_status_idx" ON "doctor_profiles" USING btree ("professional_status");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_memberships_active_branch_uq" ON "staff_memberships" USING btree ("user_id","hospital_id","branch_id","role") WHERE "staff_memberships"."membership_status" = 'ACTIVE' AND "staff_memberships"."branch_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_memberships_active_hospital_uq" ON "staff_memberships" USING btree ("user_id","hospital_id","role") WHERE "staff_memberships"."membership_status" = 'ACTIVE' AND "staff_memberships"."branch_id" IS NULL;--> statement-breakpoint
CREATE INDEX "staff_memberships_hospital_id_idx" ON "staff_memberships" USING btree ("hospital_id");--> statement-breakpoint
CREATE INDEX "staff_memberships_user_id_idx" ON "staff_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "token_fee_policies_hospital_active_idx" ON "token_fee_policies" USING btree ("hospital_id","is_active");--> statement-breakpoint
CREATE INDEX "token_fee_policies_doctor_idx" ON "token_fee_policies" USING btree ("doctor_id");--> statement-breakpoint
CREATE INDEX "audit_logs_hospital_created_idx" ON "audit_logs" USING btree ("hospital_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_created_idx" ON "audit_logs" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "audit_logs_request_id_idx" ON "audit_logs" USING btree ("request_id");