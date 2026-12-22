'use client';

import { useRef, useState } from 'react';
import { MAX_TEXT, MIN_TEXT } from '@/lib/schema';

export function PasteForm({ initial, onSubmit }: { initial: string; onSubmit: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    const problem = !value
      ? 'עוד לא הדבקתם טקסט. הדביקו את המכתב ונסו שוב.'
      : value.length < MIN_TEXT
        ? 'הטקסט קצר מדי. הדביקו את המכתב המלא.'
        : value.length > MAX_TEXT
          ? `הטקסט ארוך מדי. אפשר עד ${MAX_TEXT.toLocaleString('he-IL')} תווים.`
          : '';
    setError(problem);
    if (problem) area.current?.focus();
    else onSubmit(value);
  }

  return (
    <form className="narrow" onSubmit={submit} noValidate>
      <h1 tabIndex={-1}>הדביקו כאן את המכתב</h1>
      <label htmlFor="paste">הטקסט המלא של המכתב, כולל תאריכים וסכומים</label>
      <textarea
        id="paste"
        ref={area}
        rows={12}
        dir="auto"
        value={text}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'paste-error' : undefined}
        onChange={(e) => {
          setText(e.target.value);
          setError('');
        }}
      />
      {error && (
        <p id="paste-error" role="alert" className="field-error">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-main">
        להבין את המכתב
      </button>
    </form>
  );
}
