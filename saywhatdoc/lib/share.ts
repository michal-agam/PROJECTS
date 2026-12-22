import { formatDate } from './dates';
import type { Amount, Analysis } from './schema';

export function formatAmount({ value, currency }: Pick<Amount, 'value' | 'currency'>): string {
  try {
    return new Intl.NumberFormat('he-IL', {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

/** מסיר רצפים של 5 ספרות ומעלה: תעודת זהות, חשבון, דוח. תאריכים וסכומים נשארים. */
export function redact(text: string): string {
  return text.replace(/\d(?:[\d/.\-]*\d)?/g, (m) => {
    if (/^\d{1,2}([./-])\d{1,2}\1(\d{2}|\d{4})$/.test(m) || /^\d{4}-\d{2}-\d{2}$/.test(m)) return m;
    if (/^\d+\.\d{2}$/.test(m) && m.length < 9) return m;
    return m.replace(/\D/g, '').length >= 5 ? '[מספר הוסר]' : m;
  });
}

export function whatsappText(a: Analysis): string {
  const lines = [`*${redact(a.title)}*`];
  if (a.sender) lines.push(`מאת: ${redact(a.sender)}`);
  lines.push('', redact(a.summary));
  const facts = [
    ...a.deadlines
      .filter((d) => d.certainty === 'certain')
      .map((d) => (d.date ? `${redact(d.label)}: ${formatDate(d.date)}` : redact(d.label))),
    ...a.amounts.filter((x) => x.certainty === 'certain').map((x) => `${redact(x.label)}: ${formatAmount(x)}`)
  ];
  if (facts.length) lines.push('', ...facts);
  lines.push('', 'מה עושים עכשיו:', ...a.steps.map((s, i) => `${i + 1}. ${redact(s)}`));
  if (a.uncertain.length || [...a.deadlines, ...a.amounts].some((f) => f.certainty === 'uncertain')) {
    lines.push('', 'יש פרטים שלא בטוחים. כדאי לבדוק במכתב עצמו.');
  }
  return lines.join('\n');
}
