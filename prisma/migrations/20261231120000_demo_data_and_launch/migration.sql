-- Demo data is marked on every record, so it can be labelled, removed, and kept off a live website.
-- Rows that already exist were loaded by the seed, so they are all marked as demo.
ALTER TABLE "pharmacy_profile" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "pharmacy_licence" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "pharmacists" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "medicines" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "hospital_pricing" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "stock_disclosure_history" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "uploaded_documents" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "pharmacy_profile" ALTER COLUMN "is_demo" SET DEFAULT false;
ALTER TABLE "pharmacy_licence" ALTER COLUMN "is_demo" SET DEFAULT false;
ALTER TABLE "pharmacists" ALTER COLUMN "is_demo" SET DEFAULT false;
ALTER TABLE "medicines" ALTER COLUMN "is_demo" SET DEFAULT false;
ALTER TABLE "hospital_pricing" ALTER COLUMN "is_demo" SET DEFAULT false;
ALTER TABLE "stock_disclosure_history" ALTER COLUMN "is_demo" SET DEFAULT false;
ALTER TABLE "uploaded_documents" ALTER COLUMN "is_demo" SET DEFAULT false;

-- Going live needs a record of who read the signed order and who confirmed the website.
ALTER TABLE "website_settings" RENAME COLUMN "sample_mode" TO "demo_mode";
UPDATE "website_settings" SET "demo_mode" = true;
ALTER TABLE "website_settings"
  ADD COLUMN "order_reference" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "order_source" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "order_checked_on" DATE,
  ADD COLUMN "confirmed_by" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "confirmation_reference" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "confirmed_on" DATE,
  ADD COLUMN "launched_at" TIMESTAMPTZ,
  ADD CONSTRAINT "website_settings_live_evidence" CHECK (
    "demo_mode" OR ("order_reference" <> '' AND "order_source" <> '' AND "order_checked_on" IS NOT NULL
      AND "confirmed_by" <> '' AND "confirmation_reference" <> '' AND "confirmed_on" IS NOT NULL)
  );

-- One licence record. It lists each licence number with its form, such as Form 20 and Form 21.
ALTER TABLE "pharmacy_licence" ADD COLUMN "numbers" JSONB NOT NULL DEFAULT '[]';
UPDATE "pharmacy_licence" SET "numbers" = (
  SELECT jsonb_agg(jsonb_build_object('type', l."licence_type", 'number', l."licence_number") ORDER BY l."id") FROM "pharmacy_licence" l
);
DELETE FROM "pharmacy_licence" WHERE "id" <> (SELECT min("id") FROM "pharmacy_licence");
UPDATE "pharmacy_licence" SET "id" = 1;
ALTER TABLE "pharmacy_licence" DROP COLUMN "licence_number", DROP COLUMN "licence_type";
ALTER TABLE "pharmacy_licence" ALTER COLUMN "numbers" DROP DEFAULT, ALTER COLUMN "id" SET DEFAULT 1;
DROP SEQUENCE "pharmacy_licence_id_seq";
ALTER TABLE "pharmacy_licence" ADD CONSTRAINT "pharmacy_licence_single_row" CHECK ("id" = 1);
ALTER TABLE "pharmacy_licence" ADD CONSTRAINT "pharmacy_licence_has_number" CHECK (jsonb_array_length("numbers") > 0);
