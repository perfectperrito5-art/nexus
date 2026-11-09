/**
 * Format-preserving photo optimization before upload.
 * Only formats Canvas can reliably re-encode without changing media type are
 * optimized. Animated GIFs and unsupported browser encoders pass through.
 */
const MAX_LONG_SIDE = 2400;
const REENCODE_IF_BYTES = 2.5 * 1024 * 1024;
const ENCODABLE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const JPEG_QUALITY = 0.86;
const WEBP_QUALITY = 0.86;

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => {
    const quality = type === "image/jpeg" ? JPEG_QUALITY : type === "image/webp" ? WEBP_QUALITY : undefined;
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

/** Return an optimized candidate only when it is smaller and keeps its MIME type. */
export async function prepareImage(
  file: File,
  declaredType = file.type,
): Promise<{ blob: Blob; type: string }> {
  if (!ENCODABLE_TYPES.has(declaredType)) {
    return { blob: file, type: declaredType || file.type };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { blob: file, type: declaredType };
  }

  try {
    const longSide = Math.max(bitmap.width, bitmap.height);
    const needsDownscale = longSide > MAX_LONG_SIDE;
    const needsReencode = file.size > REENCODE_IF_BYTES;
    if (!needsDownscale && !needsReencode) return { blob: file, type: declaredType };

    const scale = needsDownscale ? MAX_LONG_SIDE / longSide : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return { blob: file, type: declaredType };

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const candidate = await canvasToBlob(canvas, declaredType);
    // Browsers can fall back to PNG when an encoder is unavailable.
    // Reject a different MIME type and any candidate that is not smaller.
    if (!candidate || candidate.type !== declaredType || candidate.size >= file.size) {
      return { blob: file, type: declaredType };
    }
    return { blob: candidate, type: declaredType };
  } finally {
    bitmap.close();
  }
}