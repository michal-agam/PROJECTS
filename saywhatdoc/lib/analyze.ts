import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { FileType } from './files';
import { IMAGE_REQUEST, SYSTEM_PROMPT, textRequest } from './prompt';
import { ModelOutput, type Analysis, type ServerErrorCode } from './schema';
import { verifyAnalysis } from './verify';

export const TIME_LIMIT_MS = 50_000;

export type ServerInput =
  | { kind: 'pages'; pages: { type: Exclude<FileType, 'application/pdf'>; data: Buffer }[] }
  | { kind: 'pdf'; data: Buffer }
  | { kind: 'text'; text: string };

export class AnalyzeError extends Error {
  constructor(readonly code: ServerErrorCode) {
    super(code);
  }
}

function toContent(input: ServerInput): Anthropic.ContentBlockParam[] {
  switch (input.kind) {
    case 'text':
      return [{ type: 'text', text: textRequest(input.text) }];
    case 'pdf':
      return [
        {
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: input.data.toString('base64') }
        },
        { type: 'text', text: IMAGE_REQUEST }
      ];
    case 'pages':
      return [
        ...input.pages.map(
          (p): Anthropic.ImageBlockParam => ({
            type: 'image',
            source: { type: 'base64', media_type: p.type, data: p.data.toString('base64') }
          })
        ),
        { type: 'text', text: IMAGE_REQUEST }
      ];
  }
}

function parseOutput(message: Anthropic.Message): ModelOutput | null {
  if (message.stop_reason !== 'end_turn') return null;
  const text = message.content.filter((b) => b.type === 'text').at(-1)?.text;
  if (!text) return null;
  try {
    return ModelOutput.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

export async function analyzeLetter(input: ServerInput, clientSignal?: AbortSignal): Promise<Analysis> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY is not set');
    throw new AnalyzeError('AI_FAILED');
  }
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-6';
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const timeout = AbortSignal.timeout(TIME_LIMIT_MS);
  const signal = clientSignal ? AbortSignal.any([timeout, clientSignal]) : timeout;

  let output: ModelOutput | null = null;
  try {
    for (let attempt = 0; attempt < 2 && !output; attempt++) {
      const message = await client.messages.create(
        {
          model,
          max_tokens: 16_000,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: toContent(input) }],
          // effort נמוך כדי לעמוד ביעד של 20 שניות. לכוון מול סט האיכות.
          output_config: { effort: 'low', format: zodOutputFormat(ModelOutput) }
        },
        { signal }
      );
      output = parseOutput(message);
      if (message.stop_reason === 'refusal') break;
    }
  } catch (error) {
    if (signal.aborted || error instanceof Anthropic.APIConnectionTimeoutError) throw new AnalyzeError('TIMEOUT');
    // סוג וסטטוס בלבד. הודעת השגיאה עלולה לכלול תוכן מהבקשה.
    console.error('claude_error', error instanceof Anthropic.APIError ? error.status : 'unknown');
    throw new AnalyzeError('AI_FAILED');
  }

  if (!output) throw new AnalyzeError('AI_FAILED');
  const { isLetter, readable, ...analysis } = output;
  if (!isLetter) throw new AnalyzeError('NOT_LETTER');
  if (!readable) throw new AnalyzeError('UNREADABLE');
  // בטקסט מודבק המקור הוא הטקסט עצמו, ולא מה שהמודל העתיק ממנו
  return verifyAnalysis(input.kind === 'text' ? { ...analysis, transcript: input.text } : analysis);
}
