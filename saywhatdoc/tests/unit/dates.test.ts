import { describe, expect, it } from 'vitest';
import { addDays, daysLeft, daysLeftText, sortDeadlines, todayInIsrael } from '@/lib/dates';

describe('todayInIsrael', () => {
  it('מתחלף בחצות בישראל, בחורף ובקיץ', () => {
    expect(todayInIsrael(new Date('2027-01-10T21:59:59Z'))).toBe('2027-01-10');
    expect(todayInIsrael(new Date('2027-01-10T22:00:00Z'))).toBe('2027-01-11');
    expect(todayInIsrael(new Date('2027-07-10T20:59:59Z'))).toBe('2027-07-10');
    expect(todayInIsrael(new Date('2027-07-10T21:00:00Z'))).toBe('2027-07-11');
  });
});

describe('daysLeft', () => {
  it('לא מושפע ממעבר שעון', () => {
    expect(daysLeft('2027-03-27', '2027-03-25')).toBe(2);
    expect(daysLeft('2027-11-01', '2027-10-30')).toBe(2);
    expect(daysLeft('2027-01-01', '2026-12-31')).toBe(1);
  });
  it('ניסוח לפי האפיון', () => {
    expect(daysLeftText(0)).toBe('היום הוא היום האחרון');
    expect(daysLeftText(1)).toBe('נשאר יום אחד');
    expect(daysLeftText(5)).toBe('נשארו 5 ימים');
    expect(daysLeftText(-4)).toBe('התאריך עבר לפני 4 ימים');
  });
});

it('הקרוב ראשון, אחריו מה שעבר, ובסוף תאריך יחסי', () => {
  const t = '2027-01-10';
  const list = [null, addDays(t, -2), addDays(t, 9), addDays(t, 0), addDays(t, -30)].map((date) => ({ date }));
  expect(sortDeadlines(list, t).map((d) => d.date)).toEqual(['2027-01-10', '2027-01-19', '2027-01-08', '2026-12-11', null]);
});
