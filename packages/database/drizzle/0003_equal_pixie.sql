CREATE TYPE "public"."appointment_reservation_status" AS ENUM('HELD', 'CONFIRMED', 'RELEASED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."appointment_status" AS ENUM('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'RESCHEDULED', 'COMPLETED', 'NO_SHOW', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."qr_pass_status" AS ENUM('ACTIVE', 'INVALIDATED', 'EXPIRED', 'USED');--> statement-breakpoint
CREATE TABLE "appointment_idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"appointment_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointment_qr_passes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"appointment_id" uuid NOT NULL,
	"pass_token" text NOT NULL,
	"token_signature" text NOT NULL,
	"status" "qr_pass_status" DEFAULT 'ACTIVE' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"invalidated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointment_slot_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"appointment_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"appointment_date" text NOT NULL,
	"slot_start_time" text NOT NULL,
	"slot_end_time" text NOT NULL,
	"status" "appointment_reservation_status" DEFAULT 'CONFIRMED' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointment_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"appointment_id" uuid NOT NULL,
	"from_status" "appointment_status",
	"to_status" "appointment_status" NOT NULL,
	"changed_by_user_id" uuid,
	"reason" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointment_token_sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"appointment_date" text NOT NULL,
	"last_token_number" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_reference" text NOT NULL,
	"user_id" uuid NOT NULL,
	"patient_profile_id" uuid NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"hospital_department_id" uuid NOT NULL,
	"doctor_id" uuid NOT NULL,
	"appointment_date" text NOT NULL,
	"slot_start_time" text NOT NULL,
	"slot_end_time" text NOT NULL,
	"slot_start_utc" timestamp with time zone NOT NULL,
	"slot_end_utc" timestamp with time zone NOT NULL,
	"branch_timezone" text NOT NULL,
	"token_number" integer NOT NULL,
	"status" "appointment_status" DEFAULT 'CONFIRMED' NOT NULL,
	"token_booking_fee_paise" integer NOT NULL,
	"consultation_fee_paise" integer NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"rescheduled_from_appointment_id" uuid,
	"rescheduled_to_appointment_id" uuid,
	"cancellation_reason" text,
	"cancelled_at" timestamp with time zone,
	"reservation_expires_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointment_idempotency_keys" ADD CONSTRAINT "appointment_idempotency_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_idempotency_keys" ADD CONSTRAINT "appointment_idempotency_keys_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_qr_passes" ADD CONSTRAINT "appointment_qr_passes_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_slot_reservations" ADD CONSTRAINT "appointment_slot_reservations_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_slot_reservations" ADD CONSTRAINT "appointment_slot_reservations_doctor_id_doctor_profiles_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctor_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_slot_reservations" ADD CONSTRAINT "appointment_slot_reservations_branch_id_hospital_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."hospital_branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_status_history" ADD CONSTRAINT "appointment_status_history_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_status_history" ADD CONSTRAINT "appointment_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_token_sequences" ADD CONSTRAINT "appointment_token_sequences_branch_id_hospital_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."hospital_branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment_token_sequences" ADD CONSTRAINT "appointment_token_sequences_doctor_id_doctor_profiles_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctor_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_profile_id_patient_profiles_id_fk" FOREIGN KEY ("patient_profile_id") REFERENCES "public"."patient_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_branch_id_hospital_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."hospital_branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_hospital_department_id_hospital_departments_id_fk" FOREIGN KEY ("hospital_department_id") REFERENCES "public"."hospital_departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_doctor_profiles_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctor_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_idempotency_user_key_idx" ON "appointment_idempotency_keys" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_qr_passes_appointment_idx" ON "appointment_qr_passes" USING btree ("appointment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_qr_passes_token_idx" ON "appointment_qr_passes" USING btree ("pass_token");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_slot_reservations_active_slot_idx" ON "appointment_slot_reservations" USING btree ("doctor_id","branch_id","appointment_date","slot_start_time") WHERE "appointment_slot_reservations"."status" IN ('HELD', 'CONFIRMED');--> statement-breakpoint
CREATE INDEX "appointment_slot_reservations_appointment_idx" ON "appointment_slot_reservations" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "appointment_status_history_appointment_idx" ON "appointment_status_history" USING btree ("appointment_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_token_sequences_scope_idx" ON "appointment_token_sequences" USING btree ("branch_id","doctor_id","appointment_date");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_booking_reference_idx" ON "appointments" USING btree ("booking_reference");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_doctor_date_token_idx" ON "appointments" USING btree ("doctor_id","appointment_date","token_number");--> statement-breakpoint
CREATE INDEX "appointments_user_created_idx" ON "appointments" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "appointments_patient_date_idx" ON "appointments" USING btree ("patient_profile_id","appointment_date");--> statement-breakpoint
CREATE INDEX "appointments_branch_date_idx" ON "appointments" USING btree ("branch_id","appointment_date");