import type {PaperSize} from '../shared/types.ts';
import {buildCssPageRule} from './print-utils.ts';

async function imageSrcToDataUrl(src: string): Promise<string> {
  if (!src || src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return src;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : src);
      reader.onerror = () => resolve(src);
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

export async function downloadClinicalHtmlSnapshot(
  sheetElement: HTMLElement | null,
  options: {
    fileNameBase: string;
    title: string;
    paperSize: PaperSize;
    orientation?: 'PORTRAIT' | 'LANDSCAPE';
  },
): Promise<string> {
  if (!sheetElement) {
    throw new Error('Form preview element is not ready to download.');
  }

  const clone = sheetElement.cloneNode(true) as HTMLElement;

  // Remove interactive non-print UI elements and any active script/embed tags
  clone.querySelectorAll('.no-print, script, iframe, object, embed').forEach((el) => el.remove());

  // Sync current input/textarea/select values into cloned HTML attributes
  const origInputs = sheetElement.querySelectorAll('input, textarea, select');
  const cloneInputs = clone.querySelectorAll('input, textarea, select');
  origInputs.forEach((orig, idx) => {
    const target = cloneInputs[idx];
    if (!target) return;
    if (orig instanceof HTMLInputElement && target instanceof HTMLInputElement) {
      if (orig.type === 'checkbox' || orig.type === 'radio') {
        if (orig.checked) target.setAttribute('checked', 'checked');
        else target.removeAttribute('checked');
      } else {
        target.setAttribute('value', orig.value);
      }
      target.setAttribute('readonly', 'readonly');
    } else if (orig instanceof HTMLTextAreaElement && target instanceof HTMLTextAreaElement) {
      target.textContent = orig.value;
      target.setAttribute('readonly', 'readonly');
    } else if (orig instanceof HTMLSelectElement && target instanceof HTMLSelectElement) {
      Array.from(target.options).forEach((opt, oi) => {
        if (oi === orig.selectedIndex) opt.setAttribute('selected', 'selected');
        else opt.removeAttribute('selected');
      });
      target.setAttribute('disabled', 'disabled');
    }
  });

  // Inline safe local/HTTPS raster images and strip unsafe protocols (e.g. data:image/svg+xml or javascript:)
  const isSafeSnapshotImgSrc = (src: string) =>
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(src) ||
    src.startsWith('/') ||
    src.startsWith('https://') ||
    src.startsWith('http://');

  const imgs = Array.from(clone.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const rawSrc = (img.getAttribute('src') || '').trim();
      if (!rawSrc || !isSafeSnapshotImgSrc(rawSrc)) {
        img.removeAttribute('src');
        return;
      }
      if (!rawSrc.startsWith('data:')) {
        const dataUrl = await imageSrcToDataUrl(rawSrc);
        if (isSafeSnapshotImgSrc(dataUrl)) {
          img.setAttribute('src', dataUrl);
        } else {
          img.removeAttribute('src');
        }
      }
    }),
  );

  // Collect active document stylesheets so formatting matches pixel-for-pixel
  const cssParts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      for (const rule of Array.from(rules)) {
        cssParts.push(rule.cssText);
      }
    } catch {
      // Skip cross-origin sheets that disallow rule access
    }
  }

  const pageRule = buildCssPageRule(options.paperSize, options.orientation ?? 'PORTRAIT');

  const safeBase = options.fileNameBase
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  const fileName = `${safeBase}.html`;

  const escapedTitle = options.title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapedTitle}</title>
<style>
${cssParts.join('\n')}
${pageRule}
html, body { background: #F1F5F9; padding: 24px 16px; margin: 0; font-family: "Public Sans", system-ui, -apple-system, sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
.print-sheet { box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08); margin: 0 auto; box-sizing: border-box; position: relative; background: #FFFFFF; }
@media print {
  html, body { background: #FFFFFF !important; padding: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .print-sheet { box-shadow: none !important; border: none !important; max-width: 100% !important; width: 100% !important; margin: 0 !important; padding: 0 !important; }
  .print-sheet-cert { padding: 13mm 14mm !important; }
  .print-sheet-cert[data-paper-size="A5"] { padding: 9.5mm 10.5mm !important; }
  .cert-security-layer { display: block !important; position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; pointer-events: none !important; z-index: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .register-date-red, input.register-date-red { color: #B91C1C !important; font-weight: 600 !important; }
  .print-page-break { break-before: page !important; page-break-before: always !important; }
}
</style>
</head>
<body>
${clone.outerHTML}
</body>
</html>`;

  const blob = new Blob([htmlDoc], {type: 'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}
