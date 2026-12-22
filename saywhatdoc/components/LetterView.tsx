'use client';

import { useEffect, useRef } from 'react';

export type Highlight = { start: number; end: number; nonce: number };

export function LetterView({ transcript, highlight }: { transcript: string; highlight: Highlight | null }) {
  const mark = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!highlight || !mark.current) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    mark.current.focus({ preventScroll: true });
    mark.current.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  }, [highlight]);

  return (
    <section className="letter" aria-labelledby="letter-title">
      <h2 id="letter-title">המכתב עצמו</h2>
      <div className="letter-text" tabIndex={0} role="region" aria-labelledby="letter-title">
        {highlight ? (
          <>
            {transcript.slice(0, highlight.start)}
            <mark ref={mark} tabIndex={-1} key={highlight.nonce}>
              {transcript.slice(highlight.start, highlight.end)}
            </mark>
            {transcript.slice(highlight.end)}
          </>
        ) : (
          transcript
        )}
      </div>
    </section>
  );
}
