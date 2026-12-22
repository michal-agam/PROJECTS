import { describe, expect, it } from 'vitest';
import { SAMPLES } from '@/lib/samples';
import { extractDates, findQuote, quoteHasAmount, quoteHasDate, verifyAnalysis } from '@/lib/verify';
import { base } from './fixture';

const today = '2027-01-10';

describe('findQuote', () => {
  it('מתעלם מרווחים, גרשיים וסימני כיווניות, ומחזיר מיקום במקור', () => {
    const src = 'שלום,\n  סך של\u200f 250   ש״ח לתשלום';
    const at = findQuote(src, 'סך של 250 ש"ח');
    expect(at && src.slice(at.start, at.end)).toBe('סך של\u200f 250   ש״ח');
  });
  it('מזהה שני גרשים כגרשיים', () => expect(findQuote("250 ש''ח", '250 ש"ח')).not.toBeNull());
  it('לא מתאים חלק ממספר', () => {
    expect(findQuote('סכום 1,250 ש"ח', '250 ש"ח')).toBeNull();
    expect(findQuote('עד 15.1.2027', '5.1.2027')).toBeNull();
    expect(findQuote('סכום 1,250 ש"ח ואז 250 ש"ח', '250 ש"ח')?.start).toBe(19);
  });
  it('ציטוט ריק אינו התאמה', () => expect(findQuote('טקסט', ' ')).toBeNull());
});

describe('תאריכים בציטוט', () => {
  it.each([
    'עד 03.04.2027',
    'עד 3/4/27',
    'עד ליום 3 באפריל 2027',
    'עד 3-4-2027',
    '2027-04-03',
    'by April 3, 2027',
    'by 3rd of April 2027'
  ])('%s', (q) => expect(quoteHasDate(q, '2027-04-03')).toBe(true));
  it('יום לפני חודש', () => expect(quoteHasDate('עד 03.04.2027', '2027-03-04')).toBe(false));
  it('בלי שנה אינו ודאי', () => expect(quoteHasDate('עד 3 באפריל', '2027-04-03')).toBe(false));
  it('תאריך לא חוקי לא מחולץ', () => expect(extractDates('45.13.2027').dates).toEqual([]));
});

describe('סכומים בציטוט', () => {
  it('מזהה פסיקים ואגורות', () => {
    expect(quoteHasAmount('סך 1,250.50 ש"ח', 1250.5)).toBe(true);
    expect(quoteHasAmount('₪250.', 250)).toBe(true);
  });
  it('לא טועה בתאריך, באחוז או בחלק ממספר', () => {
    expect(quoteHasAmount('עד 15.02.2027', 2027)).toBe(false);
    expect(quoteHasAmount('ריבית 5%', 5)).toBe(false);
    expect(quoteHasAmount('סך 1,250', 250)).toBe(false);
  });
});

describe('verifyAnalysis', () => {
  it('פרטים נכונים נשארים ודאיים', () => {
    const r = verifyAnalysis(base, today);
    expect([r.deadlines[0]?.certainty, r.amounts[0]?.certainty, r.urgency]).toEqual(['certain', 'certain', 'low']);
  });
  it('ציטוט מומצא או ערך שאינו בציטוט נהיים uncertain', () => {
    const r = verifyAnalysis(
      {
        ...base,
        deadlines: [{ ...base.deadlines[0]!, date: '2027-02-16' }],
        amounts: [{ ...base.amounts[0]!, quote: 'סך של 1,250 דולר' }]
      },
      today
    );
    expect([r.deadlines[0]?.certainty, r.amounts[0]?.certainty]).toEqual(['uncertain', 'uncertain']);
  });
  it('הדחיפות רק עולה', () => {
    expect(verifyAnalysis(base, '2027-02-08').urgency).toBe('high');
    expect(verifyAnalysis(base, '2027-02-07').urgency).toBe('low');
    expect(verifyAnalysis(base, '2027-03-01').urgency).toBe('high');
    expect(verifyAnalysis({ ...base, urgency: 'high' }, today).urgency).toBe('high');
  });
  it('תאריך לא ודאי לא מעלה דחיפות', () => {
    const d = [{ ...base.deadlines[0]!, certainty: 'uncertain' as const }];
    expect(verifyAnalysis({ ...base, deadlines: d }, '2027-02-14').urgency).toBe('low');
  });
  it('תאריך יחסי נשאר ודאי כשהציטוט קיים', () => {
    const r = verifyAnalysis(
      { ...base, transcript: 'תוך 30 יום מקבלת המכתב', deadlines: [{ date: null, label: '30 יום', quote: 'תוך 30 יום מקבלת המכתב', certainty: 'certain' }] },
      today
    );
    expect(r.deadlines[0]?.certainty).toBe('certain');
  });
  it.each(['לשלם 1,250 ש"ח עד 16.02.2027', 'לשלם 900 ש"ח', 'לשלם עד 16 בפברואר'])('כותרת לא מאומתת מוחלפת: %s', (title) =>
    expect(verifyAnalysis({ ...base, title }, today).title).toBe('לטפל במכתב מעיריית נווה אלון')
  );
  it.each(['לשלם 1,250 ש"ח עד 15.02.2027', 'לשלם עד 15.2', 'להגיש טופס 101'])('כותרת תקינה נשארת: %s', (title) =>
    expect(verifyAnalysis({ ...base, title }, today).title).toBe(title)
  );
  it('מזהיר כשבהסבר יש סכום לא מאומת', () =>
    expect(verifyAnalysis({ ...base, summary: 'שלמו 999 ש"ח.' }, today).uncertain).toHaveLength(1));
});

it.each(SAMPLES.map((s) => [s.id, s] as const))('דוגמה %s: כל הפרטים ודאיים', (_id, s) => {
  for (const day of ['2027-01-10', '2027-12-25', '2028-02-27']) {
    const r = s.build(day);
    expect([...r.deadlines, ...r.amounts].every((f) => f.certainty === 'certain')).toBe(true);
    expect(r.urgency).toBe({ parking: 'mid', pension: 'high', water: 'low' }[s.id]);
    expect(r.title.length).toBeLessThanOrEqual(60);
    expect(r.title).not.toContain('לטפל במכתב');
  }
});
