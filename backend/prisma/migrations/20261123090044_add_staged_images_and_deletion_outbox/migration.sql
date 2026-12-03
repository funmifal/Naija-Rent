-- CreateTable
CREATE TABLE "staged_property_images" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "property_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "image_url" TEXT NOT NULL,
    "public_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "staged_property_images_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "staged_property_images_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "storage_deletion_outbox" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "public_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "staged_property_images_property_id_idx" ON "staged_property_images"("property_id");

-- CreateIndex
CREATE INDEX "staged_property_images_owner_id_idx" ON "staged_property_images"("owner_id");

-- CreateIndex
CREATE INDEX "staged_property_images_image_url_idx" ON "staged_property_images"("image_url");

-- CreateIndex
CREATE INDEX "storage_deletion_outbox_status_created_at_idx" ON "storage_deletion_outbox"("status", "created_at");
