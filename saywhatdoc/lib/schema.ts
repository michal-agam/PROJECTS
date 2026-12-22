import { z } from 'zod';

const Certainty = z.enum(['certain', 'uncertain']);

export const ModelOutput = z.object({
  isLetter: z.boolean(),
  readable: z.boolean(),
  missingPages: z.boolean(),
  sender: z.string().max(120).nullable(),
  kind: z.string().max(60),
  letterDate: z.iso.date().nullable(),
  urgency: z.enum(['high', 'mid', 'low']),
  title: z.string().max(60),
  summary: z.string().max(400),
  deadlines: z
    .array(
      z.object({
        date: z.iso.date().nullable(),
        label: z.string().max(80),
        quote: z.string(),
        certainty: Certainty
      })
    )
    .max(5),
  amounts: z
    .array(
      z.object({
        value: z.number().nonnegative(),
        currency: z.string().length(3),
        label: z.string().max(80),
        quote: z.string(),
        certainty: Certainty
      })
    )
    .max(5),
  steps: z.array(z.string().max(160)).min(1).max(5),
  uncertain: z.array(z.string().max(200)).max(5),
  scamSigns: z.array(z.string().max(200)).max(5),
  draftReply: z.string().max(2000).nullable(),
  transcript: z.string()
});

export type ModelOutput = z.infer<typeof ModelOutput>;
export type Analysis = Omit<ModelOutput, 'isLetter' | 'readable'>;
export type Deadline = Analysis['deadlines'][number];
export type Amount = Analysis['amounts'][number];
export type Urgency = Analysis['urgency'];

export type LetterInput =
  | { kind: 'pages'; files: File[] }
  | { kind: 'pdf'; file: File }
  | { kind: 'text'; text: string };

export type ServerErrorCode =
  | 'BAD_INPUT'
  | 'TOO_LARGE'
  | 'UNSUPPORTED'
  | 'NOT_LETTER'
  | 'UNREADABLE'
  | 'RATE_LIMITED'
  | 'AI_FAILED'
  | 'TIMEOUT';
export type ErrorCode = ServerErrorCode | 'OFFLINE';

export type AnalyzeResponse = { ok: true; result: Analysis } | { ok: false; code: ServerErrorCode };

export const MAX_PAGES = 5;
export const MAX_BYTES = 4 * 1024 * 1024;
export const MIN_TEXT = 40;
export const MAX_TEXT = 20_000;
