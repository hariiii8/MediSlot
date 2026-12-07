CREATE TABLE "user_active_contexts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"branch_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_active_contexts" ADD CONSTRAINT "user_active_contexts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_active_contexts" ADD CONSTRAINT "user_active_contexts_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_active_contexts" ADD CONSTRAINT "user_active_contexts_branch_hospital_fk" FOREIGN KEY ("branch_id","hospital_id") REFERENCES "public"."hospital_branches"("id","hospital_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_active_contexts_hospital_id_idx" ON "user_active_contexts" USING btree ("hospital_id");