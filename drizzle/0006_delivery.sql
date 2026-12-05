ALTER TABLE "orders" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "orders_rider_active_idx" ON "orders" USING btree ("rider_id") WHERE "orders"."status" IN ('ready', 'out_for_delivery');--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_rider_only_delivery" CHECK ("orders"."rider_id" IS NULL OR "orders"."fulfillment" = 'delivery');