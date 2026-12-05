ALTER TABLE "notifications" DROP CONSTRAINT "notifications_kind_valid";--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD COLUMN "client_request_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_tx_client_request_unique" ON "wallet_transactions" USING btree ("client_request_id") WHERE "wallet_transactions"."client_request_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_valid" CHECK ("notifications"."kind" IN ('status', 'paid', 'cancelled', 'wallet'));--> statement-breakpoint
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_prep_nonnegative" CHECK ("store_settings"."prep_lead_minutes" >= 0);--> statement-breakpoint
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_days_ahead_range" CHECK ("store_settings"."days_ahead" BETWEEN 1 AND 7);--> statement-breakpoint
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_max_per_slot_positive" CHECK ("store_settings"."max_orders_per_slot" >= 1);