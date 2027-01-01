-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PharmacyType" AS ENUM ('RETAIL', 'HOSPITAL');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('OWNER_SUBMITTED', 'INDEPENDENTLY_CHECKED');

-- CreateEnum
CREATE TYPE "StockStatus" AS ENUM ('IN_STOCK', 'LIMITED', 'OUT_OF_STOCK');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('DRUG_LICENCE', 'PHARMACIST_REGISTRATION', 'LOGO', 'PHARMACIST_PHOTO');

-- CreateTable
CREATE TABLE "admin_users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "failed_logins" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ,
    "last_login_at" TIMESTAMPTZ,
    "password_changed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_sessions" (
    "token_hash" TEXT NOT NULL,
    "admin_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "user_agent" TEXT,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "pharmacy_profile" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "tagline" TEXT NOT NULL DEFAULT '',
    "about" TEXT NOT NULL DEFAULT '',
    "type" "PharmacyType" NOT NULL DEFAULT 'RETAIL',
    "hospital_name" TEXT,
    "owner_name" TEXT NOT NULL DEFAULT '',
    "established_year" INTEGER,
    "address_line1" TEXT NOT NULL,
    "address_line2" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Uttar Pradesh',
    "pincode" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "map_url" TEXT NOT NULL DEFAULT '',
    "opening_hours" JSONB NOT NULL,
    "logo_id" UUID,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pharmacy_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacy_licence" (
    "id" SERIAL NOT NULL,
    "licence_number" TEXT NOT NULL,
    "licence_type" TEXT NOT NULL,
    "licence_holder" TEXT NOT NULL,
    "premises_address" TEXT NOT NULL,
    "issuing_authority" TEXT NOT NULL DEFAULT '',
    "issue_date" DATE,
    "valid_until" DATE,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "document_id" UUID,
    "show_document" BOOLEAN NOT NULL DEFAULT false,
    "verification" "VerificationStatus" NOT NULL DEFAULT 'OWNER_SUBMITTED',
    "verification_source" TEXT,
    "verification_reference" TEXT,
    "verified_on" DATE,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pharmacy_licence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacists" (
    "id" SERIAL NOT NULL,
    "full_name" TEXT NOT NULL,
    "registration_number" TEXT NOT NULL,
    "council" TEXT NOT NULL DEFAULT 'Uttar Pradesh Pharmacy Council',
    "qualification" TEXT NOT NULL,
    "duty_hours" TEXT NOT NULL DEFAULT '',
    "registration_valid_to" DATE,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "consent_recorded_on" DATE,
    "photo_id" UUID,
    "registration_doc_id" UUID,
    "verification" "VerificationStatus" NOT NULL DEFAULT 'OWNER_SUBMITTED',
    "verification_source" TEXT,
    "verification_reference" TEXT,
    "verified_on" DATE,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "pharmacists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicines" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "brand_name" TEXT NOT NULL,
    "generic_name" TEXT NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "composition" TEXT NOT NULL,
    "strength" TEXT NOT NULL DEFAULT '',
    "dosage_form" TEXT NOT NULL,
    "pack_size" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "prescription_required" BOOLEAN NOT NULL DEFAULT false,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "medicines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicine_stock" (
    "medicine_id" INTEGER NOT NULL,
    "status" "StockStatus" NOT NULL DEFAULT 'OUT_OF_STOCK',
    "quantity" INTEGER,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "medicine_stock_pkey" PRIMARY KEY ("medicine_id")
);

-- CreateTable
CREATE TABLE "stock_disclosure_history" (
    "id" SERIAL NOT NULL,
    "version" INTEGER NOT NULL,
    "published_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "item_count" INTEGER NOT NULL,
    "in_stock_count" INTEGER NOT NULL,
    "limited_count" INTEGER NOT NULL,
    "out_of_stock_count" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "changes" JSONB NOT NULL,
    "checksum" TEXT NOT NULL,

    CONSTRAINT "stock_disclosure_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital_pricing" (
    "id" SERIAL NOT NULL,
    "manufacturer" TEXT NOT NULL,
    "brand_name" TEXT NOT NULL,
    "generic_name" TEXT NOT NULL,
    "pack_size" TEXT NOT NULL DEFAULT '',
    "ptr" DECIMAL(12,2) NOT NULL,
    "ptc" DECIMAL(12,2) NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "hospital_pricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uploaded_documents" (
    "id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "uploaded_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT,
    "summary" TEXT NOT NULL,
    "changes" JSONB,
    "ip" TEXT,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "website_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "site_url" TEXT NOT NULL,
    "sample_mode" BOOLEAN NOT NULL DEFAULT true,
    "hero_heading" TEXT NOT NULL,
    "hero_text" TEXT NOT NULL,
    "announcement" TEXT NOT NULL DEFAULT '',
    "meta_description" TEXT NOT NULL DEFAULT '',
    "show_quantities" BOOLEAN NOT NULL DEFAULT false,
    "pricing_enabled" BOOLEAN NOT NULL DEFAULT false,
    "disclosure_interval_days" INTEGER NOT NULL DEFAULT 7,
    "disclosure_time" TEXT NOT NULL DEFAULT '20:00',
    "reminder_lead_hours" INTEGER NOT NULL DEFAULT 24,
    "reminder_email" TEXT NOT NULL DEFAULT '',
    "last_reminder_at" TIMESTAMPTZ,
    "privacy_contact_name" TEXT NOT NULL DEFAULT '',
    "privacy_contact_email" TEXT NOT NULL DEFAULT '',
    "privacy_updated_on" DATE,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "website_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE INDEX "admin_sessions_admin_id_idx" ON "admin_sessions"("admin_id");

-- CreateIndex
CREATE UNIQUE INDEX "pharmacy_licence_licence_number_key" ON "pharmacy_licence"("licence_number");

-- CreateIndex
CREATE UNIQUE INDEX "pharmacists_registration_number_key" ON "pharmacists"("registration_number");

-- CreateIndex
CREATE INDEX "medicines_is_archived_name_idx" ON "medicines"("is_archived", "name");

-- CreateIndex
CREATE UNIQUE INDEX "medicines_brand_name_strength_dosage_form_pack_size_manufac_key" ON "medicines"("brand_name", "strength", "dosage_form", "pack_size", "manufacturer");

-- CreateIndex
CREATE UNIQUE INDEX "stock_disclosure_history_version_key" ON "stock_disclosure_history"("version");

-- CreateIndex
CREATE UNIQUE INDEX "hospital_pricing_manufacturer_brand_name_pack_size_key" ON "hospital_pricing"("manufacturer", "brand_name", "pack_size");

-- CreateIndex
CREATE UNIQUE INDEX "uploaded_documents_storage_key_key" ON "uploaded_documents"("storage_key");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs"("entity");

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pharmacy_profile" ADD CONSTRAINT "pharmacy_profile_logo_id_fkey" FOREIGN KEY ("logo_id") REFERENCES "uploaded_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pharmacy_licence" ADD CONSTRAINT "pharmacy_licence_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "uploaded_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pharmacists" ADD CONSTRAINT "pharmacists_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "uploaded_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pharmacists" ADD CONSTRAINT "pharmacists_registration_doc_id_fkey" FOREIGN KEY ("registration_doc_id") REFERENCES "uploaded_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medicine_stock" ADD CONSTRAINT "medicine_stock_medicine_id_fkey" FOREIGN KEY ("medicine_id") REFERENCES "medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One pharmacy only: these tables can never hold a second row.
ALTER TABLE "pharmacy_profile" ADD CONSTRAINT "pharmacy_profile_single_row" CHECK ("id" = 1);
ALTER TABLE "website_settings" ADD CONSTRAINT "website_settings_single_row" CHECK ("id" = 1);

-- Data rules that must hold whatever code writes to the database.
ALTER TABLE "medicine_stock" ADD CONSTRAINT "medicine_stock_quantity" CHECK ("quantity" IS NULL OR "quantity" >= 0);
ALTER TABLE "hospital_pricing" ADD CONSTRAINT "hospital_pricing_positive" CHECK ("ptr" > 0 AND "ptc" > 0);
ALTER TABLE "pharmacists" ADD CONSTRAINT "pharmacists_consent" CHECK (NOT "is_published" OR "consent_recorded_on" IS NOT NULL);
ALTER TABLE "pharmacists" ADD CONSTRAINT "pharmacists_check_evidence" CHECK ("verification" = 'OWNER_SUBMITTED' OR ("verification_source" IS NOT NULL AND "verified_on" IS NOT NULL));
ALTER TABLE "pharmacy_licence" ADD CONSTRAINT "pharmacy_licence_check_evidence" CHECK ("verification" = 'OWNER_SUBMITTED' OR ("verification_source" IS NOT NULL AND "verified_on" IS NOT NULL));

-- Published disclosures and the activity history are append-only.
CREATE FUNCTION "reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;
CREATE TRIGGER "stock_disclosure_history_append_only" BEFORE UPDATE OR DELETE ON "stock_disclosure_history" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "audit_logs_append_only" BEFORE UPDATE OR DELETE ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
