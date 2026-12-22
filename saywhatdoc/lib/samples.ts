import { addDays, formatDate, todayInIsrael } from './dates';
import type { Analysis } from './schema';
import { verifyAnalysis } from './verify';

const dots = (iso: string) => iso.split('-').reverse().join('.');

export type Sample = { id: string; name: string; hint: string; build: (today?: string) => Analysis };

/** גופים בדויים. התאריכים נבנים יחסית להיום, כדי שהדוגמאות לא יתיישנו. */
export const SAMPLES: Sample[] = [
  {
    id: 'parking',
    name: 'דוח חניה',
    hint: 'מהעירייה',
    build: (today = todayInIsrael()) => {
      const written = addDays(today, -12);
      const due = addDays(today, 24);
      const payQuote = `יש לשלם את הקנס בסך 250 ש"ח עד ליום ${dots(due)}`;
      const appealQuote = 'ניתן להגיש בקשה לביטול הדוח תוך 30 יום מיום קבלת הודעה זו';
      const lateQuote = 'תתווסף לקנס תוספת פיגור בסך 125 ש"ח';
      return verifyAnalysis(
        {
          missingPages: false,
          sender: 'עיריית נווה אלון',
          kind: 'דוח חניה',
          letterDate: written,
          urgency: 'mid',
          title: 'לשלם 250 ש"ח על דוח חניה, או לבקש לבטל אותו',
          summary:
            'קיבלתם דוח על חניה במקום שמסומן באדום-לבן. אפשר לשלם את הקנס, או להגיש בקשה לביטול. אם לא תעשו כלום, הסכום יגדל.',
          deadlines: [
            { date: due, label: 'היום האחרון לתשלום', quote: payQuote, certainty: 'certain' },
            { date: null, label: '30 יום מקבלת המכתב: בקשה לביטול', quote: appealQuote, certainty: 'certain' }
          ],
          amounts: [
            { value: 250, currency: 'ILS', label: 'הקנס', quote: payQuote, certainty: 'certain' },
            { value: 125, currency: 'ILS', label: 'תוספת אם מאחרים', quote: lateQuote, certainty: 'certain' }
          ],
          steps: [
            'ודאו שהמכתב אמיתי דרך האתר הרשמי של העירייה.',
            'בדקו שמספר הרכב, המקום והשעה במכתב נכונים.',
            'החליטו אם לשלם או להגיש בקשה לביטול.',
            'שמרו את האישור על התשלום או על הגשת הבקשה.'
          ],
          uncertain: [],
          scamSigns: [],
          draftReply:
            'לכבוד\nמחלקת החניה, עיריית נווה אלון\n\nהנדון: בקשה לביטול דוח חניה מספר [מספר הדוח]\n\nשלום רב,\n\nקיבלתי דוח חניה על רכב מספר [מספר הרכב]. אבקש לבטל את הדוח מהסיבה הבאה: [הסיבה].\n\nמצורפים מסמכים: [רשימת המסמכים].\n\nבתודה,\n[שם מלא]\n[טלפון]',
          transcript: `עיריית נווה אלון\nמחלקת החניה\n\nתאריך: ${dots(written)}\n\nהודעת תשלום קנס בגין עבירת חניה\n\nלבעל הרכב שלום רב,\n\nברכבך נמצאה עבירה: חניה במקום המסומן באבני שפה בצבעי אדום-לבן, ברחוב האלונים 14.\n\n${payQuote}.\n\nלא שולם הקנס במועד, ${lateQuote}.\n\n${appealQuote}. לבקשה יש לצרף מסמכים תומכים.\n\nבכבוד רב,\nמחלקת החניה`
        },
        today
      );
    }
  },
  {
    id: 'pension',
    name: 'בקשה למסמכים',
    hint: 'מקרן פנסיה',
    build: (today = todayInIsrael()) => {
      const written = addDays(today, -9);
      const due = addDays(today, 5);
      const quote = `את המסמכים יש להעביר לא יאוחר מיום ${formatDate(due)}`;
      return verifyAnalysis(
        {
          missingPages: false,
          sender: 'קרן הפנסיה אורנים',
          kind: 'בקשה להשלמת מסמכים',
          letterDate: written,
          urgency: 'high',
          title: 'לשלוח שלושה מסמכים לקרן הפנסיה',
          summary:
            'הגשתם בקשה לקצבה, וחסרים בה מסמכים. בלי המסמכים הקרן לא תטפל בבקשה. צריך לשלוח אותם בימים הקרובים.',
          deadlines: [{ date: due, label: 'היום האחרון לשליחת המסמכים', quote, certainty: 'certain' }],
          amounts: [],
          steps: [
            'ודאו שהמכתב אמיתי דרך האתר הרשמי של הקרן.',
            'הכינו צילום של תעודת הזהות עם הספח.',
            'בקשו מהבנק אישור על ניהול חשבון.',
            'מלאו וחתמו על טופס הבקשה שצורף למכתב.',
            'שלחו את שלושת המסמכים ושמרו אישור על השליחה.'
          ],
          uncertain: ['לא כתוב במכתב אם אפשר לשלוח את המסמכים באינטרנט.'],
          scamSigns: [],
          draftReply:
            'לכבוד\nקרן הפנסיה אורנים, מחלקת תביעות\n\nהנדון: השלמת מסמכים לבקשה מספר [מספר הבקשה]\n\nשלום רב,\n\nבהמשך למכתבכם, מצורפים המסמכים שביקשתם:\n1. צילום תעודת זהות עם הספח\n2. אישור על ניהול חשבון בנק\n3. טופס בקשה חתום\n\nאבקש לאשר שקיבלתם את המסמכים.\n\nבתודה,\n[שם מלא]\n[מספר תעודת זהות]\n[טלפון]',
          transcript: `קרן הפנסיה אורנים\nמחלקת תביעות\n\nתאריך: ${dots(written)}\n\nהנדון: השלמת מסמכים לבקשה לקצבת זקנה\n\nעמית/ה נכבד/ה,\n\nבבדיקת בקשתך נמצא כי חסרים המסמכים הבאים:\n1. צילום תעודת זהות כולל ספח\n2. אישור ניהול חשבון בנק\n3. טופס בקשה חתום, המצורף למכתב זה\n\n${quote}. לא יתקבלו המסמכים במועד, לא ניתן יהיה להמשיך בטיפול בבקשה.\n\nבברכה,\nמחלקת תביעות`
        },
        today
      );
    }
  },
  {
    id: 'water',
    name: 'הפסקת מים',
    hint: 'מתאגיד המים',
    build: (today = todayInIsrael()) => {
      const written = addDays(today, -3);
      const day = addDays(today, 10);
      const quote = `ביום ${dots(day)}, בין השעות 09:00 ל-14:00, תופסק אספקת המים`;
      return verifyAnalysis(
        {
          missingPages: false,
          sender: 'תאגיד מי האלון',
          kind: 'הודעה לתושבים',
          letterDate: written,
          urgency: 'low',
          title: 'להכין מים מראש ליום של הפסקת מים',
          summary: 'תאגיד המים מחליף צינור ברחוב שלכם. לכן לא יהיו מים במשך כמה שעות. לא צריך לשלם או לענות.',
          deadlines: [{ date: day, label: 'יום הפסקת המים', quote, certainty: 'certain' }],
          amounts: [],
          steps: [
            'מלאו מראש בקבוקים וסיר במים.',
            'סגרו את כל הברזים לפני שההפסקה מתחילה.',
            'כשהמים חוזרים, פתחו ברז קר לכמה דקות עד שהמים צלולים.'
          ],
          uncertain: [],
          scamSigns: [],
          draftReply: null,
          transcript: `תאגיד מי האלון\n\nתאריך: ${dots(written)}\n\nהודעה על הפסקת מים יזומה\n\nתושבים יקרים,\n\nלצורך החלפת קו מים ברחוב האלונים, ${quote} לבתים 2 עד 30.\n\nמומלץ להצטייד במים מראש ולוודא שכל הברזים סגורים. עם חידוש האספקה ייתכן שהמים יהיו עכורים לזמן קצר. יש להזרים מים קרים עד שיהיו צלולים.\n\nעמכם הסליחה,\nתאגיד מי האלון`
        },
        today
      );
    }
  }
];
