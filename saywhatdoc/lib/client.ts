import { ImageError, shrinkImages } from './image';
import { MAX_BYTES, type Analysis, type AnalyzeResponse, type ErrorCode, type LetterInput } from './schema';

export type Outcome = { ok: true; result: Analysis } | { ok: false; code: ErrorCode };

/** חומת האש או Vercel עצמם עונים לפעמים בלי JSON. */
const BY_STATUS: Record<number, ErrorCode> = { 413: 'TOO_LARGE', 429: 'RATE_LIMITED', 504: 'TIMEOUT' };

export async function requestAnalysis(input: LetterInput, signal: AbortSignal): Promise<Outcome> {
  const form = new FormData();
  try {
    if (input.kind === 'text') form.set('text', input.text);
    else if (input.kind === 'pdf') {
      if (input.file.size > MAX_BYTES - 64 * 1024) return { ok: false, code: 'TOO_LARGE' };
      form.set('pdf', input.file);
    } else {
      const blobs = await shrinkImages(input.files);
      blobs.forEach((b, i) => form.append('pages', b, `page-${i + 1}.jpg`));
    }
  } catch (error) {
    return { ok: false, code: error instanceof ImageError ? error.code : 'UNSUPPORTED' };
  }

  let response: Response;
  try {
    response = await fetch('/api/analyze', { method: 'POST', body: form, signal });
  } catch {
    return { ok: false, code: 'OFFLINE' };
  }
  try {
    const body = (await response.json()) as AnalyzeResponse;
    if (typeof body.ok === 'boolean') return body;
  } catch {
    // לא JSON. ממשיכים לפי הסטטוס.
  }
  return { ok: false, code: BY_STATUS[response.status] ?? 'AI_FAILED' };
}
