import type { Analysis } from '@/lib/schema';

export const base: Analysis = {
  missingPages: false,
  sender: 'עיריית נווה אלון',
  kind: 'דוח',
  letterDate: null,
  urgency: 'low',
  title: 'לשלם את הקנס',
  summary: 'קיבלתם קנס.',
  deadlines: [{ date: '2027-02-15', label: 'לתשלום', quote: 'עד ליום 15.02.2027', certainty: 'certain' }],
  amounts: [{ value: 1250, currency: 'ILS', label: 'קנס', quote: 'סך של 1,250 ש"ח', certainty: 'certain' }],
  steps: ['בדקו את הפרטים.'],
  uncertain: [],
  scamSigns: [],
  draftReply: null,
  transcript: 'יש לשלם סך של 1,250 ש״ח\nעד ליום 15.02.2027 בלבד.'
};
