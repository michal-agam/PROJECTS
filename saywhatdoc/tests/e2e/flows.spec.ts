import { expect, test, type Page } from '@playwright/test';
import { base } from '../unit/fixture';

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const dots = (iso: string) => iso.split('-').reverse().join('.');
const due = day(40);
const result = {
  ...base,
  draftReply: 'שלום, [שם מלא]',
  deadlines: [{ ...base.deadlines[0]!, date: due, quote: `עד ליום ${dots(due)}` }],
  transcript: `יש לשלם סך של 1,250 ש״ח\nעד ליום ${dots(due)} בלבד.`
};
const TEXT = 'זהו מכתב רשמי לדוגמה, ארוך מספיק כדי שהאתר יסכים לשלוח אותו לניתוח.';

const mock = (page: Page, body: object, status = 200) =>
  page.route('**/api/analyze', (r) => r.fulfill({ status, json: body }));

/** תמונה אמיתית וגדולה, שנוצרת בדפדפן. */
async function photo(page: Page, name = 'a.png') {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 2600;
    c.height = 3400;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 2600, 3400);
    x.fillStyle = '#000';
    x.fillRect(200, 200, 900, 60);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  return { name, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

async function paste(page: Page) {
  await page.getByRole('button', { name: 'להדביק טקסט במקום' }).click();
  await page.getByRole('textbox').fill(TEXT);
  await page.getByRole('button', { name: 'להבין את המכתב' }).click();
}

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && list.push(m.text()));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('מה הם רוצים?');
});
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]));

test('דוגמה: תשובה, הדגשת מקור, צעדים וטיוטה', async ({ page }) => {
  await page.getByRole('button', { name: /דוח חניה/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByText('צריך לטפל')).toBeVisible();
  await page.getByRole('button', { name: /: הקנס$/ }).click();
  await expect(page.locator('mark')).toContainText('250 ש"ח');
  await expect(page.locator('mark')).toBeInViewport();
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'לנסח תשובה' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(/\[שם מלא\]/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const wa = await page.getByRole('link', { name: 'לשלוח בוואטסאפ' }).getAttribute('href');
  expect(decodeURIComponent(wa!)).toContain('עיריית נווה אלון');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'להוסיף ליומן' }).click()]);
  expect(download.suggestedFilename()).toBe('saywhatdoc.ics');
  await page.getByRole('button', { name: 'מכתב נוסף' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('מה הם רוצים?');
});

test('צילום עד תשובה, כולל הקטנה ל-JPEG', async ({ page }) => {
  await mock(page, { ok: true, result });
  // Playwright לא חושף ב-WebKit את תוכן הקבצים שבבקשה, ולכן בודקים אותם בתוך הדף
  await page.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (url, init) => {
      if (init?.body instanceof FormData) {
        const file = init.body.get('pages') as File;
        const bitmap = await createImageBitmap(file);
        const head = [...new Uint8Array(await file.slice(0, 3).arrayBuffer())];
        Object.assign(window, { sent: { head, w: bitmap.width, h: bitmap.height, small: file.size < 4 * 1024 * 1024 } });
      }
      return original(url, init);
    };
  });
  await page.getByTestId('camera').setInputFiles(await photo(page));
  await page.getByRole('button', { name: 'להבין את המכתב' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('לשלם את הקנס');
  await expect(page.getByText('נשארו', { exact: false }).first()).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { sent: object }).sent)).toEqual({ head: [0xff, 0xd8, 0xff], w: 1529, h: 2000, small: true });
});

test('כמה עמודים: הוספה, הזזה במקלדת, מחיקה ומגבלה', async ({ page }) => {
  const p = await photo(page);
  await page.getByTestId('picker').setInputFiles([p, { ...p, name: 'b.png' }]);
  await expect(page.locator('.pages li')).toHaveCount(2);
  await page.getByRole('button', { name: 'לאחר את עמוד 1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('העמוד עבר למקום 2');
  await page.getByTestId('adder').setInputFiles([1, 2, 3, 4].map((i) => ({ ...p, name: `${i}.png` })));
  await expect(page.locator('.pages li')).toHaveCount(5);
  await expect(page.getByText('השארנו את 5 הראשונים')).toBeVisible();
  await expect(page.getByRole('button', { name: 'להוסיף עמוד' })).toHaveCount(0);
  await page.getByRole('button', { name: 'למחוק את עמוד 5' }).click();
  await expect(page.locator('.pages li')).toHaveCount(4);
});

test('הדבקה: הודעות על שדה ריק וטקסט קצר', async ({ page }) => {
  await mock(page, { ok: true, result });
  await page.getByRole('button', { name: 'להדביק טקסט במקום' }).click();
  const go = page.getByRole('button', { name: 'להבין את המכתב' });
  await go.click();
  await expect(page.locator('#paste-error')).toHaveText('עוד לא הדבקתם טקסט. הדביקו את המכתב ונסו שוב.');
  await page.getByRole('textbox').fill('קצר');
  await go.click();
  await expect(page.locator('#paste-error')).toHaveText('הטקסט קצר מדי. הדביקו את המכתב המלא.');
  await page.getByRole('textbox').fill(TEXT);
  await go.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('לשלם את הקנס');
});

test('ביטול וחזרה בדפדפן מחזירים לבית', async ({ page }) => {
  await page.route('**/api/analyze', () => {});
  await paste(page);
  await page.getByRole('button', { name: 'לבטל' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('מה הם רוצים?');
  await page.getByRole('button', { name: /הפסקת מים/ }).click();
  await expect(page.getByText('רק לידיעה')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('מה הם רוצים?');
});

for (const [code, status, message, label] of [
  ['BAD_INPUT', 400, 'לא קיבלנו מכתב תקין.', 'לבחור שוב'],
  ['TOO_LARGE', 413, 'הקובץ גדול מדי', 'לבחור קובץ אחר'],
  ['UNSUPPORTED', 415, 'אפשר לשלוח תמונה או PDF.', 'לבחור קובץ אחר'],
  ['NOT_LETTER', 422, 'לא מצאנו כאן מכתב.', 'לבחור תמונה אחרת'],
  ['UNREADABLE', 422, 'התמונה לא מספיק חדה', 'לצלם שוב'],
  ['RATE_LIMITED', 429, 'נשלחו הרבה מכתבים', 'לנסות שוב'],
  ['AI_FAILED', 502, 'לא הצלחנו לקרוא את המכתב', 'לנסות שוב'],
  ['TIMEOUT', 504, 'הקריאה נמשכה יותר מדי זמן', 'לנסות שוב']
] as const)
  test(`שגיאה ${code}`, async ({ page }) => {
    await mock(page, { ok: false, code }, status);
    await paste(page);
    await expect(page.locator('main [role=alert]')).toContainText(message);
    await expect(page.getByRole('button', { name: label })).toBeVisible();
  });

test('חסימה של חומת האש בלי JSON', async ({ page }) => {
  await page.route('**/api/analyze', (r) => r.fulfill({ status: 429, body: 'Too many' }));
  await paste(page);
  await expect(page.locator('main [role=alert]')).toContainText('נשלחו הרבה מכתבים');
});

test('אין רשת, וניסיון חוזר בלי להעלות מחדש', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/analyze', (r) => (++calls === 1 ? r.abort() : r.fulfill({ json: { ok: true, result } })));
  await page.getByTestId('picker').setInputFiles(await photo(page));
  await page.getByRole('button', { name: 'להבין את המכתב' }).click();
  await expect(page.locator('main [role=alert]')).toContainText('אין חיבור לאינטרנט');
  await page.getByRole('button', { name: 'לנסות שוב' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('לשלם את הקנס');
  expect(calls).toBe(2);
});

test('ספק, הונאה, עמוד חסר ותאריך שעבר', async ({ page }) => {
  await mock(page, {
    ok: true,
    result: {
      ...result,
      missingPages: true,
      scamSigns: ['לחץ לשלם מיד'],
      uncertain: ['לא ברור לאן לשלם'],
      deadlines: [{ ...result.deadlines[0]!, date: day(-10) }],
      amounts: [{ ...base.amounts[0]!, quote: 'לא קיים', certainty: 'uncertain' }]
    }
  });
  await paste(page);
  await expect(page.getByText('יש כאן סימנים שמופיעים גם במכתבים מזויפים')).toBeVisible();
  await expect(page.getByText('נראה שחסר עמוד במכתב')).toBeVisible();
  await expect(page.getByText('לא בטוחים, בדקו במכתב')).toBeVisible();
  await expect(page.getByText(/התאריך עבר לפני/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'להוסיף ליומן' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'לשלוח בוואטסאפ' })).toHaveClass(/btn-main/);
  await page.getByRole('button', { name: 'להשלים את הטקסט ולנתח מחדש' }).click();
  await expect(page.getByRole('textbox')).toHaveValue(TEXT);
});

test('אין גלילה לרוחב ב-320 פיקסלים', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: /דוח חניה/ }).click();
  expect(await wide()).toBeLessThanOrEqual(0);
  for (const path of ['/privacy', '/accessibility']) {
    await page.goto(path);
    expect(await wide()).toBeLessThanOrEqual(0);
  }
});

test('שום דבר לא נשמר, וכותרות האבטחה קיימות', async ({ page, request }) => {
  await page.getByRole('button', { name: /דוח חניה/ }).click();
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie, location.search])).toEqual([0, 0, '', '']);
  const h = (await request.get('/')).headers();
  expect(h['content-security-policy']).toContain("'nonce-");
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['x-content-type-options']).toBe('nosniff');
});
