CREATE TABLE "capture_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_uid" text NOT NULL,
	"source_type" text DEFAULT 'SCANNER_BATCH' NOT NULL,
	"source_label" text DEFAULT '' NOT NULL,
	"original_file_name" text DEFAULT '' NOT NULL,
	"total_pages" integer DEFAULT 0 NOT NULL,
	"split_count" integer DEFAULT 0 NOT NULL,
	"indexed_count" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'INDEXING' NOT NULL,
	"uploaded_by_name" text DEFAULT '' NOT NULL,
	"uploaded_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "capture_batches_batch_uid_unique" UNIQUE("batch_uid")
);
--> statement-breakpoint
CREATE TABLE "capture_queue_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"item_uid" text NOT NULL,
	"page_range" text DEFAULT '1' NOT NULL,
	"page_count" integer DEFAULT 1 NOT NULL,
	"detected_separator_code" text DEFAULT '' NOT NULL,
	"extracted_mrn" text DEFAULT '' NOT NULL,
	"extracted_patient_name" text DEFAULT '' NOT NULL,
	"suggested_category" text DEFAULT 'SCANNED_CONSENT' NOT NULL,
	"suggested_department" text DEFAULT 'ADMIN' NOT NULL,
	"suggested_title" text DEFAULT '' NOT NULL,
	"ocr_text" text DEFAULT '' NOT NULL,
	"storage_driver" text DEFAULT 'local' NOT NULL,
	"storage_key" text DEFAULT '' NOT NULL,
	"file_data_base64" text DEFAULT '' NOT NULL,
	"mime_type" text DEFAULT 'application/pdf' NOT NULL,
	"file_size_bytes" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'NEEDS_INDEXING' NOT NULL,
	"assigned_to_email" text DEFAULT '' NOT NULL,
	"indexed_vault_file_id" integer,
	"indexed_by_name" text DEFAULT '' NOT NULL,
	"indexed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "capture_queue_items_item_uid_unique" UNIQUE("item_uid")
);
--> statement-breakpoint
CREATE TABLE "chart_deficiencies" (
	"id" serial PRIMARY KEY NOT NULL,
	"deficiency_code" text NOT NULL,
	"patient_mrn" text NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"encounter_number" text DEFAULT '' NOT NULL,
	"department_code" text DEFAULT 'ADMIN' NOT NULL,
	"rule_id" integer,
	"deficiency_type" text DEFAULT 'MISSING_DOCUMENT' NOT NULL,
	"template_code" text DEFAULT '' NOT NULL,
	"template_title" text DEFAULT '' NOT NULL,
	"document_id" integer,
	"assigned_to_email" text DEFAULT '' NOT NULL,
	"assigned_to_name" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"priority" text DEFAULT 'ROUTINE' NOT NULL,
	"due_at" timestamp,
	"resolved_at" timestamp,
	"resolved_by_name" text DEFAULT '' NOT NULL,
	"resolution_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chart_deficiencies_deficiency_code_unique" UNIQUE("deficiency_code")
);
--> statement-breakpoint
CREATE TABLE "chart_deficiency_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"encounter_type" text DEFAULT 'INPATIENT' NOT NULL,
	"department_code" text DEFAULT 'ADMIN' NOT NULL,
	"required_template_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"require_finalized" boolean DEFAULT true NOT NULL,
	"require_cosign" boolean DEFAULT false NOT NULL,
	"sla_hours" integer DEFAULT 48 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chart_deficiency_rules_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "disposition_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"disposition_code" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" integer NOT NULL,
	"target_uid" text DEFAULT '' NOT NULL,
	"target_title" text DEFAULT '' NOT NULL,
	"department_code" text DEFAULT 'ADMIN' NOT NULL,
	"retention_until" timestamp,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"reason" text DEFAULT 'Scheduled retention expiration' NOT NULL,
	"first_approver_name" text DEFAULT '' NOT NULL,
	"first_approver_email" text DEFAULT '' NOT NULL,
	"first_approved_at" timestamp,
	"second_approver_name" text DEFAULT '' NOT NULL,
	"second_approver_email" text DEFAULT '' NOT NULL,
	"second_approved_at" timestamp,
	"destroyed_at" timestamp,
	"certificate_code" text DEFAULT '' NOT NULL,
	"certificate_hash" text DEFAULT '' NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "disposition_requests_disposition_code_unique" UNIQUE("disposition_code")
);
--> statement-breakpoint
CREATE TABLE "document_acls" (
	"id" serial PRIMARY KEY NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" integer NOT NULL,
	"grantee_type" text DEFAULT 'USER_EMAIL' NOT NULL,
	"grantee_value" text NOT NULL,
	"permission" text DEFAULT 'VIEW' NOT NULL,
	"is_restricted_mode" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp,
	"reason" text DEFAULT '' NOT NULL,
	"granted_by_name" text DEFAULT '' NOT NULL,
	"granted_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_type" text NOT NULL,
	"source_id" integer NOT NULL,
	"target_type" text NOT NULL,
	"target_id" integer NOT NULL,
	"relation_type" text DEFAULT 'SUPPORTS' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pki_certificates" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"common_name" text NOT NULL,
	"organization" text NOT NULL,
	"serial_number" text NOT NULL,
	"fingerprint_sha256" text NOT NULL,
	"algorithm" text DEFAULT 'RSA-2048-SHA256' NOT NULL,
	"certificate_pem" text NOT NULL,
	"public_key_pem" text NOT NULL,
	"private_key_pem" text NOT NULL,
	"valid_from" timestamp NOT NULL,
	"valid_until" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pki_certificates_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "routing_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"trigger_event" text DEFAULT 'VAULT_UPLOAD' NOT NULL,
	"condition_dept" text DEFAULT 'ALL' NOT NULL,
	"condition_category" text DEFAULT 'ALL' NOT NULL,
	"condition_tag" text DEFAULT '' NOT NULL,
	"condition_missing_mrn" boolean DEFAULT false NOT NULL,
	"sla_hours" integer DEFAULT 24 NOT NULL,
	"action_type" text DEFAULT 'CREATE_ESCALATION_TASK' NOT NULL,
	"action_target" text DEFAULT 'ADMIN' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_run_at" timestamp,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "routing_rules_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "routing_tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_code" text NOT NULL,
	"rule_id" integer,
	"rule_name" text DEFAULT '' NOT NULL,
	"target_type" text NOT NULL,
	"target_id" integer NOT NULL,
	"target_label" text DEFAULT '' NOT NULL,
	"assigned_role" text DEFAULT 'ADMIN' NOT NULL,
	"assigned_email" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"due_at" timestamp,
	"escalated_at" timestamp,
	"completed_by_name" text DEFAULT '' NOT NULL,
	"completed_at" timestamp,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "routing_tasks_task_code_unique" UNIQUE("task_code")
);
--> statement-breakpoint
CREATE TABLE "saved_metadata_views" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"entity_type" text DEFAULT 'ALL' NOT NULL,
	"filters_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_shared" boolean DEFAULT true NOT NULL,
	"owner_email" text DEFAULT '' NOT NULL,
	"owner_name" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vault_file_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"vault_file_id" integer NOT NULL,
	"version_number" integer NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer DEFAULT 0 NOT NULL,
	"page_count" integer DEFAULT 1 NOT NULL,
	"storage_driver" text DEFAULT 'local' NOT NULL,
	"storage_key" text DEFAULT '' NOT NULL,
	"file_data_base64" text DEFAULT '' NOT NULL,
	"sha256_hash" text NOT NULL,
	"change_note" text DEFAULT '' NOT NULL,
	"annotations_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"uploaded_by_name" text DEFAULT '' NOT NULL,
	"uploaded_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "prev_hash" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "entry_hash" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_instances" ADD COLUMN "pki_signature_json" jsonb;--> statement-breakpoint
ALTER TABLE "document_instances" ADD COLUMN "disposition_status" text DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "storage_driver" text DEFAULT 'local' NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "storage_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "current_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "page_count" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "disposition_status" text DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "pki_signature_json" jsonb;--> statement-breakpoint
ALTER TABLE "capture_queue_items" ADD CONSTRAINT "capture_queue_items_batch_id_capture_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."capture_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_queue_items" ADD CONSTRAINT "capture_queue_items_indexed_vault_file_id_vault_files_id_fk" FOREIGN KEY ("indexed_vault_file_id") REFERENCES "public"."vault_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_deficiencies" ADD CONSTRAINT "chart_deficiencies_rule_id_chart_deficiency_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."chart_deficiency_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_deficiencies" ADD CONSTRAINT "chart_deficiencies_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routing_tasks" ADD CONSTRAINT "routing_tasks_rule_id_routing_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."routing_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_file_versions" ADD CONSTRAINT "vault_file_versions_vault_file_id_vault_files_id_fk" FOREIGN KEY ("vault_file_id") REFERENCES "public"."vault_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_capture_batches_status" ON "capture_batches" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_capture_items_batch" ON "capture_queue_items" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_capture_items_status" ON "capture_queue_items" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_deficiencies_status" ON "chart_deficiencies" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_deficiencies_mrn" ON "chart_deficiencies" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_deficiencies_assignee" ON "chart_deficiencies" USING btree ("assigned_to_email");--> statement-breakpoint
CREATE INDEX "idx_deficiency_rules_dept" ON "chart_deficiency_rules" USING btree ("department_code");--> statement-breakpoint
CREATE INDEX "idx_disposition_status" ON "disposition_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_disposition_target" ON "disposition_requests" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_doc_acls_resource" ON "document_acls" USING btree ("resource_type","resource_id");--> statement-breakpoint
CREATE INDEX "idx_doc_acls_grantee" ON "document_acls" USING btree ("grantee_type","grantee_value");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_doc_links_unique" ON "document_links" USING btree ("source_type","source_id","target_type","target_id","relation_type");--> statement-breakpoint
CREATE INDEX "idx_doc_links_source" ON "document_links" USING btree ("source_type","source_id");--> statement-breakpoint
CREATE INDEX "idx_doc_links_target" ON "document_links" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_routing_rules_trigger" ON "routing_rules" USING btree ("trigger_event");--> statement-breakpoint
CREATE INDEX "idx_routing_tasks_status" ON "routing_tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_routing_tasks_target" ON "routing_tasks" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_saved_views_owner" ON "saved_metadata_views" USING btree ("owner_email");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_vault_version_unique" ON "vault_file_versions" USING btree ("vault_file_id","version_number");--> statement-breakpoint
CREATE INDEX "idx_vault_versions_file" ON "vault_file_versions" USING btree ("vault_file_id");