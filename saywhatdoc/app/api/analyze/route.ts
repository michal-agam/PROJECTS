import { AnalyzeError, analyzeLetter, type ServerInput } from '@/lib/analyze';
import { HTTP_STATUS } from '@/lib/errors';
import { countPdfPages, sniff } from '@/lib/files';
import {
  MAX_BYTES,
  MAX_PAGES,
  MAX_TEXT,
  MIN_TEXT,
  type AnalyzeResponse,
  type ServerErrorCode
} from '@/lib/schema';

export const runtime = 'nodejs';
export const maxDuration = 60;

const reply = (body: AnalyzeResponse, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function readInput(request: Request): Promise<ServerInput> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) throw new AnalyzeError('TOO_LARGE');
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new AnalyzeError('BAD_INPUT');
  }
  const pages = form.getAll('pages');
  const pdfs = form.getAll('pdf');
  const texts = form.getAll('text');
  if ([pages, pdfs, texts].filter((x) => x.length > 0).length !== 1) throw new AnalyzeError('BAD_INPUT');

  if (texts.length > 0) {
    const text = texts[0];
    if (texts.length > 1 || typeof text !== 'string') throw new AnalyzeError('BAD_INPUT');
    // טפסים נשלחים עם CRLF
    const trimmed = text.replace(/\r\n?/g, '\n').trim();
    if (trimmed.length < MIN_TEXT) throw new AnalyzeError('BAD_INPUT');
    if (trimmed.length > MAX_TEXT) throw new AnalyzeError('TOO_LARGE');
    return { kind: 'text', text: trimmed };
  }

  const files = [...pages, ...pdfs].filter((f): f is File => typeof f !== 'string');
  if (files.length !== pages.length + pdfs.length) throw new AnalyzeError('BAD_INPUT');
  if (files.length > MAX_PAGES || files.reduce((n, f) => n + f.size, 0) > MAX_BYTES) {
    throw new AnalyzeError('TOO_LARGE');
  }
  const buffers = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));

  if (pdfs.length > 0) {
    const data = buffers[0];
    if (!data || buffers.length > 1) throw new AnalyzeError('BAD_INPUT');
    if (sniff(data) !== 'application/pdf') throw new AnalyzeError('UNSUPPORTED');
    const count = countPdfPages(data);
    if (count === null) throw new AnalyzeError('BAD_INPUT');
    if (count > MAX_PAGES) throw new AnalyzeError('TOO_LARGE');
    return { kind: 'pdf', data };
  }

  return {
    kind: 'pages',
    pages: buffers.map((data) => {
      const type = sniff(data);
      if (!type || type === 'application/pdf') throw new AnalyzeError('UNSUPPORTED');
      return { type, data };
    })
  };
}

export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  let kind = 'unknown';
  // ביומן רק קוד תוצאה, משך וסוג קלט. לעולם לא תוכן מכתב.
  const log = (code: string) => console.info(JSON.stringify({ code, ms: Date.now() - started, input: kind }));
  try {
    const input = await readInput(request);
    kind = input.kind;
    const result = await analyzeLetter(input, request.signal);
    log('OK');
    return reply({ ok: true, result });
  } catch (error) {
    const code: ServerErrorCode = error instanceof AnalyzeError ? error.code : 'AI_FAILED';
    log(code);
    return reply({ ok: false, code }, HTTP_STATUS[code]);
  }
}
