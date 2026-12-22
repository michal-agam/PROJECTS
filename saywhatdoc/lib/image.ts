import { MAX_BYTES } from './schema';

const MAX_SIDE = 2000;
const QUALITIES = [0.88, 0.8, 0.7, 0.6];
/** מקום לכותרות של multipart מתוך מגבלת הבקשה. */
const BUDGET = MAX_BYTES - 64 * 1024;

export class ImageError extends Error {
  constructor(readonly code: 'UNSUPPORTED' | 'TOO_LARGE') {
    super(code);
  }
}

async function draw(file: File): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    // מתקן סיבוב לפי EXIF. הציור על canvas מסיר את שאר המידע.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImageError('UNSUPPORTED');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImageError('UNSUPPORTED');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new ImageError('UNSUPPORTED'))), 'image/jpeg', quality)
  );

export async function shrinkImages(files: File[]): Promise<Blob[]> {
  const canvases: HTMLCanvasElement[] = [];
  for (const file of files) canvases.push(await draw(file));
  for (const quality of QUALITIES) {
    const blobs = await Promise.all(canvases.map((c) => toJpeg(c, quality)));
    if (blobs.reduce((n, b) => n + b.size, 0) <= BUDGET) return blobs;
  }
  throw new ImageError('TOO_LARGE');
}
