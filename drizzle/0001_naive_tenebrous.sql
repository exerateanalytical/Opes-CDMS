CREATE TABLE "clinical_invoices" (
	"id" serial PRIMARY KEY NOT NULL,
	"invoice_number" text NOT NULL,
	"verification_code" text NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"encounter_number" text DEFAULT '' NOT NULL,
	"source_document_uid" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"currency" text DEFAULT 'XAF' NOT NULL,
	"subtotal_cents" integer DEFAULT 0 NOT NULL,
	"discount_cents" integer DEFAULT 0 NOT NULL,
	"tax_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer DEFAULT 0 NOT NULL,
	"paid_cents" integer DEFAULT 0 NOT NULL,
	"payment_method" text DEFAULT 'CASH' NOT NULL,
	"insurance_provider" text DEFAULT '' NOT NULL,
	"insurance_coverage_pct" integer DEFAULT 0 NOT NULL,
	"cashier_name" text DEFAULT '' NOT NULL,
	"cashier_email" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"paid_at" timestamp,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "clinical_invoices_invoice_number_unique" UNIQUE("invoice_number"),
	CONSTRAINT "clinical_invoices_verification_code_unique" UNIQUE("verification_code")
);
--> statement-breakpoint
CREATE TABLE "invoice_line_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"invoice_id" integer NOT NULL,
	"item_type" text DEFAULT 'CONSULTATION' NOT NULL,
	"item_code" text DEFAULT '' NOT NULL,
	"description" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price_cents" integer DEFAULT 0 NOT NULL,
	"line_total_cents" integer DEFAULT 0 NOT NULL,
	"dispensed_qty" integer DEFAULT 0 NOT NULL,
	"dispensed_at" timestamp,
	"dispensed_by_name" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patient_notices" (
	"id" serial PRIMARY KEY NOT NULL,
	"notice_uid" text NOT NULL,
	"channel" text DEFAULT 'WHATSAPP' NOT NULL,
	"notice_type" text DEFAULT 'APPOINTMENT' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"recipient_phone" text DEFAULT '' NOT NULL,
	"message_text" text NOT NULL,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"external_url" text DEFAULT '' NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"sent_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "patient_notices_notice_uid_unique" UNIQUE("notice_uid")
);
--> statement-breakpoint
CREATE TABLE "pharmacy_catalog" (
	"id" serial PRIMARY KEY NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"generic_name" text DEFAULT '' NOT NULL,
	"dosage_form" text DEFAULT 'Tablet' NOT NULL,
	"strength" text DEFAULT '' NOT NULL,
	"unit_price_cents" integer DEFAULT 0 NOT NULL,
	"stock_qty" integer DEFAULT 0 NOT NULL,
	"reorder_level" integer DEFAULT 20 NOT NULL,
	"batch_number" text DEFAULT '' NOT NULL,
	"expiry_date" text DEFAULT '' NOT NULL,
	"requires_prescription" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pharmacy_catalog_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE "pharmacy_dispensings" (
	"id" serial PRIMARY KEY NOT NULL,
	"dispense_uid" text NOT NULL,
	"invoice_id" integer,
	"source_document_uid" text DEFAULT '' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"medication_name" text NOT NULL,
	"sku" text DEFAULT '' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"dosage_instructions" text DEFAULT '' NOT NULL,
	"pharmacist_name" text DEFAULT '' NOT NULL,
	"pharmacist_email" text DEFAULT '' NOT NULL,
	"verification_code" text DEFAULT '' NOT NULL,
	"dispensed_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pharmacy_dispensings_dispense_uid_unique" UNIQUE("dispense_uid")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "staff_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_hash" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "pin_hash" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_line_items" ADD CONSTRAINT "invoice_line_items_invoice_id_clinical_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."clinical_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_clinical_invoices_mrn" ON "clinical_invoices" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_clinical_invoices_status" ON "clinical_invoices" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_invoice_lines_invoice" ON "invoice_line_items" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_patient_notices_mrn" ON "patient_notices" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_patient_notices_sent" ON "patient_notices" USING btree ("sent_at");--> statement-breakpoint
CREATE INDEX "idx_pharmacy_catalog_name" ON "pharmacy_catalog" USING btree ("name");--> statement-breakpoint
CREATE INDEX "idx_dispensings_mrn" ON "pharmacy_dispensings" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_dispensings_invoice" ON "pharmacy_dispensings" USING btree ("invoice_id");