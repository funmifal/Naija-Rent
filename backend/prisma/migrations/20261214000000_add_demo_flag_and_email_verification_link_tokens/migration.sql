-- AlterTable
ALTER TABLE "users" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "email_verification_link_tokens" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" DATETIME NOT NULL,
    "used_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "email_verification_link_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "email_verification_link_tokens_token_hash_key" ON "email_verification_link_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "email_verification_link_tokens_user_id_expires_at_idx" ON "email_verification_link_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "email_verification_link_tokens_user_id_used_at_idx" ON "email_verification_link_tokens"("user_id", "used_at");
