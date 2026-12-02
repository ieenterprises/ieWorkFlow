import { PDFDocument } from 'pdf-lib';
import type { DocumentReference } from '@/lib/types';
import { getPublicUrl } from '@/lib/firebase-storage';
import { compressImageToJpeg } from '@/lib/report-export-utils';

/**
 * Resolves a storage path or URL and downloads its binary bytes,
 * falling back to `/api/download-proxy` to bypass browser CORS limits.
 */
export async function fetchAttachmentBuffer(
  docItem: DocumentReference | string,
  businessId: string
): Promise<ArrayBuffer | null> {
  const docPath = typeof docItem === 'string' ? docItem : docItem.path;
  const docUrl = typeof docItem === 'object' && docItem.url ? docItem.url : '';

  const resolveUrl = async (pathOrUrl: string): Promise<string> => {
    if (!pathOrUrl) return '';
    if (
      pathOrUrl.startsWith('http://') ||
      pathOrUrl.startsWith('https://') ||
      pathOrUrl.startsWith('data:') ||
      pathOrUrl.startsWith('blob:')
    ) {
      return pathOrUrl;
    }
    try {
      return await getPublicUrl(businessId, pathOrUrl);
    } catch {
      return '';
    }
  };

  const targetUrl = docUrl || (await resolveUrl(docPath));
  if (!targetUrl) return null;

  // 1. Direct fetch
  try {
    const directRes = await fetch(targetUrl);
    if (directRes.ok) {
      return await directRes.arrayBuffer();
    }
  } catch {
    // fallback to proxy
  }

  // 2. Proxy fetch
  try {
    const proxyRes = await fetch(`/api/download-proxy?url=${encodeURIComponent(targetUrl)}`);
    if (proxyRes.ok) {
      return await proxyRes.arrayBuffer();
    }
  } catch {
    // fallback to fresh URL
  }

  // 3. Re-resolve fresh download URL & retry proxy
  if (docPath) {
    try {
      const freshUrl = await getPublicUrl(businessId, docPath);
      if (freshUrl && freshUrl !== targetUrl) {
        const freshRes = await fetch(`/api/download-proxy?url=${encodeURIComponent(freshUrl)}`);
        if (freshRes.ok) {
          return await freshRes.arrayBuffer();
        }
      }
    } catch {
      // give up
    }
  }

  return null;
}

/**
 * Embeds a raster image buffer (JPEG, PNG, or browser-decodable image) centered onto an A4 page.
 */
export async function embedImageIntoPdfDoc(doc: PDFDocument, buffer: ArrayBuffer): Promise<boolean> {
  let embeddedImg: any = null;
  try {
    embeddedImg = await doc.embedJpg(buffer);
  } catch {
    try {
      const compressed = await compressImageToJpeg(buffer, 1600, 0.85);
      if (compressed) {
        embeddedImg = await doc.embedJpg(compressed.buffer);
      } else {
        embeddedImg = await doc.embedPng(buffer);
      }
    } catch {
      try {
        const blob = new Blob([buffer]);
        if (typeof createImageBitmap === 'function') {
          const imgBitmap = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = imgBitmap.width;
          canvas.height = imgBitmap.height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(imgBitmap, 0, 0);
          const dataUrl = canvas.toDataURL('image/png');
          const b64 = dataUrl.split(',')[1];
          const binaryStr = atob(b64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          embeddedImg = await doc.embedPng(bytes);
        }
      } catch (e) {
        console.warn('Could not decode image for PDF merge:', e);
      }
    }
  }

  if (!embeddedImg) return false;

  const a4Width = 595.28;
  const a4Height = 841.89;
  const margin = 28.35; // 10mm
  const usableW = a4Width - margin * 2;
  const usableH = a4Height - margin * 2;
  const dims = embeddedImg.scaleToFit(usableW, usableH);

  const page = doc.addPage([a4Width, a4Height]);
  const x = margin + (usableW - dims.width) / 2;
  const y = margin + (usableH - dims.height) / 2;
  page.drawImage(embeddedImg, {
    x,
    y,
    width: dims.width,
    height: dims.height,
  });
  return true;
}

/**
 * Merges a base PDF buffer (e.g., generated Invoice) with ordered supporting attachments
 * (PDFs or Images) in the exact sequence provided.
 */
export async function mergePdfWithAttachments(params: {
  basePdfBuffer: ArrayBuffer | Uint8Array;
  attachments: (DocumentReference | string)[];
  businessId: string;
}): Promise<{
  pdfBytes: Uint8Array;
  blob: Blob;
  attachedCount: number;
  skippedNames: string[];
}> {
  const { basePdfBuffer, attachments, businessId } = params;
  const masterPdf = await PDFDocument.load(basePdfBuffer, { ignoreEncryption: true });

  let attachedCount = 0;
  const skippedNames: string[] = [];

  for (const att of attachments) {
    const label =
      typeof att === 'string'
        ? att.split('/').pop() || att
        : att.name || att.path.split('/').pop() || 'Attachment';

    try {
      const buffer = await fetchAttachmentBuffer(att, businessId);
      if (!buffer) {
        skippedNames.push(label);
        continue;
      }

      const header = new Uint8Array(buffer.slice(0, 4));
      const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;

      if (isPdf) {
        const attachedPdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const pages = await masterPdf.copyPages(attachedPdf, attachedPdf.getPageIndices());
        pages.forEach((p) => masterPdf.addPage(p));
        attachedCount += 1;
      } else {
        const added = await embedImageIntoPdfDoc(masterPdf, buffer);
        if (added) {
          attachedCount += 1;
        } else {
          skippedNames.push(label);
        }
      }
    } catch (err) {
      console.warn(`Failed merging attachment "${label}":`, err);
      skippedNames.push(label);
    }
  }

  const pdfBytes = await masterPdf.save({ useObjectStreams: true });
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });

  return { pdfBytes, blob, attachedCount, skippedNames };
}

/**
 * Triggers printing of a combined PDF Blob via a hidden iframe (falling back to a new tab if blocked).
 */
export function printPdfBlob(blob: Blob, title: string = 'Document'): void {
  if (typeof window === 'undefined') return;
  const blobUrl = URL.createObjectURL(blob);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.opacity = '0.01';
  iframe.style.border = '0';
  iframe.title = title;
  iframe.src = blobUrl;

  let printed = false;
  const trigger = () => {
    if (printed) return;
    printed = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.warn('Direct PDF iframe print blocked, opening PDF tab instead:', err);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
        URL.revokeObjectURL(blobUrl);
      }, 60000);
    }
  };

  iframe.onload = () => {
    setTimeout(trigger, 350);
  };

  document.body.appendChild(iframe);
  setTimeout(trigger, 2000);
}

/**
 * Normalizes single-or-multiple file selection:
 * - Returns `files[0]` unchanged when 1 file is selected.
 * - When 2+ PDF/image files are selected, combines them into a single ordered PDF File
 *   so multi-page uploads work transparently with single-path document slots.
 */
export async function combineUploadedFiles(
  files: FileList | File[] | null | undefined,
  combinedNamePrefix = 'combined_documents'
): Promise<File | null> {
  if (!files || files.length === 0) return null;
  const list = Array.from(files);
  if (list.length === 1) return list[0];

  try {
    const mergedPdf = await PDFDocument.create();

    for (const file of list) {
      try {
        const buffer = await file.arrayBuffer();
        const header = new Uint8Array(buffer.slice(0, 4));
        const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;

        if (isPdf) {
          const attachedPdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
          const pages = await mergedPdf.copyPages(attachedPdf, attachedPdf.getPageIndices());
          pages.forEach((p) => mergedPdf.addPage(p));
        } else {
          await embedImageIntoPdfDoc(mergedPdf, buffer);
        }
      } catch (innerErr) {
        console.warn(`Could not merge file "${file.name}":`, innerErr);
      }
    }

    if (mergedPdf.getPageCount() > 0) {
      const pdfBytes = await mergedPdf.save({ useObjectStreams: true });
      const safePrefix = combinedNamePrefix.replace(/[^a-zA-Z0-9._-]/g, '_');
      return new File([pdfBytes], `${safePrefix}_${list.length}_pages.pdf`, { type: 'application/pdf' });
    }
  } catch (err) {
    console.warn('combineUploadedFiles failed, falling back to first file:', err);
  }

  return list[0];
}

/**
 * Infers a reliable MIME type from a filename, path, or URL.
 */
export function inferDocumentMimeType(nameOrPath: string, explicitType?: string): string {
  if (explicitType) return explicitType;
  const clean = (nameOrPath || '').split('?')[0];
  const parts = clean.split('.');
  const ext = parts.length > 1 ? parts.pop()?.toLowerCase() || '' : '';
  if (ext === 'pdf') return 'application/pdf';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
    return `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  }
  if (['doc', 'docx'].includes(ext)) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (['xls', 'xlsx'].includes(ext)) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  return 'image/jpeg';
}

/**
 * Opens a locally selected File in a new browser tab for quick pre-upload inspection.
 */
export function openLocalFileInNewTab(file: File): void {
  if (typeof window === 'undefined') return;
  const blobUrl = URL.createObjectURL(file);
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}
