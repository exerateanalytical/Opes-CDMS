import type {OcrExtractionResult, VaultFileCategory} from '../shared/types.ts';

function classifyFromText(fileName: string, text: string): VaultFileCategory {
  const hay = `${fileName} ${text}`.toLowerCase();
  if (/consent|authoriz|signature|patient agreement|consentement/.test(hay)) return 'SCANNED_CONSENT';
  if (/hemoglobin|platelet|glucose|lab|hematology|serology|malaria|rdt|microscopy|créatinine/.test(hay)) {
    return 'LAB_FAX';
  }
  if (/refer|transfer|specialist|consultation letter|lettre de référence/.test(hay)) return 'REFERRAL';
  if (/insurance|cnps|nhis|mutuelle|policy no|member id|assurance/.test(hay)) return 'INSURANCE_CARD';
  if (/vendor|contract|invoice|agreement|mou|supplier|fournisseur/.test(hay)) return 'VENDOR_CONTRACT';
  if (/accredit|license|minsante|iso|certificate|inspection/.test(hay)) return 'ACCREDITATION';
  return 'OTHER';
}

function extractMetadataFromText(fileName: string, rawText: string): OcrExtractionResult {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  const mrnMatch = normalized.match(/\b(MRN[-\s:]?[A-Z0-9-]{3,16}|OHID-[A-Z0-9-]{4,16})\b/i);
  const patientMatch = normalized.match(/(?:Patient(?:\s+Name)?|Nom\s+du\s+patient)\s*[:\-]\s*([A-Za-zÀ-ÿ' .-]{3,50})/i);
  const vendorMatch = normalized.match(/(?:Vendor|Supplier|Fournisseur)\s*[:\-]\s*([A-Za-zÀ-ÿ0-9&' .-]{3,60})/i);

  const tokens = Array.from(
    new Set(
      `${fileName} ${normalized}`
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !['with', 'from', 'that', 'this', 'document', 'page'].includes(w)),
    ),
  ).slice(0, 6);

  const category = classifyFromText(fileName, normalized);
  const summary = normalized
    ? `Local OCR extracted ${normalized.length} characters from ${fileName} (${category.toLowerCase().replace(/_/g, ' ')}).`
    : `Local air-gapped metadata index created for ${fileName} (${category.toLowerCase().replace(/_/g, ' ')}).`;

  return {
    ocrText: normalized.slice(0, 12000),
    summary,
    suggestedCategory: category,
    detectedPatientName: patientMatch?.[1]?.trim() || '',
    detectedPatientMrn: mrnMatch?.[1]?.replace(/\s+/g, '').toUpperCase() || '',
    detectedVendorName: vendorMatch?.[1]?.trim() || '',
    suggestedTags: tokens,
  };
}

/**
 * Extracts text from PDFs (via pdfjs-dist) or text-based uploads without cloud API calls,
 * providing reliable air-gapped OCR fallback when Gemini is offline or unconfigured.
 */
export async function extractLocalDocumentOcr(params: {
  base64Data: string;
  mimeType: string;
  fileName: string;
}): Promise<OcrExtractionResult> {
  const buf = Buffer.from(params.base64Data, 'base64');
  let extractedText = '';

  if (params.mimeType === 'application/pdf') {
    try {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const loadingTask = pdfjs.getDocument({data: new Uint8Array(buf), useSystemFonts: true});
      const pdf = await loadingTask.promise;
      const pageCount = Math.min(pdf.numPages, 15);
      const chunks: string[] = [];
      for (let p = 1; p <= pageCount; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ('str' in item ? String(item.str) : ''))
          .join(' ');
        if (pageText.trim()) chunks.push(pageText.trim());
      }
      extractedText = chunks.join('\n');
    } catch {
      // Fallback: inspect raw ASCII strings inside PDF streams
      extractedText = buf
        .toString('latin1')
        .replace(/[^\x20-\x7E\n]/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 4000);
    }
  } else if (params.mimeType.startsWith('text/') || params.mimeType === 'image/svg+xml') {
    extractedText = buf.toString('utf8').replace(/<[^>]+>/g, ' ');
  } else {
    // Raster image without cloud vision: extract EXIF/ASCII comment strings if present + filename heuristics
    const printable = buf
      .toString('latin1')
      .match(/[A-Za-z0-9:._-]{5,}/g)
      ?.slice(0, 40)
      .join(' ');
    extractedText = printable || '';
  }

  return extractMetadataFromText(params.fileName, extractedText);
}
