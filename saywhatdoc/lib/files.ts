import { inflateSync } from 'node:zlib';

export type FileType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

/** סוג הקובץ לפי התוכן, לא לפי הסיומת. */
export function sniff(b: Buffer): FileType | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
  return null;
}

const PAGE = /\/Type\s*\/Page(?![A-Za-z])/;
const MAX_INFLATED = 16 * 1024 * 1024;

/**
 * סופר עמודים בלי ספריית PDF: אובייקטים גלויים, ואובייקטים בתוך ObjStm דחוס.
 * מחזיר null אם אי אפשר לדעת, למשל בקובץ מוצפן.
 */
export function countPdfPages(buf: Buffer): number | null {
  const src = buf.toString('latin1');
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(src)) return null;
  const pages = new Set<string>();
  let budget = MAX_INFLATED;

  const objects = /(?<!\d)(\d{1,10})\s+\d{1,5}\s+obj\b/g;
  for (let m = objects.exec(src); m; m = objects.exec(src)) {
    const from = objects.lastIndex;
    const endObj = src.indexOf('endobj', from);
    const streamAt = src.indexOf('stream', from);
    const end = endObj === -1 ? src.length : endObj;
    const hasStream = streamAt !== -1 && streamAt < end;
    const dict = src.slice(from, hasStream ? streamAt : end);
    if (!hasStream) {
      if (PAGE.test(dict)) pages.add(m[1] ?? '');
      objects.lastIndex = end;
      continue;
    }
    let dataAt = streamAt + 6;
    if (src[dataAt] === '\r') dataAt++;
    if (src[dataAt] === '\n') dataAt++;
    const dataEnd = src.indexOf('endstream', dataAt);
    if (dataEnd === -1) break;
    objects.lastIndex = dataEnd;
    if (!/\/Type\s*\/ObjStm/.test(dict)) continue;

    try {
      const raw = buf.subarray(dataAt, dataEnd);
      const body = /\/FlateDecode/.test(dict) ? inflateSync(raw, { maxOutputLength: budget, finishFlush: 2 }) : raw;
      budget -= body.length;
      if (budget <= 0) return null;
      const text = body.toString('latin1');
      const first = Number(/\/First\s+(\d+)/.exec(dict)?.[1]);
      const header = text.slice(0, first).trim().split(/\s+/).map(Number);
      for (let i = 0; i + 1 < header.length; i += 2) {
        const next = header[i + 3];
        const chunk = text.slice(first + (header[i + 1] ?? 0), next === undefined ? undefined : first + next);
        if (PAGE.test(chunk)) pages.add(String(header[i]));
      }
    } catch {
      return null;
    }
  }
  return pages.size || null;
}
