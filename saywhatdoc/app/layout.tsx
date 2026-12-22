import type { Metadata, Viewport } from 'next';
import { Fredoka, IBM_Plex_Sans_Hebrew } from 'next/font/google';
import { headers } from 'next/headers';
import './globals.css';

const display = Fredoka({ weight: '500', subsets: ['hebrew', 'latin'], variable: '--font-display' });
const body = IBM_Plex_Sans_Hebrew({ weight: ['400', '600'], subsets: ['hebrew', 'latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: { default: 'SayWhatDoc | מה הם רוצים?', template: '%s | SayWhatDoc' },
  description: 'מצלמים מכתב רשמי, ומקבלים בעברית פשוטה: מה רוצים מכם, עד מתי ומה עושים עכשיו.'
};

export const viewport: Viewport = { themeColor: '#faf8ff' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // הדף נבנה בכל בקשה, כדי שה-nonce של ה-CSP יהיה חדש
  await headers();
  return (
    <html lang="he" dir="rtl" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
