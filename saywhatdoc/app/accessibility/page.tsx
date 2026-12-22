import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'הצהרת נגישות' };

export default function Accessibility() {
  return (
    <main className="narrow prose">
      <h1>הצהרת נגישות</h1>
      <p className="lead">אנחנו רוצים שכל אחד יוכל להבין את המכתב שקיבל.</p>
      <h2>מה עשינו</h2>
      <ul>
        <li>אפשר להשתמש בכל האתר במקלדת, והמקום שבו אתם נמצאים מסומן.</li>
        <li>הטקסט גדול, והדף מתאים להגדלה של 200%.</li>
        <li>הדחיפות מסומנת במילה ובסמל, ולא רק בצבע.</li>
        <li>שינויים ושגיאות מוכרזים לקוראי מסך.</li>
        <li>אם במכשיר יש קול עברי, אפשר לשמוע את התשובה.</li>
        <li>מי שביקש במכשיר פחות תנועה, יקבל דף בלי תנועה.</li>
      </ul>
      <h2>היעד שלנו</h2>
      <p>
        היעד הוא <bdi dir="ltr">WCAG 2.1</bdi> ברמה <bdi dir="ltr">AA</bdi>. האתר עוד לא עבר בדיקה של מומחה נגישות.
      </p>
      <p>
        <Link href="/">לחזור למסך הבית</Link>
      </p>
    </main>
  );
}
