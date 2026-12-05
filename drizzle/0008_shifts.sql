CREATE TABLE "staff_shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_shifts_ends_after_start" CHECK ("staff_shifts"."ends_at" > "staff_shifts"."starts_at"),
	CONSTRAINT "staff_shifts_max_16h" CHECK ("staff_shifts"."ends_at" - "staff_shifts"."starts_at" <= interval '16 hours')
);
--> statement-breakpoint
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_shifts_user_start_idx" ON "staff_shifts" USING btree ("user_id","starts_at");--> statement-breakpoint
CREATE INDEX "staff_shifts_start_idx" ON "staff_shifts" USING btree ("starts_at");