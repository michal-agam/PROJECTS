# SayWhatDoc

**מה הם רוצים?** מצלמים מכתב רשמי, ומקבלים בעברית פשוטה: מה רוצים מכם, עד מתי ומה עושים עכשיו.

Next.js, TypeScript, Zod ו-Claude API. אין מסד נתונים, והמכתבים לא נשמרים.

## הרצה מקומית

```bash
npm install
cp .env.example .env.local   # ולמלא ANTHROPIC_API_KEY
npm run dev
```

שלושת המכתבים לדוגמה עובדים גם בלי מפתח.

## בדיקות

```bash
npm run typecheck
npm test
npx playwright install chromium webkit   # פעם אחת
npm run build && npm run test:e2e
```

## Vercel

- **Root Directory:** `saywhatdoc`
- **משתני סביבה:** `ANTHROPIC_API_KEY` (חובה), `ANTHROPIC_MODEL` (לא חובה, ברירת המחדל `claude-sonnet-5-6`)
- **Firewall:** מגבלת קצב ל-`/api/analyze`, 10 בקשות ב-10 דקות לכל IP

## איפה מה

| קובץ | תפקיד |
|---|---|
| `lib/prompt.ts` | ההנחיות למודל |
| `lib/schema.ts` | מבנה התשובה |
| `lib/verify.ts` | בדיקה שכל תאריך וסכום באמת כתובים במכתב |
| `lib/samples.ts` | המכתבים לדוגמה |
| `app/api/analyze/route.ts` | ה-API |
