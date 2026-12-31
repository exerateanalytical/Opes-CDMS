export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'OPES CDMS Document Engine API',
      version: '1.0.0',
      description:
        'API-first, domain-driven clinical document platform exposing hospital departments, versioned form templates, collaborative clinical records, QR cryptographic verification, immutable revision history, threaded review comments, and audit logs. Live runtime backed by PostgreSQL; includes Spring Boot 3 modular monolith parity specification.',
      contact: {
        name: 'OPES CDMS Platform Engineering',
        email: 'api@opeshealthsystems.org',
      },
      license: {name: 'Proprietary Institutional License'},
    },
    servers: [{url: baseUrl || '/', description: 'Active Clinical API Gateway'}],
    tags: [
      {name: 'Departments', description: 'Hospital clinical department taxonomy'},
      {name: 'Templates', description: 'Master versioned form, report, consent, and checklist catalog'},
      {name: 'Documents', description: 'Patient-bound clinical document instances and lifecycle'},
      {name: 'Versioning', description: 'Immutable revision snapshots and rollback history'},
      {name: 'Collaboration', description: 'Real-time WebSocket presence, deltas, and review comments'},
      {name: 'Verification', description: 'Public QR-code authenticity and SHA-256 integrity checks'},
      {name: 'Audit', description: 'Compliance audit trail'},
      {name: 'Branding', description: 'Hospital letterhead, logo, watermark seal, and paper defaults'},
      {name: 'Account', description: 'Clinician profile, credentials, and work history'},
      {name: 'Interoperability', description: 'Canonical JSON, HL7 FHIR R4, CSV export & external ingestion'},
      {name: 'EMR Forms API (CFaaS)', description: 'Metered clinical form blueprints, styling tokens, standalone CSS/HTML5, embed sessions & JS SDK for external EMRs and IHIS platforms'},
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Firebase / OIDC Identity Bearer Token validated cryptographically on write operations.',
        },
        apiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Scoped OPES Developer API key (opes_live_... or opes_test_...) for external EMR/IHIS integrations.',
        },
      },
      schemas: {
        Department: {
          type: 'object',
          properties: {
            code: {type: 'string', example: 'ER'},
            name: {type: 'string', example: 'Emergency Medicine'},
            description: {type: 'string'},
            floorWing: {type: 'string', example: 'Ground Floor · East Wing'},
            templateCount: {type: 'integer', example: 3},
          },
        },
        DocumentTemplate: {
          type: 'object',
          properties: {
            code: {type: 'string', example: 'SURG-CON-001'},
            title: {type: 'string', example: 'Informed Consent for Surgical Procedure'},
            departmentCode: {type: 'string', example: 'SURG'},
            documentType: {
              type: 'string',
              enum: ['NOTE', 'FORM', 'CONSENT', 'REPORT', 'ORDER', 'CHECKLIST', 'ASSESSMENT', 'CERTIFICATE', 'PRESCRIPTION', 'DISCHARGE', 'CHART'],
            },
            currentVersion: {type: 'string', example: '4.0'},
            pageSize: {type: 'string', enum: ['A4', 'A5', 'Letter']},
            orientation: {type: 'string', enum: ['PORTRAIT', 'LANDSCAPE']},
            requiresCosign: {type: 'boolean'},
            retentionYears: {type: 'integer'},
            schemaJson: {type: 'object'},
          },
        },
        DocumentInstance: {
          type: 'object',
          properties: {
            id: {type: 'integer'},
            uid: {type: 'string', example: 'DOC-2026-000101'},
            templateCode: {type: 'string', example: 'ER-TRI-001'},
            status: {type: 'string', enum: ['DRAFT', 'IN_REVIEW', 'FINALIZED', 'PRINTED', 'VOID']},
            versionNumber: {type: 'integer'},
            verificationCode: {type: 'string'},
            contentHash: {type: 'string', description: 'SHA-256 integrity hash'},
            formData: {type: 'object'},
          },
        },
        VerificationResult: {
          type: 'object',
          properties: {
            valid: {type: 'boolean'},
            documentUid: {type: 'string'},
            templateCode: {type: 'string'},
            status: {type: 'string'},
            contentHash: {type: 'string'},
            computedHashMatch: {type: 'boolean'},
          },
        },
      },
    },
    paths: {
      '/api/v1/departments': {
        get: {
          tags: ['Departments'],
          summary: 'List all hospital departments with template counts',
          responses: {200: {description: 'Department catalog returned'}},
        },
      },
      '/api/v1/account': {
        get: {
          tags: ['Account'],
          summary: 'Retrieve authenticated clinician profile, credentials, and filed/contributed/printed/downloaded work history',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Account profile and work history'}},
        },
        put: {
          tags: ['Account'],
          summary: 'Update clinician department, facility, education, license, licensing body, phone, and signature',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Updated clinician profile'}},
        },
      },
      '/api/v1/documents/import': {
        post: {
          tags: ['Interoperability'],
          summary: 'Ingest an external JSON payload or opes.clinical.document/v1 envelope into a verified clinical record',
          security: [{bearerAuth: []}],
          responses: {201: {description: 'Imported document created with QR code and SHA-256 hash'}},
        },
      },
      '/api/v1/documents/{id}/export': {
        get: {
          tags: ['Interoperability'],
          summary: 'Export a clinical record as Canonical JSON, HL7 FHIR R4 Document Bundle, or CSV',
          parameters: [
            {name: 'id', in: 'path', required: true, schema: {type: 'integer'}},
            {name: 'format', in: 'query', schema: {type: 'string', enum: ['json', 'fhir', 'csv'], default: 'json'}},
          ],
          responses: {200: {description: 'Downloadable structured document payload'}},
        },
      },
      '/api/v1/ai/suggest-fields': {
        post: {
          tags: ['Documents'],
          summary: 'Generate structured clinical field value drafts for empty form fields',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Array of suggested field values with rationale'}},
        },
      },
      '/api/v1/branding': {
        get: {
          tags: ['Branding'],
          summary: 'Get hospital letterhead, logo, watermark seal, and print defaults',
          responses: {200: {description: 'Active hospital branding configuration'}},
        },
        put: {
          tags: ['Branding'],
          summary: 'Update hospital letterhead, logo, watermark seal, and print defaults',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Updated branding configuration'}},
        },
      },
      '/api/v1/catalog/summary': {
        get: {
          tags: ['Templates'],
          summary: 'Return total template count and breakdown by document type',
          responses: {200: {description: 'Catalog summary counts'}},
        },
      },
      '/api/v1/templates': {
        get: {
          tags: ['Templates'],
          summary: 'Search and filter clinical templates by department, document type, or keyword with pagination',
          parameters: [
            {name: 'department', in: 'query', schema: {type: 'string'}},
            {name: 'type', in: 'query', schema: {type: 'string'}},
            {name: 'category', in: 'query', schema: {type: 'string'}},
            {name: 'q', in: 'query', schema: {type: 'string'}},
            {name: 'page', in: 'query', schema: {type: 'integer', default: 1}},
            {name: 'limit', in: 'query', schema: {type: 'integer', default: 50}},
          ],
          responses: {200: {description: 'Paginated template catalog'}},
        },
      },
      '/api/v1/templates/{code}': {
        get: {
          tags: ['Templates'],
          summary: 'Retrieve a complete template definition and field schema by code',
          parameters: [{name: 'code', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {200: {description: 'Full template schema'}, 404: {description: 'Not found'}},
        },
      },
      '/api/v1/documents': {
        get: {
          tags: ['Documents'],
          summary: 'List clinical document instances with optional filters',
          parameters: [
            {name: 'department', in: 'query', schema: {type: 'string'}},
            {name: 'status', in: 'query', schema: {type: 'string'}},
            {name: 'q', in: 'query', schema: {type: 'string'}},
          ],
          responses: {200: {description: 'Document list'}},
        },
        post: {
          tags: ['Documents'],
          summary: 'Instantiate a new clinical document from a template',
          security: [{bearerAuth: []}],
          responses: {201: {description: 'Created document with QR code and v1 snapshot'}},
        },
      },
      '/api/v1/documents/{id}': {
        get: {
          tags: ['Documents'],
          summary: 'Retrieve document instance with full form data and metadata',
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'integer'}}],
          responses: {200: {description: 'Document instance'}},
        },
        put: {
          tags: ['Documents'],
          summary: 'Save document edits and optionally snapshot a new immutable version',
          security: [{bearerAuth: []}],
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'integer'}}],
          responses: {200: {description: 'Updated document and refreshed SHA-256 hash'}},
        },
        delete: {
          tags: ['Documents'],
          summary: 'Delete an unfinalized draft document (finalized records are immutable)',
          security: [{bearerAuth: []}],
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'integer'}}],
          responses: {
            200: {description: 'Draft deleted'},
            404: {description: 'Document not found'},
            409: {description: 'Finalized or locked document cannot be deleted'},
          },
        },
      },
      '/api/v1/documents/{id}/versions': {
        get: {
          tags: ['Versioning'],
          summary: 'List all immutable version snapshots for a document',
          parameters: [{name: 'id', in: 'path', required: true, schema: {type: 'integer'}}],
          responses: {200: {description: 'Version history list'}},
        },
      },
      '/api/v1/documents/{id}/versions/{versionNumber}/restore': {
        post: {
          tags: ['Versioning'],
          summary: 'Restore a prior snapshot as a new forward version',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Restored as new immutable version'}},
        },
      },
      '/api/v1/documents/{id}/comments': {
        get: {
          tags: ['Collaboration'],
          summary: 'List threaded field-level review comments',
          responses: {200: {description: 'Comment list'}},
        },
        post: {
          tags: ['Collaboration'],
          summary: 'Add a collaborative comment anchored to a clinical section or field',
          security: [{bearerAuth: []}],
          responses: {201: {description: 'Comment added and broadcast via WebSocket'}},
        },
      },
      '/api/v1/documents/{id}/finalize': {
        post: {
          tags: ['Documents'],
          summary: 'Finalize and lock a clinical document record',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Document locked and verified'}},
        },
      },
      '/api/v1/documents/{id}/cosign': {
        post: {
          tags: ['Documents'],
          summary: 'Apply attending clinician co-signature',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Co-signature recorded'}},
        },
      },
      '/api/v1/documents/{id}/print-log': {
        post: {
          tags: ['Documents'],
          summary: 'Record a verified print event and increment print counter',
          responses: {200: {description: 'Print event recorded in audit log'}},
        },
      },
      '/api/v1/verify/{verificationCode}': {
        get: {
          tags: ['Verification'],
          summary: 'Public QR verification endpoint validating document existence and SHA-256 hash',
          parameters: [{name: 'verificationCode', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {200: {description: 'Verification verdict'}, 404: {description: 'Invalid code'}},
        },
      },
      '/api/v1/audit': {
        get: {
          tags: ['Audit'],
          summary: 'Retrieve recent compliance audit events',
          responses: {200: {description: 'Audit event trail'}},
        },
      },
      '/api/v1/qr': {
        get: {
          tags: ['Verification'],
          summary: 'Render a crisp SVG/PNG QR code for any verification URL',
          parameters: [{name: 'data', in: 'query', required: true, schema: {type: 'string'}}],
          responses: {200: {description: 'SVG QR code'}},
        },
      },
      '/api/v1/ocr/scan-document': {
        post: {
          tags: ['Clinical OCR & Mobile'],
          summary: 'Scan 1–6 paper health/lab/results images or PDFs via Gemini Vision OCR and return unified structured fields for clinician review',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Structured clinical OCR extraction + recommended ward & templates'}, 401: {description: 'Unauthorized'}},
        },
      },
      '/api/v1/ocr/recent-scans': {
        get: {
          tags: ['Clinical OCR & Mobile'],
          summary: 'List recent clinician-verified OCR ward scans for quick re-open and re-export',
          security: [{bearerAuth: []}],
          responses: {200: {description: 'Recent OCR ward records'}, 401: {description: 'Unauthorized'}},
        },
      },
      '/api/v1/ocr/commit-to-ward': {
        post: {
          tags: ['Clinical OCR & Mobile'],
          summary: 'Commit clinician-verified OCR extraction to Patient Ward Registry, structured Ward Form record, and searchable DMS Vault',
          security: [{bearerAuth: []}],
          responses: {201: {description: 'Ward record, patient assignment, and optional vault archive created'}},
        },
      },
      '/api/v1/mobile/ota-manifest': {
        get: {
          tags: ['Clinical OCR & Mobile'],
          summary: 'Public Expo mobile bootstrap & Over-the-Air (OTA) release manifest for opescdms.com',
          responses: {200: {description: 'Mobile runtime version, OTA channel, and capability list'}},
        },
      },
      '/api/v1/forms-api/v1/catalog': {
        get: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Browse & search all 1,560+ clinical document templates from external EMRs/IHIS via X-API-Key',
          security: [{apiKeyAuth: []}],
          responses: {200: {description: 'Paginated template catalog with blueprint & HTML links'}},
        },
      },
      '/api/v1/forms-api/v1/templates/{code}/blueprint': {
        get: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Import complete clinical form blueprint: fields, semantic color-coding tokens, standalone CSS, JSON Schema 2020-12, 20-language labels, and LOINC mappings',
          security: [{apiKeyAuth: []}],
          parameters: [{name: 'code', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {200: {description: 'Complete OPES Form Blueprint v1'}},
        },
      },
      '/api/v1/forms-api/v1/templates/{code}/html': {
        get: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Render standalone self-contained HTML5 + CSS clinical form with custom EMR white-label colors',
          security: [{apiKeyAuth: []}],
          parameters: [{name: 'code', in: 'path', required: true, schema: {type: 'string'}}],
          responses: {200: {description: 'Self-contained HTML5 clinical form document'}},
        },
      },
      '/api/v1/forms-api/v1/embed-sessions': {
        post: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Mint a short-lived iframe embed session URL with patient prefill, theming, and webhook callback',
          security: [{apiKeyAuth: []}],
          responses: {201: {description: 'Embed session token and iframe URL'}},
        },
      },
      '/api/v1/forms-api/v1/submissions': {
        post: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Submit filled clinical form JSON headlessly -> returns SHA-256 verified record, QR verification URL, CDS alerts, and HL7 FHIR R4 Bundle',
          security: [{apiKeyAuth: []}],
          responses: {201: {description: 'Verified clinical submission with FHIR R4 and CDS evaluation'}},
        },
      },
      '/api/v1/developer/sdk.js': {
        get: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Lightweight JavaScript Embed SDK (window.OpesForms.mount) for any web EMR or IHIS',
          responses: {200: {description: 'JavaScript SDK bundle'}},
        },
      },
      '/api/v1/developer/pricing': {
        get: {
          tags: ['EMR Forms API (CFaaS)'],
          summary: 'Commercial API pricing tiers (USD & XAF), metered overage rates, and B2B monetization models',
          responses: {200: {description: 'Developer API plans and monetization playbook'}},
        },
      },
    },
  };
}

export const SPRING_BOOT_MODULES = [
  {
    module: 'com.meridian.clinical.catalog',
    responsibility: 'Department taxonomy, versioned DocumentTemplate aggregates, JSON Schema validation',
    files: 'DepartmentEntity.java · DocumentTemplateEntity.java · TemplateCatalogController.java · TemplateRepository.java',
  },
  {
    module: 'com.meridian.clinical.documents',
    responsibility: 'DocumentInstance lifecycle (DRAFT → IN_REVIEW → FINALIZED → PRINTED), optimistic locking, co-sign workflow',
    files: 'DocumentInstanceEntity.java · DocumentService.java · DocumentController.java · LifecycleStateMachine.java',
  },
  {
    module: 'com.meridian.clinical.versioning',
    responsibility: 'Append-only DocumentVersion snapshots, diff calculation, forward-only restore command',
    files: 'DocumentVersionEntity.java · SnapshotPublisher.java · DiffEngine.java',
  },
  {
    module: 'com.meridian.clinical.collaboration',
    responsibility: 'WebSocket/STOMP live presence, field delta fan-out, threaded ReviewComment anchoring',
    files: 'CollaborationSocketHandler.java · PresenceRegistry.java · CommentController.java',
  },
  {
    module: 'com.meridian.clinical.verification',
    responsibility: 'Canonical SHA-256 content hashing, ZXing QR generation, public verification endpoint',
    files: 'VerificationController.java · CanonicalHashService.java · QrCodeService.java',
  },
  {
    module: 'com.meridian.clinical.audit',
    responsibility: 'Immutable compliance event journal using Spring ApplicationEvent listeners',
    files: 'AuditEventEntity.java · AuditEventListener.java · AuditQueryController.java',
  },
];

export const SPRING_BOOT_SNIPPET = `package com.meridian.clinical.documents.api;

@RestController
@RequestMapping("/api/v1/documents")
@Tag(name = "Documents", description = "Clinical document lifecycle")
public class DocumentController {

    private final DocumentService service;

    public DocumentController(DocumentService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('PHYSICIAN','NURSE','PHARMACIST','CLINICIAN')")
    public ResponseEntity<DocumentDto> create(
            @Valid @RequestBody CreateDocumentRequest request,
            @AuthenticationPrincipal Jwt principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.instantiateFromTemplate(request, principal.getSubject()));
    }

    @PostMapping("/{id}/finalize")
    @PreAuthorize("hasAnyRole('PHYSICIAN','ADMIN')")
    public DocumentDto finalizeDocument(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt principal) {
        return service.finalizeAndLock(id, principal.getClaimAsString("name"));
    }
}`;
