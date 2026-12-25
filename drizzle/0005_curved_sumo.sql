CREATE TABLE "blog_posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'Clinical Governance' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"author_name" text DEFAULT 'OPES Editorial Team' NOT NULL,
	"author_email" text DEFAULT '' NOT NULL,
	"cover_image_url" text DEFAULT '' NOT NULL,
	"seo_description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "blog_posts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "break_the_glass_grants" (
	"id" serial PRIMARY KEY NOT NULL,
	"grant_code" text NOT NULL,
	"user_email" text NOT NULL,
	"user_name" text DEFAULT '' NOT NULL,
	"user_role" text DEFAULT '' NOT NULL,
	"target_type" text NOT NULL,
	"target_ref" text NOT NULL,
	"justification" text NOT NULL,
	"emergency_code" text DEFAULT 'CLINICAL_EMERGENCY' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_by_email" text DEFAULT '' NOT NULL,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "break_the_glass_grants_grant_code_unique" UNIQUE("grant_code")
);
--> statement-breakpoint
CREATE TABLE "capture_channels" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"channel_type" text DEFAULT 'EMAIL_IMAP' NOT NULL,
	"endpoint" text DEFAULT '' NOT NULL,
	"default_department" text DEFAULT 'HIM' NOT NULL,
	"default_category" text DEFAULT 'SCANNED_OTHER' NOT NULL,
	"auto_ocr" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"ingested_count" integer DEFAULT 0 NOT NULL,
	"last_polled_at" timestamp,
	"last_status" text DEFAULT 'READY' NOT NULL,
	"config_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "capture_channels_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "envelope_signers" (
	"id" serial PRIMARY KEY NOT NULL,
	"envelope_id" integer NOT NULL,
	"sign_order" integer DEFAULT 1 NOT NULL,
	"signer_name" text NOT NULL,
	"signer_email" text NOT NULL,
	"signer_role" text DEFAULT 'PATIENT' NOT NULL,
	"access_token" text NOT NULL,
	"otp_code_hash" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"signature_data_url" text DEFAULT '' NOT NULL,
	"signed_ip" text DEFAULT '' NOT NULL,
	"signed_at" timestamp,
	"decline_reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "envelope_signers_access_token_unique" UNIQUE("access_token")
);
--> statement-breakpoint
CREATE TABLE "intake_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"title" text NOT NULL,
	"template_code" text NOT NULL,
	"department_code" text NOT NULL,
	"tenant_id" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"expires_at" timestamp,
	"submission_count" integer DEFAULT 0 NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "intake_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "intake_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"confirmation_code" text NOT NULL,
	"session_id" integer NOT NULL,
	"template_code" text NOT NULL,
	"department_code" text NOT NULL,
	"tenant_id" integer,
	"language" text DEFAULT 'en' NOT NULL,
	"patient_name" text NOT NULL,
	"patient_phone" text DEFAULT '' NOT NULL,
	"patient_dob" text DEFAULT '' NOT NULL,
	"form_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"signature_data_url" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"converted_document_id" integer,
	"converted_patient_id" integer,
	"reviewed_by_email" text DEFAULT '' NOT NULL,
	"reviewed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "intake_submissions_confirmation_code_unique" UNIQUE("confirmation_code")
);
--> statement-breakpoint
CREATE TABLE "interop_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"message_code" text NOT NULL,
	"protocol" text DEFAULT 'HL7_V2' NOT NULL,
	"message_type" text DEFAULT 'ADT^A01' NOT NULL,
	"direction" text DEFAULT 'INBOUND' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'PROCESSED' NOT NULL,
	"raw_payload" text DEFAULT '' NOT NULL,
	"parsed_summary_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "interop_messages_message_code_unique" UNIQUE("message_code")
);
--> statement-breakpoint
CREATE TABLE "legal_matter_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"matter_id" integer NOT NULL,
	"target_type" text NOT NULL,
	"target_id" integer NOT NULL,
	"target_uid" text DEFAULT '' NOT NULL,
	"target_title" text DEFAULT '' NOT NULL,
	"added_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legal_matters" (
	"id" serial PRIMARY KEY NOT NULL,
	"matter_code" text NOT NULL,
	"docket_number" text DEFAULT '' NOT NULL,
	"title" text NOT NULL,
	"lead_counsel" text DEFAULT '' NOT NULL,
	"custodians_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'OPEN_HOLD' NOT NULL,
	"opened_by_email" text DEFAULT '' NOT NULL,
	"closed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "legal_matters_matter_code_unique" UNIQUE("matter_code")
);
--> statement-breakpoint
CREATE TABLE "mfa_secrets" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_email" text NOT NULL,
	"totp_secret" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"recovery_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_verified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "mfa_secrets_user_email_unique" UNIQUE("user_email")
);
--> statement-breakpoint
CREATE TABLE "outbound_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"message_code" text NOT NULL,
	"channel" text DEFAULT 'EMAIL' NOT NULL,
	"recipient" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"body_preview" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"provider" text DEFAULT 'SMTP_LOG' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "outbound_messages_message_code_unique" UNIQUE("message_code")
);
--> statement-breakpoint
CREATE TABLE "patient_merges" (
	"id" serial PRIMARY KEY NOT NULL,
	"merge_code" text NOT NULL,
	"surviving_mrn" text NOT NULL,
	"retired_mrn" text NOT NULL,
	"moved_counts_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"moved_refs_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'MERGED' NOT NULL,
	"actor_name" text DEFAULT '' NOT NULL,
	"actor_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"unmerged_at" timestamp,
	CONSTRAINT "patient_merges_merge_code_unique" UNIQUE("merge_code")
);
--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"reference" text NOT NULL,
	"provider" text NOT NULL,
	"plan_code" text DEFAULT 'STANDARD' NOT NULL,
	"amount_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"payer_identifier" text DEFAULT '' NOT NULL,
	"external_id" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"tenant_id" integer,
	"metadata_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactions_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "physical_custody_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"physical_record_id" integer NOT NULL,
	"event_type" text NOT NULL,
	"actor_name" text DEFAULT '' NOT NULL,
	"actor_email" text DEFAULT '' NOT NULL,
	"custodian_name" text DEFAULT '' NOT NULL,
	"location_label" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "physical_locations" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"facility" text DEFAULT 'Main Hospital' NOT NULL,
	"room" text DEFAULT '' NOT NULL,
	"aisle" text DEFAULT '' NOT NULL,
	"rack_shelf" text DEFAULT '' NOT NULL,
	"storage_type" text DEFAULT 'ONSITE_ARCHIVE' NOT NULL,
	"capacity" integer DEFAULT 100 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "physical_locations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "physical_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"barcode" text NOT NULL,
	"title" text NOT NULL,
	"record_type" text DEFAULT 'CHART' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"department_code" text DEFAULT 'HIM' NOT NULL,
	"location_id" integer,
	"status" text DEFAULT 'IN_STORAGE' NOT NULL,
	"checked_out_to_email" text DEFAULT '' NOT NULL,
	"checked_out_to_name" text DEFAULT '' NOT NULL,
	"due_back_at" timestamp,
	"retention_until" timestamp,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "physical_records_barcode_unique" UNIQUE("barcode")
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"billing_enabled" boolean DEFAULT false NOT NULL,
	"free_tier_notice" text DEFAULT 'OPES CDMS is currently running 100% free for all hospital departments and clinics.' NOT NULL,
	"enabled_demo_roles" jsonb DEFAULT '["ADMIN","PHYSICIAN","NURSE","EXECUTIVE"]'::jsonb NOT NULL,
	"deleted_demo_emails" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"paypal_mode" text DEFAULT 'sandbox' NOT NULL,
	"mtn_momo_environment" text DEFAULT 'sandbox' NOT NULL,
	"billing_plans_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_by_email" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "platform_settings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "retention_event_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"department_code" text DEFAULT 'ALL' NOT NULL,
	"record_category" text DEFAULT 'ALL' NOT NULL,
	"trigger_event" text DEFAULT 'DISCHARGE_DATE' NOT NULL,
	"years_after_event" integer DEFAULT 7 NOT NULL,
	"disposition_action" text DEFAULT 'FOUR_EYES_REVIEW' NOT NULL,
	"authority_citation" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "retention_event_rules_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "roi_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_code" text NOT NULL,
	"requester_name" text NOT NULL,
	"requester_email" text NOT NULL,
	"requester_phone" text DEFAULT '' NOT NULL,
	"relationship" text DEFAULT 'SELF' NOT NULL,
	"patient_mrn" text NOT NULL,
	"patient_name" text NOT NULL,
	"patient_dob" text DEFAULT '' NOT NULL,
	"purpose" text DEFAULT 'PERSONAL_COPY' NOT NULL,
	"date_range" text DEFAULT '' NOT NULL,
	"delivery_format" text DEFAULT 'ENCRYPTED_PDF' NOT NULL,
	"status" text DEFAULT 'SUBMITTED' NOT NULL,
	"reviewer_notes" text DEFAULT '' NOT NULL,
	"fulfilled_release_code" text DEFAULT '' NOT NULL,
	"download_token" text NOT NULL,
	"processed_by_email" text DEFAULT '' NOT NULL,
	"processed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roi_requests_request_code_unique" UNIQUE("request_code"),
	CONSTRAINT "roi_requests_download_token_unique" UNIQUE("download_token")
);
--> statement-breakpoint
CREATE TABLE "signature_envelopes" (
	"id" serial PRIMARY KEY NOT NULL,
	"envelope_code" text NOT NULL,
	"title" text NOT NULL,
	"target_type" text DEFAULT 'DOCUMENT' NOT NULL,
	"target_id" integer NOT NULL,
	"target_uid" text DEFAULT '' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'SENT' NOT NULL,
	"require_otp" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp,
	"completed_at" timestamp,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "signature_envelopes_envelope_code_unique" UNIQUE("envelope_code")
);
--> statement-breakpoint
CREATE TABLE "sso_providers" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"protocol" text DEFAULT 'OIDC' NOT NULL,
	"issuer_url" text DEFAULT '' NOT NULL,
	"metadata_url" text DEFAULT '' NOT NULL,
	"client_id" text DEFAULT '' NOT NULL,
	"attribute_mapping_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"scim_enabled" boolean DEFAULT false NOT NULL,
	"scim_token_hash" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_sync_at" timestamp,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sso_providers_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"region" text DEFAULT 'primary' NOT NULL,
	"kms_key_fingerprint" text DEFAULT '' NOT NULL,
	"storage_bucket" text DEFAULT 'local-vault' NOT NULL,
	"retention_default_years" integer DEFAULT 7 NOT NULL,
	"compliance_profile" text DEFAULT 'HIPAA_ISO15489' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "workflow_definitions" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"trigger_event" text DEFAULT 'MANUAL' NOT NULL,
	"nodes_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"edges_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"run_count" integer DEFAULT 0 NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "workflow_definitions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "workflow_instances" (
	"id" serial PRIMARY KEY NOT NULL,
	"instance_code" text NOT NULL,
	"workflow_id" integer NOT NULL,
	"target_type" text DEFAULT 'VAULT_FILE' NOT NULL,
	"target_id" integer DEFAULT 0 NOT NULL,
	"target_label" text DEFAULT '' NOT NULL,
	"current_node_id" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'RUNNING' NOT NULL,
	"step_log_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_by_email" text DEFAULT '' NOT NULL,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "workflow_instances_instance_code_unique" UNIQUE("instance_code")
);
--> statement-breakpoint
CREATE TABLE "zonal_ocr_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"document_category" text DEFAULT 'SIGNED_CONSENT' NOT NULL,
	"department_code" text DEFAULT 'ALL' NOT NULL,
	"min_confidence" integer DEFAULT 85 NOT NULL,
	"zones_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "zonal_ocr_templates_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "document_instances" ADD COLUMN "tenant_id" integer;--> statement-breakpoint
ALTER TABLE "document_templates" ADD COLUMN "download_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "tenant_id" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "default_tenant_id" integer;--> statement-breakpoint
ALTER TABLE "vault_files" ADD COLUMN "tenant_id" integer;--> statement-breakpoint
ALTER TABLE "envelope_signers" ADD CONSTRAINT "envelope_signers_envelope_id_signature_envelopes_id_fk" FOREIGN KEY ("envelope_id") REFERENCES "public"."signature_envelopes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_submissions" ADD CONSTRAINT "intake_submissions_session_id_intake_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."intake_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_matter_items" ADD CONSTRAINT "legal_matter_items_matter_id_legal_matters_id_fk" FOREIGN KEY ("matter_id") REFERENCES "public"."legal_matters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_custody_events" ADD CONSTRAINT "physical_custody_events_physical_record_id_physical_records_id_fk" FOREIGN KEY ("physical_record_id") REFERENCES "public"."physical_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_records" ADD CONSTRAINT "physical_records_location_id_physical_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."physical_locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_instances" ADD CONSTRAINT "workflow_instances_workflow_id_workflow_definitions_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflow_definitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_blog_posts_status" ON "blog_posts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_blog_posts_category" ON "blog_posts" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_btg_user_target" ON "break_the_glass_grants" USING btree ("user_email","target_type","target_ref");--> statement-breakpoint
CREATE INDEX "idx_btg_status" ON "break_the_glass_grants" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_envelope_signers_env" ON "envelope_signers" USING btree ("envelope_id");--> statement-breakpoint
CREATE INDEX "idx_intake_sessions_dept" ON "intake_sessions" USING btree ("department_code");--> statement-breakpoint
CREATE INDEX "idx_intake_sessions_tenant" ON "intake_sessions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_intake_submissions_status" ON "intake_submissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_intake_submissions_session" ON "intake_submissions" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "idx_intake_submissions_tenant" ON "intake_submissions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_interop_mrn" ON "interop_messages" USING btree ("patient_mrn");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_legal_matter_item_unique" ON "legal_matter_items" USING btree ("matter_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_payment_tx_provider" ON "payment_transactions" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "idx_payment_tx_status" ON "payment_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_payment_tx_tenant" ON "payment_transactions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_phys_custody_record" ON "physical_custody_events" USING btree ("physical_record_id");--> statement-breakpoint
CREATE INDEX "idx_phys_records_mrn" ON "physical_records" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_phys_records_status" ON "physical_records" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_roi_requests_status" ON "roi_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_wf_instances_status" ON "workflow_instances" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_instances_tenant" ON "document_instances" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fts_document_instances_gin" ON "document_instances" USING gin ((to_tsvector('english', coalesce("uid",'') || ' ' || coalesce("title",'') || ' ' || coalesce("template_code",'') || ' ' || coalesce("patient_name",'') || ' ' || coalesce("patient_mrn",'')) || to_tsvector('english', "form_data")));--> statement-breakpoint
CREATE INDEX "idx_patients_tenant" ON "patients" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fts_policy_documents_gin" ON "policy_documents" USING gin ((to_tsvector('english', coalesce("policy_code",'') || ' ' || coalesce("title",'') || ' ' || coalesce("summary",'') || ' ' || coalesce("body_markdown",''))));--> statement-breakpoint
CREATE INDEX "idx_vault_files_tenant" ON "vault_files" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fts_vault_files_gin" ON "vault_files" USING gin ((to_tsvector('english', coalesce("uid",'') || ' ' || coalesce("title",'') || ' ' || coalesce("file_name",'') || ' ' || coalesce("patient_name",'') || ' ' || coalesce("patient_mrn",'') || ' ' || coalesce("ocr_summary",'') || ' ' || coalesce("ocr_text",'')) || to_tsvector('english', "tags")));