import JSZip from 'jszip';
import type {
  DocumentInstance,
  DocumentTemplate,
  HospitalBranding,
  PaperSize,
} from '../shared/types.ts';
import {isNonPatientDepartment} from '../shared/types.ts';
import {generateClinicalPdfBlob} from './clinical-pdf.ts';

export interface BulkZipProgress {
  current: number;
  total: number;
  currentUid: string;
}

export interface BulkZipExportResult {
  zipFileName: string;
  exportedIds: number[];
  failed: Array<{uid: string; reason: string}>;
}

export interface ExportFinalizedRecordsZipOptions {
  documents: DocumentInstance[];
  branding: HospitalBranding;
  paperSize: PaperSize;
  resolveTemplate: (templateCode: string) => Promise<DocumentTemplate>;
  onProgress?: (progress: BulkZipProgress) => void;
}

/** True only for finalized patient-facing clinical records (excludes drafts & non-patient admin depts). */
export function isFinalizedPatientClinicalRecord(doc: DocumentInstance): boolean {
  return doc.status === 'FINALIZED' && !isNonPatientDepartment(doc.departmentCode);
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function dedupeFileName(rawName: string, used: Set<string>): string {
  if (!used.has(rawName)) {
    used.add(rawName);
    return rawName;
  }
  const dotIdx = rawName.lastIndexOf('.');
  const base = dotIdx > 0 ? rawName.slice(0, dotIdx) : rawName;
  const ext = dotIdx > 0 ? rawName.slice(dotIdx) : '';
  let counter = 2;
  let candidate = `${base}-${counter}${ext}`;
  while (used.has(candidate)) {
    counter += 1;
    candidate = `${base}-${counter}${ext}`;
  }
  used.add(candidate);
  return candidate;
}

/**
 * Generates vector A4/A5 PDFs for each finalized patient clinical record,
 * packages them with a JSON manifest + CSV index into a single ZIP bundle,
 * and triggers an immediate browser download.
 */
export async function exportFinalizedRecordsZip(
  opts: ExportFinalizedRecordsZipOptions,
): Promise<BulkZipExportResult> {
  const {documents, branding, paperSize, resolveTemplate, onProgress} = opts;
  const eligible = documents.filter(isFinalizedPatientClinicalRecord);

  if (eligible.length === 0) {
    throw new Error('No finalized patient clinical records selected for export.');
  }

  const zip = new JSZip();
  const recordsFolder = zip.folder('records');
  if (!recordsFolder) {
    throw new Error('Could not initialize ZIP archive folder.');
  }

  const usedNames = new Set<string>();
  const exportedIds: number[] = [];
  const failed: Array<{uid: string; reason: string}> = [];
  const manifestEntries: Array<Record<string, unknown>> = [];
  const csvRows: string[] = [
    [
      'Document UID',
      'Title',
      'Template Code',
      'Department',
      'Patient Name',
      'Patient MRN',
      'Version',
      'Verification Code',
      'SHA-256 Hash',
      'Finalized At',
      'PDF File',
    ]
      .map(csvCell)
      .join(','),
  ];

  // Cache template lookups inside the batch so repeated templates fetch only once
  const localTemplateCache = new Map<string, DocumentTemplate>();

  for (let i = 0; i < eligible.length; i += 1) {
    const doc = eligible[i];
    onProgress?.({current: i + 1, total: eligible.length, currentUid: doc.uid});

    try {
      let tpl = localTemplateCache.get(doc.templateCode);
      if (!tpl) {
        tpl = await resolveTemplate(doc.templateCode);
        localTemplateCache.set(doc.templateCode, tpl);
      }

      const {blob, fileName} = await generateClinicalPdfBlob({
        template: tpl,
        document: doc,
        formData: (doc.formData as Record<string, unknown>) ?? {},
        mode: 'fill',
        branding,
        paperSize,
      });

      const uniqueName = dedupeFileName(fileName, usedNames);
      recordsFolder.file(uniqueName, blob);
      exportedIds.push(doc.id);

      const relPath = `records/${uniqueName}`;
      manifestEntries.push({
        id: doc.id,
        uid: doc.uid,
        title: doc.title,
        templateCode: doc.templateCode,
        departmentCode: doc.departmentCode,
        documentType: doc.documentType,
        patientName: doc.patientName,
        patientMrn: doc.patientMrn,
        versionNumber: doc.versionNumber,
        verificationCode: doc.verificationCode,
        contentHash: doc.contentHash,
        lockedAt: doc.lockedAt,
        paperSize,
        file: relPath,
      });

      csvRows.push(
        [
          doc.uid,
          doc.title,
          doc.templateCode,
          doc.departmentCode,
          doc.patientName,
          doc.patientMrn,
          `v${doc.versionNumber}`,
          doc.verificationCode,
          doc.contentHash ?? '',
          doc.lockedAt ?? doc.updatedAt,
          relPath,
        ]
          .map(csvCell)
          .join(','),
      );
    } catch (err) {
      failed.push({
        uid: doc.uid,
        reason: err instanceof Error ? err.message : 'PDF generation failed',
      });
    }
  }

  if (exportedIds.length === 0) {
    throw new Error(
      failed[0]?.reason ?? 'None of the selected records could be exported to PDF.',
    );
  }

  const exportedAt = new Date().toISOString();
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        schema: 'opes.clinical.bulk_export/v1',
        hospitalName: branding.hospitalName,
        exportedAt,
        paperSize,
        totalRequested: eligible.length,
        totalExported: exportedIds.length,
        totalFailed: failed.length,
        records: manifestEntries,
        failed,
      },
      null,
      2,
    ),
  );
  zip.file('INDEX.csv', csvRows.join('\r\n'));

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });

  const dateStamp = exportedAt.slice(0, 10);
  const zipFileName = `OPES-Finalized-Clinical-Records-${dateStamp}-${exportedIds.length}-records.zip`;
  const url = URL.createObjectURL(zipBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = zipFileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {zipFileName, exportedIds, failed};
}
