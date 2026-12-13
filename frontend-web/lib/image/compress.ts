/** Longest side in pixels, per upload kind. KYC documents are never compressed. */
export const MAX_SIDE = { artwork: 2560, avatar: 1024 } as const;

/** Fits width x height inside maxSide, keeping the aspect ratio. Never upscales. */
export function fitWithin(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Downscales and re-encodes a photo before upload. Returns the original file when it is not a
 * JPEG/PNG/WebP/HEIC, when the browser can't process it, or when the result isn't smaller.
 */
export async function compressImage(file: File, kind: keyof typeof MAX_SIDE): Promise<File> {
  const heic = file.type === "image/heic" || file.type === "image/heif";
  if (!heic && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  const url = URL.createObjectURL(file);
  try {
    // <img> applies the EXIF rotation before the re-encode drops the EXIF block. Not createImageBitmap:
    // Firefox rejects some EXIF-rotated JPEGs there.
    const img = new Image();
    img.src = url;
    await img.decode();
    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, MAX_SIDE[kind]);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
    // PNG goes to WebP, not JPEG, so transparency survives. A browser without WebP encoding returns PNG.
    const type = heic || file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    // HEIC is converted even when it grows: the upload endpoints don't accept it.
    if (!blob || (!heic && blob.size >= file.size)) return file;
    return new File([blob], file.name, { type: blob.type, lastModified: file.lastModified });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}
