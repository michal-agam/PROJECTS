'use client';

import { useEffect, useRef, useState } from 'react';

export function DraftDialog({ draft, onClose }: { draft: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(draft);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('הטיוטה הועתקה.');
    } catch {
      area.current?.select();
      setStatus('ההעתקה לא הצליחה. הטקסט מסומן, אפשר להעתיק אותו ידנית.');
    }
  }

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="draft-title" onClose={onClose}>
      <h2 id="draft-title">טיוטת תשובה</h2>
      <label htmlFor="draft-text">השלימו את מה שבסוגריים המרובעים ובדקו שהכול נכון.</label>
      <textarea
        id="draft-text"
        ref={area}
        rows={12}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setStatus('');
        }}
      />
      <p role="status" className="dialog-status">
        {status}
      </p>
      <div className="row">
        <button type="button" className="btn btn-main" onClick={copy}>
          להעתיק
        </button>
        <button type="button" className="btn btn-soft" onClick={() => dialog.current?.close()}>
          לסגור
        </button>
      </div>
    </dialog>
  );
}
