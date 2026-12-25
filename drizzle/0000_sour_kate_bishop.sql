CREATE TABLE "alert_acknowledgements" (
	"id" serial PRIMARY KEY NOT NULL,
	"vital_id" integer NOT NULL,
	"patient_mrn" text NOT NULL,
	"patient_name" text NOT NULL,
	"news2_score" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'ACKNOWLEDGED' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"acknowledged_by_name" text DEFAULT '' NOT NULL,
	"acknowledged_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "alert_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"warning_threshold" integer DEFAULT 3 NOT NULL,
	"critical_threshold" integer DEFAULT 5 NOT NULL,
	"single_red_triggers_alert" boolean DEFAULT true NOT NULL,
	"auto_escalate_on_critical" boolean DEFAULT true NOT NULL,
	"escalation_minutes" integer DEFAULT 15 NOT NULL,
	"escalation_target" text DEFAULT 'Attending Physician & Charge Nurse' NOT NULL,
	"warning_guidance" text DEFAULT 'Reassess vital signs within 30 minutes and notify assigned nurse.' NOT NULL,
	"critical_guidance" text DEFAULT 'Immediate bedside clinician review required; escalate to Rapid Response Team.' NOT NULL,
	"updated_by_email" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "alert_rules_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "approval_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"step_order" integer NOT NULL,
	"role_label" text NOT NULL,
	"required_role" text DEFAULT 'MANAGER' NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"approver_name" text DEFAULT '' NOT NULL,
	"approver_email" text DEFAULT '' NOT NULL,
	"decision_note" text DEFAULT '' NOT NULL,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer,
	"template_code" text,
	"action" text NOT NULL,
	"actor_name" text NOT NULL,
	"actor_email" text DEFAULT '' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinical_macros" (
	"id" serial PRIMARY KEY NOT NULL,
	"shortcut" text NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'SOAP' NOT NULL,
	"content" text NOT NULL,
	"is_shared" boolean DEFAULT true NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "clinical_macros_shortcut_unique" UNIQUE("shortcut")
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" serial PRIMARY KEY NOT NULL,
	"contract_code" text NOT NULL,
	"title" text NOT NULL,
	"vendor_id" integer,
	"vendor_name" text DEFAULT '' NOT NULL,
	"category" text DEFAULT 'SUPPLY' NOT NULL,
	"department_code" text DEFAULT 'FIN' NOT NULL,
	"value_amount" text DEFAULT '' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"start_date" text DEFAULT '' NOT NULL,
	"end_date" text DEFAULT '' NOT NULL,
	"renewal_notice_days" integer DEFAULT 60 NOT NULL,
	"auto_renew" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"owner_name" text DEFAULT '' NOT NULL,
	"document_id" integer,
	"notes" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "contracts_contract_code_unique" UNIQUE("contract_code")
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"floor_wing" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "departments_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "dms_binder_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"binder_id" integer NOT NULL,
	"item_type" text NOT NULL,
	"item_id" integer NOT NULL,
	"added_by_name" text DEFAULT '' NOT NULL,
	"added_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dms_binders" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"binder_type" text DEFAULT 'DEPARTMENT' NOT NULL,
	"department_code" text DEFAULT 'ADMIN' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"color_tag" text DEFAULT '#0F2942' NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dms_binders_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "document_comments" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"field_key" text,
	"section_title" text,
	"body" text NOT NULL,
	"mentioned_emails" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"resolved" boolean DEFAULT false NOT NULL,
	"author_user_id" integer,
	"author_name" text DEFAULT '' NOT NULL,
	"author_role" text DEFAULT 'CLINICIAN' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_instances" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"template_id" integer NOT NULL,
	"template_code" text NOT NULL,
	"template_version" text NOT NULL,
	"title" text NOT NULL,
	"department_code" text NOT NULL,
	"document_type" text NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"patient_dob" text DEFAULT '' NOT NULL,
	"encounter_number" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"workflow_stage" text DEFAULT 'DRAFT' NOT NULL,
	"approval_meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"version_number" integer DEFAULT 1 NOT NULL,
	"form_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"verification_code" text NOT NULL,
	"content_hash" text NOT NULL,
	"author_user_id" integer,
	"author_name" text DEFAULT '' NOT NULL,
	"author_email" text DEFAULT '' NOT NULL,
	"requires_cosign" boolean DEFAULT false NOT NULL,
	"cosigned_by_name" text,
	"cosigned_at" timestamp,
	"parent_document_id" integer,
	"parent_uid" text,
	"amendment_reason" text,
	"void_reason" text,
	"voided_by_name" text,
	"voided_at" timestamp,
	"locked_at" timestamp,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"legal_hold_reason" text DEFAULT '' NOT NULL,
	"legal_hold_by_name" text DEFAULT '' NOT NULL,
	"legal_hold_at" timestamp,
	"retention_until" timestamp,
	"archived_at" timestamp,
	"checked_out_by_email" text DEFAULT '' NOT NULL,
	"checked_out_by_name" text DEFAULT '' NOT NULL,
	"checked_out_at" timestamp,
	"checked_out_note" text DEFAULT '' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"print_count" integer DEFAULT 0 NOT NULL,
	"last_printed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_instances_uid_unique" UNIQUE("uid"),
	CONSTRAINT "document_instances_verification_code_unique" UNIQUE("verification_code")
);
--> statement-breakpoint
CREATE TABLE "document_share_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"token_hash" text NOT NULL,
	"recipient_label" text DEFAULT 'External Recipient' NOT NULL,
	"recipient_email" text DEFAULT '' NOT NULL,
	"allow_sign" boolean DEFAULT false NOT NULL,
	"signed_at" timestamp,
	"signer_name" text DEFAULT '' NOT NULL,
	"signer_title" text DEFAULT '' NOT NULL,
	"signer_email" text DEFAULT '' NOT NULL,
	"signature_data_url" text DEFAULT '' NOT NULL,
	"signature_hash" text DEFAULT '' NOT NULL,
	"signer_note" text DEFAULT '' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"revoked_at" timestamp,
	"view_count" integer DEFAULT 0 NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_share_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "document_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"department_code" text NOT NULL,
	"document_type" text NOT NULL,
	"category" text NOT NULL,
	"current_version" text DEFAULT '1.0' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"page_size" text DEFAULT 'A4' NOT NULL,
	"orientation" text DEFAULT 'PORTRAIT' NOT NULL,
	"description" text NOT NULL,
	"retention_years" integer DEFAULT 7 NOT NULL,
	"requires_cosign" boolean DEFAULT false NOT NULL,
	"is_custom" boolean DEFAULT false NOT NULL,
	"cloned_from_code" text,
	"created_by_email" text DEFAULT '' NOT NULL,
	"schema_json" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "document_templates_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "document_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"version_number" integer NOT NULL,
	"summary" text NOT NULL,
	"status" text NOT NULL,
	"form_data" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"edited_by_user_id" integer,
	"edited_by_name" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "handover_signoffs" (
	"id" serial PRIMARY KEY NOT NULL,
	"ward_unit" text DEFAULT 'All Wards' NOT NULL,
	"shift_label" text DEFAULT 'Day -> Evening' NOT NULL,
	"outgoing_name" text NOT NULL,
	"outgoing_email" text DEFAULT '' NOT NULL,
	"incoming_name" text NOT NULL,
	"incoming_email" text DEFAULT '' NOT NULL,
	"census_count" integer DEFAULT 0 NOT NULL,
	"critical_count" integer DEFAULT 0 NOT NULL,
	"open_task_count" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"content_hash" text NOT NULL,
	"signed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "handover_tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"patient_mrn" text NOT NULL,
	"patient_name" text NOT NULL,
	"ward_unit" text DEFAULT 'General Ward' NOT NULL,
	"bed_label" text DEFAULT '' NOT NULL,
	"title" text NOT NULL,
	"sbar_situation" text DEFAULT '' NOT NULL,
	"sbar_background" text DEFAULT '' NOT NULL,
	"sbar_assessment" text DEFAULT '' NOT NULL,
	"sbar_recommendation" text DEFAULT '' NOT NULL,
	"priority" text DEFAULT 'MEDIUM' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"assigned_to" text DEFAULT '' NOT NULL,
	"shift_label" text DEFAULT 'Day' NOT NULL,
	"due_at" text DEFAULT '' NOT NULL,
	"created_by_name" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"completed_by_name" text,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hospital_branding" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"hospital_name" text DEFAULT 'Opes Health DMS' NOT NULL,
	"tagline" text DEFAULT 'Trusted for a Healthier Tomorrow' NOT NULL,
	"address" text DEFAULT 'Plot 14, Medical Innovation Boulevard, Central District' NOT NULL,
	"phone" text DEFAULT '+1 (800) 555-0194' NOT NULL,
	"emergency_phone" text DEFAULT '+1 (800) 555-0911' NOT NULL,
	"email" text DEFAULT 'records@opeshealthsystems.org' NOT NULL,
	"website" text DEFAULT 'www.opeshealthsystems.org' NOT NULL,
	"license_number" text DEFAULT 'MOH-FAC-2026-0842' NOT NULL,
	"authorization_number" text DEFAULT 'AUTH-OHS-2026-4410' NOT NULL,
	"regional_delegation" text DEFAULT '' NOT NULL,
	"health_district" text DEFAULT '' NOT NULL,
	"health_area" text DEFAULT '' NOT NULL,
	"facility_category" text DEFAULT '' NOT NULL,
	"facility_status" text DEFAULT '' NOT NULL,
	"primary_color" text DEFAULT '#0B2545' NOT NULL,
	"accent_color" text DEFAULT '#0D8A72' NOT NULL,
	"logo_data_url" text DEFAULT '/assets/aistudio/OPES_Health_Systems_Emblem_1__77c30901.png' NOT NULL,
	"watermark_data_url" text DEFAULT '' NOT NULL,
	"watermark_enabled" boolean DEFAULT true NOT NULL,
	"watermark_opacity" integer DEFAULT 7 NOT NULL,
	"signature_data_url" text DEFAULT '' NOT NULL,
	"signature_name" text DEFAULT '' NOT NULL,
	"signature_title" text DEFAULT 'Medical Director / Authorized Signatory' NOT NULL,
	"stamp_data_url" text DEFAULT '' NOT NULL,
	"header_layout" text DEFAULT 'CLASSIC' NOT NULL,
	"default_paper_size" text DEFAULT 'A4' NOT NULL,
	"footer_disclaimer" text DEFAULT 'Official clinical document. Unauthorized alteration voids authenticity. Verify via QR code.' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "hospital_branding_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "ops_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"ceo_threshold_amount" integer DEFAULT 5000 NOT NULL,
	"finance_threshold_amount" integer DEFAULT 500 NOT NULL,
	"default_currency" text DEFAULT 'USD' NOT NULL,
	"restrict_hr_finance" boolean DEFAULT true NOT NULL,
	"updated_by_email" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ops_settings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "patient_vitals" (
	"id" serial PRIMARY KEY NOT NULL,
	"patient_mrn" text NOT NULL,
	"patient_name" text NOT NULL,
	"recorded_at" timestamp NOT NULL,
	"heart_rate" integer,
	"systolic_bp" integer,
	"diastolic_bp" integer,
	"spo2" integer,
	"temperature" text DEFAULT '' NOT NULL,
	"respiratory_rate" integer,
	"source" text DEFAULT 'MANUAL' NOT NULL,
	"recorded_by_name" text DEFAULT '' NOT NULL,
	"recorded_by_email" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patients" (
	"id" serial PRIMARY KEY NOT NULL,
	"mrn" text NOT NULL,
	"full_name" text NOT NULL,
	"date_of_birth" text DEFAULT '' NOT NULL,
	"sex" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"blood_group" text DEFAULT '' NOT NULL,
	"allergies" text DEFAULT '' NOT NULL,
	"ward_unit" text DEFAULT 'General Ward' NOT NULL,
	"bed_label" text DEFAULT '' NOT NULL,
	"marital_status" text DEFAULT '' NOT NULL,
	"occupation" text DEFAULT '' NOT NULL,
	"emergency_contact" text DEFAULT '' NOT NULL,
	"mother_initial" text DEFAULT '' NOT NULL,
	"indigence_status" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "patients_mrn_unique" UNIQUE("mrn")
);
--> statement-breakpoint
CREATE TABLE "policy_acknowledgements" (
	"id" serial PRIMARY KEY NOT NULL,
	"policy_id" integer NOT NULL,
	"policy_version" text NOT NULL,
	"user_email" text NOT NULL,
	"user_name" text DEFAULT '' NOT NULL,
	"user_role" text DEFAULT 'CLINICIAN' NOT NULL,
	"attestation_note" text DEFAULT '' NOT NULL,
	"signature_hash" text NOT NULL,
	"acknowledged_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "policy_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"policy_code" text NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'CLINICAL_SOP' NOT NULL,
	"department_code" text DEFAULT 'ADMIN' NOT NULL,
	"version" text DEFAULT '1.0' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"body_markdown" text DEFAULT '' NOT NULL,
	"effective_date" text DEFAULT '' NOT NULL,
	"next_review_date" text DEFAULT '' NOT NULL,
	"target_roles" jsonb DEFAULT '["ALL"]'::jsonb NOT NULL,
	"mandatory_ack" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'PUBLISHED' NOT NULL,
	"author_name" text DEFAULT '' NOT NULL,
	"author_email" text DEFAULT '' NOT NULL,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "policy_documents_policy_code_unique" UNIQUE("policy_code")
);
--> statement-breakpoint
CREATE TABLE "roi_releases" (
	"id" serial PRIMARY KEY NOT NULL,
	"release_code" text NOT NULL,
	"recipient_name" text NOT NULL,
	"recipient_org" text DEFAULT '' NOT NULL,
	"purpose" text DEFAULT 'PATIENT_REQUEST' NOT NULL,
	"source_type" text NOT NULL,
	"source_id" integer NOT NULL,
	"source_uid" text DEFAULT '' NOT NULL,
	"redacted_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"custom_keywords" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"redaction_count" integer DEFAULT 0 NOT NULL,
	"content_hash" text NOT NULL,
	"released_by_name" text DEFAULT '' NOT NULL,
	"released_by_email" text DEFAULT '' NOT NULL,
	"released_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roi_releases_release_code_unique" UNIQUE("release_code")
);
--> statement-breakpoint
CREATE TABLE "user_favorite_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_email" text NOT NULL,
	"template_code" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"role" text DEFAULT 'CLINICIAN' NOT NULL,
	"department_code" text,
	"job_title" text DEFAULT '' NOT NULL,
	"facility" text DEFAULT 'Opes Health DMS — Main Campus' NOT NULL,
	"education" text DEFAULT '' NOT NULL,
	"license_number" text DEFAULT '' NOT NULL,
	"licensing_body" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"signature_data_url" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "vault_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"title" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer DEFAULT 0 NOT NULL,
	"file_data_base64" text DEFAULT '' NOT NULL,
	"sha256_hash" text NOT NULL,
	"category" text DEFAULT 'SCANNED_CONSENT' NOT NULL,
	"department_code" text DEFAULT 'ADMIN' NOT NULL,
	"patient_mrn" text DEFAULT '' NOT NULL,
	"patient_name" text DEFAULT '' NOT NULL,
	"vendor_name" text DEFAULT '' NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ocr_text" text DEFAULT '' NOT NULL,
	"ocr_summary" text DEFAULT '' NOT NULL,
	"ocr_status" text DEFAULT 'PENDING' NOT NULL,
	"retention_years" integer DEFAULT 7 NOT NULL,
	"retention_until" timestamp,
	"legal_hold" boolean DEFAULT false NOT NULL,
	"legal_hold_reason" text DEFAULT '' NOT NULL,
	"legal_hold_by_name" text DEFAULT '' NOT NULL,
	"legal_hold_at" timestamp,
	"archived_at" timestamp,
	"checked_out_by_email" text DEFAULT '' NOT NULL,
	"checked_out_by_name" text DEFAULT '' NOT NULL,
	"checked_out_at" timestamp,
	"checked_out_note" text DEFAULT '' NOT NULL,
	"uploaded_by_name" text DEFAULT '' NOT NULL,
	"uploaded_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "vault_files_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'MEDICAL_SUPPLIES' NOT NULL,
	"contact_name" text DEFAULT '' NOT NULL,
	"contact_email" text DEFAULT '' NOT NULL,
	"contact_phone" text DEFAULT '' NOT NULL,
	"tax_id" text DEFAULT '' NOT NULL,
	"payment_terms" text DEFAULT 'Net 30' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"rating" integer DEFAULT 4 NOT NULL,
	"contract_expiry_date" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by_email" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "vendors_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "alert_acknowledgements" ADD CONSTRAINT "alert_acknowledgements_vital_id_patient_vitals_id_fk" FOREIGN KEY ("vital_id") REFERENCES "public"."patient_vitals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dms_binder_items" ADD CONSTRAINT "dms_binder_items_binder_id_dms_binders_id_fk" FOREIGN KEY ("binder_id") REFERENCES "public"."dms_binders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_comments" ADD CONSTRAINT "document_comments_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_comments" ADD CONSTRAINT "document_comments_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_instances" ADD CONSTRAINT "document_instances_template_id_document_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."document_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_instances" ADD CONSTRAINT "document_instances_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_share_links" ADD CONSTRAINT "document_share_links_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_department_code_departments_code_fk" FOREIGN KEY ("department_code") REFERENCES "public"."departments"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_id_document_instances_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_edited_by_user_id_users_id_fk" FOREIGN KEY ("edited_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_acknowledgements" ADD CONSTRAINT "policy_acknowledgements_policy_id_policy_documents_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policy_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_alert_ack_vital" ON "alert_acknowledgements" USING btree ("vital_id");--> statement-breakpoint
CREATE INDEX "idx_alert_ack_mrn" ON "alert_acknowledgements" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_approval_steps_doc" ON "approval_steps" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_audit_document" ON "audit_events" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_macros_category" ON "clinical_macros" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_contracts_end_date" ON "contracts" USING btree ("end_date");--> statement-breakpoint
CREATE INDEX "idx_contracts_status" ON "contracts" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_binder_item_unique" ON "dms_binder_items" USING btree ("binder_id","item_type","item_id");--> statement-breakpoint
CREATE INDEX "idx_binder_items_binder" ON "dms_binder_items" USING btree ("binder_id");--> statement-breakpoint
CREATE INDEX "idx_dms_binders_type" ON "dms_binders" USING btree ("binder_type");--> statement-breakpoint
CREATE INDEX "idx_dms_binders_mrn" ON "dms_binders" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_comments_document" ON "document_comments" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_instances_department" ON "document_instances" USING btree ("department_code");--> statement-breakpoint
CREATE INDEX "idx_instances_status" ON "document_instances" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_instances_verification" ON "document_instances" USING btree ("verification_code");--> statement-breakpoint
CREATE INDEX "idx_instances_parent" ON "document_instances" USING btree ("parent_document_id");--> statement-breakpoint
CREATE INDEX "idx_instances_legal_hold" ON "document_instances" USING btree ("legal_hold");--> statement-breakpoint
CREATE INDEX "idx_share_links_doc" ON "document_share_links" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_share_links_hash" ON "document_share_links" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "idx_templates_department" ON "document_templates" USING btree ("department_code");--> statement-breakpoint
CREATE INDEX "idx_templates_doc_type" ON "document_templates" USING btree ("document_type");--> statement-breakpoint
CREATE INDEX "idx_templates_status" ON "document_templates" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_versions_document" ON "document_versions" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "idx_handover_signoffs_signed" ON "handover_signoffs" USING btree ("signed_at");--> statement-breakpoint
CREATE INDEX "idx_handover_mrn" ON "handover_tasks" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_handover_status" ON "handover_tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_vitals_mrn" ON "patient_vitals" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_vitals_recorded_at" ON "patient_vitals" USING btree ("recorded_at");--> statement-breakpoint
CREATE INDEX "idx_patients_mrn" ON "patients" USING btree ("mrn");--> statement-breakpoint
CREATE INDEX "idx_patients_name" ON "patients" USING btree ("full_name");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_policy_ack_unique" ON "policy_acknowledgements" USING btree ("policy_id","policy_version","user_email");--> statement-breakpoint
CREATE INDEX "idx_policy_ack_policy" ON "policy_acknowledgements" USING btree ("policy_id");--> statement-breakpoint
CREATE INDEX "idx_policy_docs_status" ON "policy_documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_policy_docs_review" ON "policy_documents" USING btree ("next_review_date");--> statement-breakpoint
CREATE INDEX "idx_roi_releases_released_at" ON "roi_releases" USING btree ("released_at");--> statement-breakpoint
CREATE INDEX "idx_roi_releases_source" ON "roi_releases" USING btree ("source_type","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_user_fav_unique" ON "user_favorite_templates" USING btree ("user_email","template_code");--> statement-breakpoint
CREATE INDEX "idx_user_fav_email" ON "user_favorite_templates" USING btree ("user_email");--> statement-breakpoint
CREATE INDEX "idx_vault_files_dept" ON "vault_files" USING btree ("department_code");--> statement-breakpoint
CREATE INDEX "idx_vault_files_mrn" ON "vault_files" USING btree ("patient_mrn");--> statement-breakpoint
CREATE INDEX "idx_vault_files_category" ON "vault_files" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_vault_files_legal_hold" ON "vault_files" USING btree ("legal_hold");--> statement-breakpoint
CREATE INDEX "idx_vendors_category" ON "vendors" USING btree ("category");