import { expect, it } from 'vitest';
import { buildIcs } from '@/lib/ics';
import { redact, whatsappText } from '@/lib/share';
import { base } from './fixture';

it('ics: יום שלם, תזכורת, בריחה וקיפול שורות', () => {
  const ics = buildIcs({ date: '2027-12-31', title: 'לשלם, עכשיו; '.repeat(8), description: 'א\nב' }, new Date('2027-01-01T10:00:00Z'));
  expect(ics).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101');
  expect(ics).toContain('DTSTAMP:20270101T100000Z');
  expect(ics).toContain('TRIGGER:-P1DT15H');
  expect(ics).toContain('DESCRIPTION:א\\nב');
  expect(ics.replace(/\r\n /g, '')).toContain('לשלם\\, עכשיו\\; ');
  for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
});

it('וואטסאפ בלי מספרים מזהים', () => {
  expect(redact('ת.ז. 123456789, חשבון 12-345-67890, דוח 1234/567')).not.toMatch(/\d{3}/);
  expect(redact('עד 15.02.2027, סך 1,250 ש"ח')).toBe('עד 15.02.2027, סך 1,250 ש"ח');
  const text = whatsappText({ ...base, summary: 'דוח מספר 99887766.', amounts: [{ ...base.amounts[0]!, certainty: 'uncertain' }] });
  expect(text).not.toContain('99887766');
  expect(text).not.toContain('1,250');
  expect(text).toContain('15 בפברואר 2027');
});
