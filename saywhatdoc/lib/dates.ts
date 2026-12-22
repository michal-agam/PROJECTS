const DAY = 86_400_000;

/** התאריך של היום בישראל, בתבנית YYYY-MM-DD. */
export function todayInIsrael(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** חישוב על תאריכי לוח ב-UTC, ולכן מעבר שעון לא משפיע. */
export function daysLeft(date: string, today: string = todayInIsrael()): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(`${date}T00:00:00Z`));
}

export function daysLeftText(days: number): string {
  if (days === 0) return 'היום הוא היום האחרון';
  if (days === 1) return 'נשאר יום אחד';
  if (days > 1) return `נשארו ${days} ימים`;
  return days === -1 ? 'התאריך עבר לפני יום אחד' : `התאריך עבר לפני ${-days} ימים`;
}

/** הקרוב ראשון, אחריו תאריכים שעברו, ובסוף תאריכים יחסיים. */
export function sortDeadlines<T extends { date: string | null }>(items: T[], today: string): T[] {
  const rank = (d: string | null) => {
    if (!d) return Infinity;
    const n = daysLeft(d, today);
    return n >= 0 ? n : 1_000_000 - n;
  };
  return [...items].sort((a, b) => {
    const x = rank(a.date);
    const y = rank(b.date);
    return x === y ? 0 : x - y;
  });
}
