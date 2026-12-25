CREATE TABLE "cashier_shift_closes" (
	"id" serial PRIMARY KEY NOT NULL,
	"shift_uid" text NOT NULL,
	"cashier_name" text DEFAULT '' NOT NULL,
	"cashier_email" text DEFAULT '' NOT NULL,
	"shift_label" text DEFAULT 'Day' NOT NULL,
	"currency" text DEFAULT 'XAF' NOT NULL,
	"opened_at" timestamp NOT NULL,
	"closed_at" timestamp DEFAULT now() NOT NULL,
	"invoice_count" integer DEFAULT 0 NOT NULL,
	"cash_expected_cents" integer DEFAULT 0 NOT NULL,
	"mobile_money_expected_cents" integer DEFAULT 0 NOT NULL,
	"card_expected_cents" integer DEFAULT 0 NOT NULL,
	"insurance_expected_cents" integer DEFAULT 0 NOT NULL,
	"bank_transfer_expected_cents" integer DEFAULT 0 NOT NULL,
	"total_expected_cents" integer DEFAULT 0 NOT NULL,
	"cash_counted_cents" integer DEFAULT 0 NOT NULL,
	"variance_cents" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"verification_code" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "cashier_shift_closes_shift_uid_unique" UNIQUE("shift_uid")
);
--> statement-breakpoint
CREATE TABLE "diagnostic_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_uid" text NOT NULL,
	"modality" text DEFAULT 'LAB' NOT NULL,
	"test_code" text DEFAULT '' NOT NULL,
	"test_name" text NOT NULL,
	"priority" text DEFAULT 'ROUTINE' NOT NULL,
	"specimen_type" text DEFAULT '' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"encounter_number" text DEFAULT '' NOT NULL,
	"department_code" text DEFAULT 'LAB' NOT NULL,
	"ordering_clinician_name" text DEFAULT '' NOT NULL,
	"ordering_clinician_email" text DEFAULT '' NOT NULL,
	"clinical_indication" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'ORDERED' NOT NULL,
	"specimen_collected_by" text DEFAULT '' NOT NULL,
	"specimen_collected_at" timestamp,
	"performed_by_name" text DEFAULT '' NOT NULL,
	"result_summary" text DEFAULT '' NOT NULL,
	"result_values" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"critical_flag" boolean DEFAULT false NOT NULL,
	"attachment_data_url" text DEFAULT '' NOT NULL,
	"attachment_file_name" text DEFAULT '' NOT NULL,
	"resulted_at" timestamp,
	"reviewed_by_name" text DEFAULT '' NOT NULL,
	"reviewed_by_email" text DEFAULT '' NOT NULL,
	"reviewed_at" timestamp,
	"review_note" text DEFAULT '' NOT NULL,
	"linked_invoice_id" integer,
	"linked_notice_uid" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "diagnostic_orders_order_uid_unique" UNIQUE("order_uid")
);
--> statement-breakpoint
CREATE INDEX "idx_shift_closes_cashier" ON "cashier_shift_closes" USING btree ("cashier_email");--> statement-breakpoint
CREATE INDEX "idx_shift_closes_closed_at" ON "cashier_shift_closes" USING btree ("closed_at");--> statement-breakpoint
CREATE INDEX "idx_diag_orders_mrn" ON "diagnostic_orders" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_diag_orders_status" ON "diagnostic_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_diag_orders_critical" ON "diagnostic_orders" USING btree ("critical_flag");