import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { deflateSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/analyze/route';
import { countPdfPages } from '@/lib/files';
import { base } from './fixture';

/** שרת מקומי במקום Claude, כדי לבדוק את ה-SDK האמיתי מקצה לקצה. */
let server: Server;
let replies: { stop_reason: string; text: string; status?: number }[] = [];
let requests: Record<string, any>[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      requests.push(JSON.parse(raw));
      const r = replies.shift() ?? { stop_reason: 'end_turn', text: '{}' };
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify(
          r.status
            ? { type: 'error', error: { type: 'invalid_request_error', message: 'SECRET' } }
            : {
                id: 'msg_1', type: 'message', role: 'assistant', model: 'x', stop_sequence: null,
                stop_reason: r.stop_reason, usage: { input_tokens: 1, output_tokens: 1 },
                content: [{ type: 'text', text: r.text }]
              }
        )
      );
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  vi.stubEnv('ANTHROPIC_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
});
afterAll(() => server.close());

const logs: string[] = [];
beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'test');
  vi.stubEnv('ANTHROPIC_MODEL', '');
  replies = [];
  requests = [];
  logs.length = 0;
  for (const k of ['info', 'error'] as const) vi.spyOn(console, k).mockImplementation((...a) => void logs.push(a.join(' ')));
});

const good = (extra = {}) => ({ stop_reason: 'end_turn', text: JSON.stringify({ isLetter: true, readable: true, ...base, ...extra }) });
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(20).fill(0)]);
const pdf = (pages: number) =>
  Buffer.from('%PDF-1.4\n' + Array.from({ length: pages }, (_, i) => `${i + 3} 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n`).join('') + '2 0 obj\n<< /Type /Pages /Count 9 >>\nendobj\n');

async function send(parts: [string, string | Uint8Array][]) {
  const form = new FormData();
  for (const [k, v] of parts) typeof v === 'string' ? form.append(k, v) : form.append(k, new Blob([v as BlobPart]), 'f');
  const res = await POST(new Request('http://x/api/analyze', { method: 'POST', body: form }));
  return { status: res.status, body: await res.json(), res };
}

it('טקסט: תשובה תקינה, והתמלול הוא הטקסט שהודבק', async () => {
  replies = [good({ transcript: '' })];
  const { status, body, res } = await send([['text', base.transcript]]);
  expect(status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(body.result.transcript).toBe(base.transcript);
  expect(body.result.deadlines[0].certainty).toBe('certain');
  expect(body.result).not.toHaveProperty('isLetter');
  expect(requests[0]).toMatchObject({ model: 'claude-sonnet-5-6', output_config: { format: { type: 'json_schema' } } });
  expect(requests[0]).not.toHaveProperty('temperature');
});

it('תמונות נשלחות לפי הסדר, עם סוג לפי התוכן', async () => {
  replies = [good()];
  expect((await send([['pages', JPEG], ['pages', JPEG]])).status).toBe(200);
  expect(requests[0]!.messages[0].content.map((c: any) => c.source?.media_type ?? c.type)).toEqual(['image/jpeg', 'image/jpeg', 'text']);
});

it('PDF נשלח כמסמך', async () => {
  replies = [good()];
  expect((await send([['pdf', pdf(5)]])).status).toBe(200);
  expect(requests[0]!.messages[0].content[0]).toMatchObject({ type: 'document', source: { media_type: 'application/pdf' } });
});

it('פלט פסול: ניסיון שני אחד בלבד', async () => {
  replies = [{ stop_reason: 'end_turn', text: '{"title":1}' }, good()];
  expect((await send([['text', base.transcript]])).status).toBe(200);
  replies = [{ stop_reason: 'schema_enforcement_failed', text: '' }, { stop_reason: 'max_tokens', text: '{' }, good()];
  expect((await send([['text', base.transcript]])).body).toEqual({ ok: false, code: 'AI_FAILED' });
  expect(requests).toHaveLength(4);
});

it.each([
  ['BAD_INPUT', 400, [['text', 'קצר']]],
  ['BAD_INPUT', 400, []],
  ['BAD_INPUT', 400, [['text', 'א'.repeat(50)], ['pages', JPEG]]],
  ['BAD_INPUT', 400, [['pdf', Buffer.from('%PDF-1.4 שבור ואין בו עמודים')]]],
  ['TOO_LARGE', 413, [['text', 'א'.repeat(20_001)]]],
  ['TOO_LARGE', 413, Array(6).fill(['pages', JPEG])],
  ['TOO_LARGE', 413, [['pdf', pdf(6)]]],
  ['TOO_LARGE', 413, [['pages', new Uint8Array(4 * 1024 * 1024 + 1)]]],
  ['UNSUPPORTED', 415, [['pages', new TextEncoder().encode('GIF89a not supported')]]],
  ['UNSUPPORTED', 415, [['pages', pdf(1)]]],
  ['UNSUPPORTED', 415, [['pdf', JPEG]]]
] as [string, number, [string, string | Uint8Array][]][])('%s %i', async (code, status, parts) => {
  const r = await send(parts);
  expect([r.status, r.body]).toEqual([status, { ok: false, code }]);
  expect(requests).toHaveLength(0);
});

it('לא מכתב, לא קריא ושגיאת ספק', async () => {
  replies = [good({ isLetter: false })];
  expect((await send([['pages', JPEG]])).body.code).toBe('NOT_LETTER');
  replies = [good({ readable: false })];
  expect((await send([['pages', JPEG]])).body.code).toBe('UNREADABLE');
  replies = [{ stop_reason: '', text: '', status: 400 }];
  const failed = await send([['pages', JPEG]]);
  expect([failed.status, failed.body.code]).toEqual([502, 'AI_FAILED']);
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  expect((await send([['pages', JPEG]])).body.code).toBe('AI_FAILED');
});

it('היומן לא מכיל תוכן מהמכתב', async () => {
  replies = [good(), { stop_reason: '', text: '', status: 400 }];
  await send([['text', base.transcript]]);
  await send([['text', base.transcript]]);
  expect(logs.join('\n')).not.toMatch(/SECRET|ש״ח|15\.02/);
  expect(JSON.parse(logs[0]!)).toEqual({ code: 'OK', ms: expect.any(Number), input: 'text' });
});

it('סופר עמודים בתוך ObjStm דחוס', () => {
  const objs = ['<< /Type /Pages /Count 2 >>', '<< /Type /Page >>', '<</Type/Page/Parent 1 0 R>>'];
  let offset = 0;
  const head = objs.map((o, i) => { const h = `${i + 1} ${offset}`; offset += o.length + 1; return h; }).join(' ') + ' ';
  const data = deflateSync(Buffer.from(head + objs.join(' ')));
  const file = Buffer.concat([
    Buffer.from(`%PDF-1.5\n9 0 obj\n<< /Type /ObjStm /N 3 /First ${head.length} /Filter /FlateDecode /Length ${data.length} >>\nstream\n`),
    data,
    Buffer.from('\nendstream\nendobj\n')
  ]);
  expect(countPdfPages(file)).toBe(2);
});
