import type { ErrorCode, ServerErrorCode } from './schema';

export const HTTP_STATUS: Record<ServerErrorCode, number> = {
  BAD_INPUT: 400,
  TOO_LARGE: 413,
  UNSUPPORTED: 415,
  NOT_LETTER: 422,
  UNREADABLE: 422,
  RATE_LIMITED: 429,
  AI_FAILED: 502,
  TIMEOUT: 504
};

type Action = 'pick' | 'camera' | 'retry';

export const ERRORS: Record<ErrorCode, { message: string; label: string; action: Action }> = {
  BAD_INPUT: { message: 'לא קיבלנו מכתב תקין.', label: 'לבחור שוב', action: 'pick' },
  TOO_LARGE: {
    message: 'הקובץ גדול מדי. אפשר לשלוח עד 5 עמודים ו-4MB.',
    label: 'לבחור קובץ אחר',
    action: 'pick'
  },
  UNSUPPORTED: { message: 'אפשר לשלוח תמונה או PDF.', label: 'לבחור קובץ אחר', action: 'pick' },
  NOT_LETTER: { message: 'לא מצאנו כאן מכתב.', label: 'לבחור תמונה אחרת', action: 'pick' },
  UNREADABLE: {
    message: 'התמונה לא מספיק חדה. צלמו מלמעלה, באור טוב ובלי צל.',
    label: 'לצלם שוב',
    action: 'camera'
  },
  RATE_LIMITED: {
    message: 'נשלחו הרבה מכתבים בזמן קצר. נסו שוב בעוד כמה דקות.',
    label: 'לנסות שוב',
    action: 'retry'
  },
  AI_FAILED: {
    message: 'לא הצלחנו לקרוא את המכתב. הוא עדיין כאן.',
    label: 'לנסות שוב',
    action: 'retry'
  },
  TIMEOUT: {
    message: 'הקריאה נמשכה יותר מדי זמן. המכתב עדיין כאן.',
    label: 'לנסות שוב',
    action: 'retry'
  },
  OFFLINE: {
    message: 'אין חיבור לאינטרנט. המכתב עדיין כאן.',
    label: 'לנסות שוב',
    action: 'retry'
  }
};
