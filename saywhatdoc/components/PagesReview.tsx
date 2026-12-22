'use client';

import { useEffect, useRef, useState } from 'react';
import { MAX_PAGES } from '@/lib/schema';

type Props = {
  files: File[];
  notice?: string;
  onChange: (files: File[]) => void;
  onAdd: () => void;
  onSubmit: () => void;
};

function Thumb({ file, alt }: { file: File; alt: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} /> : <span className="thumb-empty" />;
}

export function PagesReview({ files, notice, onChange, onAdd, onSubmit }: Props) {
  const [status, setStatus] = useState('');
  const list = useRef<HTMLOListElement>(null);

  function move(from: number, to: number) {
    const next = [...files];
    const [file] = next.splice(from, 1);
    if (!file) return;
    next.splice(to, 0, file);
    onChange(next);
    setStatus(`העמוד עבר למקום ${to + 1} מתוך ${files.length}.`);
    // הפוקוס נשאר על העמוד שזז
    requestAnimationFrame(() => {
      const item = list.current?.children[to];
      const buttons = item?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      (buttons?.[to < from ? 0 : 1] ?? buttons?.[0])?.focus();
    });
  }

  function remove(i: number) {
    onChange(files.filter((_, j) => j !== i));
    setStatus(`עמוד ${i + 1} נמחק.`);
    requestAnimationFrame(() =>
      list.current?.children[Math.min(i, files.length - 2)]?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    );
  }

  return (
    <div className="narrow">
      <h1 tabIndex={-1}>{files.length === 1 ? 'זה כל המכתב?' : 'העמודים בסדר הנכון?'}</h1>
      <p className="lead">אם יש עוד עמודים, הוסיפו אותם. אפשר עד {MAX_PAGES} עמודים.</p>
      {notice && (
        <p role="alert" className="note-box">
          {notice}
        </p>
      )}
      <ol className="pages" ref={list}>
        {files.map((file, i) => (
          <li key={`${file.name}-${file.lastModified}-${file.size}-${files.indexOf(file) === i ? '' : i}`}>
            <Thumb file={file} alt={`עמוד ${i + 1}`} />
            <p>עמוד {i + 1}</p>
            <div className="page-tools">
              <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`להקדים את עמוד ${i + 1}`}>
                <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                disabled={i === files.length - 1}
                onClick={() => move(i, i + 1)}
                aria-label={`לאחר את עמוד ${i + 1}`}
              >
                <span aria-hidden="true">←</span>
              </button>
              <button type="button" onClick={() => remove(i)} aria-label={`למחוק את עמוד ${i + 1}`}>
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {status}
      </p>
      <div className="row">
        <button type="button" className="btn btn-main" onClick={onSubmit}>
          להבין את המכתב
        </button>
        {files.length < MAX_PAGES && (
          <button type="button" className="btn btn-soft" onClick={onAdd}>
            להוסיף עמוד
          </button>
        )}
      </div>
    </div>
  );
}
