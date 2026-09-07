/**
 * Photo preparation before upload. Photos of past papers are usually several
 * megabytes straight off the phone — downscaling and re-encoding them keeps
 * uploads fast and the library storage bill tiny (it directly feeds the
 * admin's storage-vs-revenue gauge). Small photos pass through untouched so
 * quality and speed never suffer.
 */

const MAX_LONG_SIDE = 2400; // px — plenty for reading text on any screen
const REENCODE_IF_BYTES = 2.5 * 1024 * 1024; // re-encode only big files
const JPEG_QUALITY = 0.85;

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", JPEG_QUALITY),
  );
}

/** HEIC only decodes in Safari-family browsers — turn it into JPEG there. */
async function heicToJpeg(file: File): Promise<{ blob: Blob; type: string } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("decode failed"));
      i.src = url;
    });
    const long = Math.max(img.naturalWidth, img.naturalHeight) || 1;
    const scale = Math.min(1, MAX_LONG_SIDE / long);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await canvasToJpeg(canvas);
    return blob ? { blob, type: "image/jpeg" } : null;
  } catch {
    return null; // browser can't decode HEIC — the upload flow explains
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Returns a lighter upload payload. Never shrinks the photo below what a
 * reader needs, and returns the original untouched when it's already small.
 */
export async function prepareImage(file: File): Promise<{
  blob: Blob;
  type: string;
} | null> {
  const isHeic = file.type === "image/heic" || file.type === "image/heif";
  if (isHeic) return heicToJpeg(file);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { blob: file, type: file.type }; // let the viewer decide
  }

  const long = Math.max(bitmap.width, bitmap.height);
  const needsDownscale = long > MAX_LONG_SIDE;
  const needsReencode = file.size > REENCODE_IF_BYTES;
  if (!needsDownscale && !needsReencode) {
    bitmap.close();
    return { blob: file, type: file.type };
  }

  const scale = needsDownscale ? MAX_LONG_SIDE / long : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return { blob: file, type: file.type };
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await canvasToJpeg(canvas);
  if (!blob) return { blob: file, type: file.type };
  return { blob, type: "image/jpeg" };
}