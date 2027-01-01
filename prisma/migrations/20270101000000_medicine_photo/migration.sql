-- Add an optional photo to each medicine, reusing the existing uploaded_documents table.
ALTER TYPE "DocumentKind" ADD VALUE 'MEDICINE_PHOTO';

ALTER TABLE "medicines" ADD COLUMN "photo_id" UUID;

ALTER TABLE "medicines" ADD CONSTRAINT "medicines_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "uploaded_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
