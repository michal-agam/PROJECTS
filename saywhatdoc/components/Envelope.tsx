'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

type Props = {
  onCamera: () => void;
  onPick: () => void;
  onPaste: () => void;
  onDrop: (files: File[]) => void;
};

export function Envelope({ onCamera, onPick, onPaste, onDrop }: Props) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  return (
    <div
      className={`envelope${over ? ' envelope-over' : ''}`}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        if (--depth.current <= 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        const files = [...e.dataTransfer.files];
        if (files.length) onDrop(files);
      }}
    >
      <div className="paper" aria-hidden="true">
        <i />
        <i />
        <i className="paper-mark" />
        <i />
      </div>
      <svg className="flap" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 L200 104 L400 0 V120 H0 Z" />
      </svg>
      <div className="pocket">
        <button type="button" className="btn btn-main" onClick={onCamera}>
          לצלם את המכתב
        </button>
        <button type="button" className="btn btn-white" onClick={onPick}>
          לבחור תמונה או PDF
        </button>
        <button type="button" className="link" onClick={onPaste}>
          להדביק טקסט במקום
        </button>
        <p className="drop-hint">אפשר גם לגרור קובץ לכאן</p>
        <p className="small">
          המכתב נשלח לספק AI לצורך הקריאה, ולא נשמר אצלנו. <Link href="/privacy">מדיניות הפרטיות</Link>
        </p>
      </div>
    </div>
  );
}
