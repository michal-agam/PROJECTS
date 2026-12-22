import { daysLeft, todayInIsrael } from './dates';
import type { Analysis } from './schema';

const BIDI = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/;

function normalizeChar(c: string): string {
  if (BIDI.test(c)) return '';
  if (/\s/.test(c)) return ' ';
  if ('״“”„‟"'.includes(c)) return '"';
  if ("׳’‘‚`´'".includes(c)) return "'";
  if ('־‐‑‒–—−'.includes(c)) return '-';
  return c;
}

/** מנרמל, ושומר לכל תו את מקומו בטקסט המקורי. */
function normalizeWithMap(text: string): { text: string; map: number[] } {
  let out = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = normalizeChar(text.charAt(i));
    if (c === '' || (c === ' ' && (out === '' || out.endsWith(' ')))) continue;
    out += c;
    map.push(i);
  }
  // שני גרשים רצופים הם גרשיים
  let merged = '';
  const mergedMap: number[] = [];
  for (let i = 0; i < out.length; i++) {
    const pair = out[i] === "'" && out[i + 1] === "'";
    merged += pair ? '"' : out.charAt(i);
    mergedMap.push(map[i] ?? 0);
    if (pair) i++;
  }
  return { text: merged, map: mergedMap };
}

export const normalize = (text: string) => normalizeWithMap(text).text.trim();

/**
 * מוצא ציטוט בתמלול ומחזיר את מקומו בטקסט המקורי.
 * ציטוט שחותך מספר באמצע ("250" מתוך "1,250") אינו נחשב התאמה.
 */
export function findQuote(transcript: string, quote: string): { start: number; end: number } | null {
  const needle = normalize(quote);
  if (needle.length < 2) return null;
  const { text, map } = normalizeWithMap(transcript);
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
    const before = text.slice(0, at);
    const after = text.slice(at + needle.length);
    const cutsStart = /^\d/.test(needle) && /\d[.,/-]?$/.test(before);
    const cutsEnd = /\d$/.test(needle) && /^[.,/-]?\d/.test(after);
    if (cutsStart || cutsEnd) continue;
    const start = map[at];
    const last = map[at + needle.length - 1];
    if (start === undefined || last === undefined) return null;
    return { start, end: last + 1 };
  }
  return null;
}

const MONTHS: Record<string, number> = {};
[
  ['ינואר', 'january', 'jan'],
  ['פברואר', 'february', 'feb'],
  ['מרץ', 'מרס', 'march', 'mar'],
  ['אפריל', 'april', 'apr'],
  ['מאי', 'may'],
  ['יוני', 'june', 'jun'],
  ['יולי', 'july', 'jul'],
  ['אוגוסט', 'august', 'aug'],
  ['ספטמבר', 'september', 'sept', 'sep'],
  ['אוקטובר', 'october', 'oct'],
  ['נובמבר', 'november', 'nov'],
  ['דצמבר', 'december', 'dec']
].forEach((names, i) => names.forEach((n) => (MONTHS[n] = i + 1)));
const MONTH_NAMES = Object.keys(MONTHS)
  .sort((a, b) => b.length - a.length)
  .join('|');

type FoundDate = { day: number; month: number; year: number | null };
const fullYear = (y: string | undefined) => (!y ? null : y.length === 2 ? 2000 + Number(y) : Number(y));

/** מחלץ תאריכים, ומחזיר גם את הטקסט בלעדיהם כדי שלא ייקראו כסכומים. */
export function extractDates(source: string): { dates: FoundDate[]; rest: string } {
  const dates: FoundDate[] = [];
  const add = (day: number, month: number, year: number | null) => {
    if (day < 1 || day > 31 || month < 1 || month > 12) return false;
    dates.push({ day, month, year });
    return true;
  };
  const rest = normalize(source)
    .replace(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, (m, y, mo, d) => (add(+d, +mo, +y) ? ' ' : m))
    .replace(/(?<![\d.,/])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/g, (m, d, _s, mo, y) =>
      add(+d, +mo, fullYear(y)) ? ' ' : m
    )
    .replace(
      new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?ב?-?(${MONTH_NAMES})\\.?(?:,?\\s+(\\d{4}))?(?![\\d\\p{L}])`, 'giu'),
      (m, d, name, y) => (add(+d, MONTHS[name.toLowerCase()] ?? 0, fullYear(y)) ? ' ' : m)
    )
    .replace(
      new RegExp(`(?<!\\p{L})(${MONTH_NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?!\\d)`, 'giu'),
      (m, name, d, y) => (add(+d, MONTHS[name.toLowerCase()] ?? 0, fullYear(y)) ? ' ' : m)
    );
  return { dates, rest };
}

const NUMBER = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';
const toNumber = (s: string) => Number(s.replaceAll(',', ''));

export function quoteHasDate(quote: string, iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  return extractDates(quote).dates.some((x) => x.year === y && x.month === m && x.day === d);
}

export function quoteHasAmount(quote: string, value: number): boolean {
  const { rest } = extractDates(quote);
  const found = rest.match(new RegExp(`(?<![\\d.,])(?:${NUMBER})(?![\\d%]|[.,]\\d| ?%)`, 'g')) ?? [];
  return found.some((n) => Math.abs(toNumber(n) - value) < 0.005);
}

/** מספרים שצמוד אליהם סימן מטבע. */
function moneyIn(text: string): number[] {
  const { rest } = extractDates(text);
  const cur = '(?:₪|\\$|€|£|ש"ח|שח|שקל(?:ים)?|דולר(?:ים)?|אירו|NIS|ILS|USD|EUR)';
  const re = new RegExp(`${cur}\\s?(${NUMBER})|(${NUMBER})\\s?${cur}`, 'gi');
  return [...rest.matchAll(re)].map((m) => toNumber(m[1] ?? m[2] ?? ''));
}

/** האם הטקסט מזכיר תאריך או סכום שאין לו פרט ודאי תואם. */
function mentionsUnverified(text: string, a: Pick<Analysis, 'deadlines' | 'amounts'>): boolean {
  const okDates = a.deadlines.filter((d) => d.certainty === 'certain' && d.date).map((d) => d.date as string);
  const okAmounts = a.amounts.filter((x) => x.certainty === 'certain').map((x) => x.value);
  // תאריך קצר כמו 15.1
  const short = [...normalize(text).matchAll(/(?<![\d.,/])(\d{1,2})[./](\d{1,2})(?![\d./])/g)]
    .map((m) => ({ day: Number(m[1]), month: Number(m[2]), year: null }))
    .filter((d) => a.deadlines.some((x) => x.date && +x.date.slice(5, 7) === d.month && +x.date.slice(8) === d.day));
  const badDate = [...extractDates(text).dates, ...short].some(
    (f) =>
      !okDates.some((iso) => {
        const [y, m, d] = iso.split('-').map(Number);
        return f.day === d && f.month === m && (f.year === null || f.year === y);
      })
  );
  const uncertainAmounts = a.amounts.filter((x) => x.certainty === 'uncertain').map((x) => x.value);
  const badAmount =
    moneyIn(text).some((n) => !okAmounts.some((v) => Math.abs(v - n) < 0.005)) ||
    uncertainAmounts.some((v) => quoteHasAmount(text, v) && !okAmounts.includes(v));
  return badDate || badAmount;
}

const UNVERIFIED_NOTE = 'בהסבר או בצעדים מופיע תאריך או סכום שלא הצלחנו לאמת. בדקו אותו במכתב.';

export function verifyAnalysis(input: Analysis, today: string = todayInIsrael()): Analysis {
  const deadlines = input.deadlines.map((d) => {
    const ok = findQuote(input.transcript, d.quote) !== null && (d.date === null || quoteHasDate(d.quote, d.date));
    return ok ? d : { ...d, certainty: 'uncertain' as const };
  });
  const amounts = input.amounts.map((a) => {
    const ok = findQuote(input.transcript, a.quote) !== null && quoteHasAmount(a.quote, a.value);
    return ok ? a : { ...a, certainty: 'uncertain' as const };
  });
  const facts = { deadlines, amounts };

  const pressing = deadlines.some(
    (d) => d.certainty === 'certain' && d.date !== null && daysLeft(d.date, today) <= 7
  );
  const title = mentionsUnverified(input.title, facts)
    ? input.sender
      ? `לטפל במכתב מ${input.sender}`
      : 'לטפל במכתב'
    : input.title;

  const uncertain = [...input.uncertain];
  if ([input.summary, ...input.steps].some((t) => mentionsUnverified(t, facts))) {
    if (uncertain.length === 5) uncertain.pop();
    uncertain.push(UNVERIFIED_NOTE);
  }

  return { ...input, deadlines, amounts, title, uncertain, urgency: pressing ? 'high' : input.urgency };
}
