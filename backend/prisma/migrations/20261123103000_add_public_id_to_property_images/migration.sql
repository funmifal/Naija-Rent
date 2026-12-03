-- AlterTable
ALTER TABLE "property_images" ADD COLUMN "public_id" TEXT;

-- CreateIndex
CREATE INDEX "property_images_public_id_idx" ON "property_images"("public_id");
