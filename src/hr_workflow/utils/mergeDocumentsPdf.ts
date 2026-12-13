import { PDFDocument } from 'pdf-lib';

export interface MergeSource {
  label: string;
  bytes: ArrayBuffer;
  contentType: string;
}

// A4 portrait, in PDF points.
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 36;

/** Draws an unsupported image format (e.g. WebP) to a canvas and exports PNG bytes. */
async function rasterizeToPng(bytes: ArrayBuffer, contentType: string): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: contentType }));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not convert image');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap.close();
  }
}

/**
 * The server guesses the content type from the file extension, which is
 * missing or wrong for some uploads (e.g. ".bin"), so sniff the real type
 * from the file's magic bytes and fall back to the declared one.
 */
function detectContentType(bytes: ArrayBuffer, declared: string): string {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf'; // %PDF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return declared.split(';')[0].trim().toLowerCase();
}

/**
 * Merges the given documents, in order, into one PDF. PDFs have every page
 * copied; JPEG/PNG/WebP images are placed on an A4 page, scaled to fit and
 * centred. Anything that can't be merged is skipped and returned by label.
 * `onProgress` is called before each source is processed (1-based).
 */
export async function mergeDocumentsToPdf(
  sources: MergeSource[],
  onProgress?: (current: number, total: number) => void
): Promise<{ bytes: Uint8Array; skipped: string[] }> {
  const merged = await PDFDocument.create();
  const skipped: string[] = [];

  for (let i = 0; i < sources.length; i++) {
    const { label, bytes } = sources[i];
    const contentType = detectContentType(bytes, sources[i].contentType);
    onProgress?.(i + 1, sources.length);
    try {
      if (contentType === 'application/pdf') {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const pages = await merged.copyPages(src, src.getPageIndices());
        pages.forEach((p) => merged.addPage(p));
      } else if (contentType.startsWith('image/')) {
        const image =
          contentType === 'image/jpeg' || contentType === 'image/jpg' ? await merged.embedJpg(bytes)
          : contentType === 'image/png' ? await merged.embedPng(bytes)
          : await merged.embedPng(await rasterizeToPng(bytes, contentType));
        const page = merged.addPage([A4_WIDTH, A4_HEIGHT]);
        const maxW = A4_WIDTH - PAGE_MARGIN * 2;
        const maxH = A4_HEIGHT - PAGE_MARGIN * 2;
        const scale = Math.min(maxW / image.width, maxH / image.height, 1);
        const w = image.width * scale;
        const h = image.height * scale;
        page.drawImage(image, { x: (A4_WIDTH - w) / 2, y: (A4_HEIGHT - h) / 2, width: w, height: h });
      } else {
        skipped.push(label);
      }
    } catch {
      skipped.push(label);
    }
  }

  return { bytes: await merged.save(), skipped };
}
