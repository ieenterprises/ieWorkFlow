import JSZip from "jszip";

/**
 * Directly triggers a browser download for any Blob without requiring a server upload.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

/**
 * Creates a compressed ZIP file containing the PDF report and optionally a CSV summary.
 */
export async function createReportZip({
  pdfBlob,
  pdfFileName,
  csvContent,
  csvFileName,
  additionalFiles,
}: {
  pdfBlob: Blob;
  pdfFileName: string;
  csvContent?: string;
  csvFileName?: string;
  additionalFiles?: { name: string; content: string | Blob }[];
}): Promise<Blob> {
  const zip = new JSZip();

  // Add the PDF report
  zip.file(pdfFileName, pdfBlob);

  // Add CSV summary if provided
  if (csvContent && csvFileName) {
    zip.file(csvFileName, csvContent);
  }

  // Add any additional files (e.g., README or metadata)
  if (additionalFiles && additionalFiles.length > 0) {
    for (const file of additionalFiles) {
      zip.file(file.name, file.content);
    }
  }

  // Generate the compressed zip with maximum compression
  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: {
      level: 9,
    },
  });

  return zipBlob;
}

/**
 * Formats a file size in bytes to human-readable string (KB / MB).
 */
export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Downscales and compresses large images to JPEG to keep PDF file sizes small.
 */
export async function compressImageToJpeg(
  buffer: ArrayBuffer,
  maxDimension = 1600,
  quality = 0.8
): Promise<{ buffer: Uint8Array; width: number; height: number } | null> {
  try {
    const blob = new Blob([buffer]);
    let width = 0;
    let height = 0;
    let canvas: HTMLCanvasElement;

    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(blob);
      width = bitmap.width;
      height = bitmap.height;

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(bitmap, 0, 0, width, height);
    } else {
      const imgUrl = URL.createObjectURL(blob);
      const img = new window.Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = imgUrl;
      });

      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(imgUrl);
    }

    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const b64 = dataUrl.split(",")[1];
    const binaryStr = atob(b64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    return { buffer: bytes, width, height };
  } catch (error) {
    console.warn("Could not compress image fallback:", error);
    return null;
  }
}
