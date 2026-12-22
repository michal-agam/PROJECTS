'use client';

import { useEffect, useState } from 'react';

const MESSAGES = ['קוראים את המכתב', 'מחפשים תאריכים וסכומים', 'כותבים בעברית פשוטה'];

export function Reading({ onCancel }: { onCancel: () => void }) {
  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const next = setInterval(() => setStep((s) => Math.min(s + 1, MESSAGES.length - 1)), 4000);
    const late = setTimeout(() => setSlow(true), 15_000);
    return () => {
      clearInterval(next);
      clearTimeout(late);
    };
  }, []);

  return (
    <div className="narrow reading">
      <div className="paper paper-reading" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={i === step ? 'paper-mark' : undefined} />
        ))}
      </div>
      <h1 tabIndex={-1}>רגע, קוראים</h1>
      <div role="status">
        <p className="lead">{MESSAGES[step]}</p>
        {slow && <p>זה לוקח קצת יותר זמן מהרגיל.</p>}
      </div>
      <button type="button" className="btn btn-soft" onClick={onCancel}>
        לבטל
      </button>
    </div>
  );
}
