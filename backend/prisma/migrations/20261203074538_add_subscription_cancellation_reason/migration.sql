-- RedefineTables
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_subscriptions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "origin_payment_id" TEXT,
    "plan_tier" TEXT NOT NULL DEFAULT 'PRO',
    "billing_cycle" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "flutterwave_subscription_id" TEXT,
    "flutterwave_plan_id" TEXT,
    "current_period_start" DATETIME NOT NULL,
    "current_period_end" DATETIME NOT NULL,
    "auto_renew" BOOLEAN NOT NULL DEFAULT true,
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_at" DATETIME,
    "cancellation_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "subscriptions_origin_payment_id_fkey" FOREIGN KEY ("origin_payment_id") REFERENCES "payments" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_subscriptions" ("amount", "auto_renew", "billing_cycle", "cancelled_at", "created_at", "currency", "current_period_end", "current_period_start", "flutterwave_plan_id", "flutterwave_subscription_id", "id", "origin_payment_id", "plan_tier", "status", "updated_at", "user_id") SELECT "amount", "auto_renew", "billing_cycle", "cancelled_at", "created_at", "currency", "current_period_end", "current_period_start", "flutterwave_plan_id", "flutterwave_subscription_id", "id", "origin_payment_id", "plan_tier", "status", "updated_at", "user_id" FROM "subscriptions";
DROP TABLE "subscriptions";
ALTER TABLE "new_subscriptions" RENAME TO "subscriptions";
CREATE UNIQUE INDEX "subscriptions_flutterwave_subscription_id_key" ON "subscriptions"("flutterwave_subscription_id");
CREATE INDEX "subscriptions_user_id_status_idx" ON "subscriptions"("user_id", "status");
CREATE INDEX "subscriptions_current_period_end_idx" ON "subscriptions"("current_period_end");
PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
