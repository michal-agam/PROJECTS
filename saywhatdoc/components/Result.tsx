'use client';

import { useRef, useState } from 'react';
import { daysLeft, daysLeftText, formatDate, sortDeadlines, todayInIsrael } from '@/lib/dates';
import { buildIcs } from '@/lib/ics';
import type { Analysis } from '@/lib/schema';
import { formatAmount, whatsappText } from '@/lib/share';
import { findQuote } from '@/lib/verify';
import { DraftDialog } from './DraftDialog';
import { FactTile } from './FactTile';
import { LetterView, type Highlight } from './LetterView';
import { ReadAloud } from './ReadAloud';
import { Rich } from './Rich';
import { Steps } from './Steps';
import { UrgencyBadge } from './UrgencyBadge';

type Props = {
  result: Analysis;
  onAnother: () => void;
  missing: { label: string; run: () => void } | null;
};

export function Result({ result, onAnother, missing }: Props) {
  const [today] = useState(() => todayInIsrael());
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [drafting, setDrafting] = useState(false);
  const draftButton = useRef<HTMLButtonElement>(null);

  const deadlines = sortDeadlines(result.deadlines, today);
  const upcoming = deadlines.find((d) => d.certainty === 'certain' && d.date && daysLeft(d.date, today) > 0);

  function showQuote(quote: string) {
    const at = findQuote(result.transcript, quote);
    return at && (() => setHighlight((h) => ({ ...at, nonce: (h?.nonce ?? 0) + 1 })));
  }

  function downloadIcs() {
    if (!upcoming?.date) return;
    const ics = buildIcs({
      date: upcoming.date,
      title: result.title,
      description: [upcoming.label, result.sender && `מאת: ${result.sender}`, ...result.steps.map((s, i) => `${i + 1}. ${s}`)]
        .filter(Boolean)
        .join('\n')
    });
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'saywhatdoc.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const spoken = [
    result.title,
    result.summary,
    ...deadlines
      .filter((d) => d.certainty === 'certain')
      .map((d) => (d.date ? `${d.label}: ${formatDate(d.date)}. ${daysLeftText(daysLeft(d.date, today))}` : d.label)),
    ...result.amounts.filter((a) => a.certainty === 'certain').map((a) => `${a.label}: ${formatAmount(a)}`),
    'מה עושים עכשיו',
    ...result.steps
  ]
    .map((s) => s.replace(/[.\s]*$/, '.'))
    .join('\n');

  return (
    <div className="result">
      <div className="answer">
        {result.scamSigns.length > 0 && (
          <section className="alert-box" aria-labelledby="scam-title">
            <h2 id="scam-title">יש כאן סימנים שמופיעים גם במכתבים מזויפים</h2>
            <ul>
              {result.scamSigns.map((s, i) => (
                <li key={i}>
                  <Rich text={s} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {result.missingPages && (
          <section className="note-box">
            <p>
              <strong>נראה שחסר עמוד במכתב</strong>
            </p>
            {missing && (
              <button type="button" className="link" onClick={missing.run}>
                {missing.label}
              </button>
            )}
          </section>
        )}

        <UrgencyBadge level={result.urgency} />
        <h1 tabIndex={-1}>
          <Rich text={result.title} />
        </h1>
        {result.sender && (
          <p className="from">
            מאת <Rich text={result.sender} />
          </p>
        )}
        <p className="lead">
          <Rich text={result.summary} />
        </p>

        <ul className="tiles" aria-label="תאריכים וסכומים">
          {deadlines.map((d, i) => (
            <FactTile
              key={`d${i}`}
              tone="date"
              label={d.label}
              value={d.date && formatDate(d.date)}
              note={d.date && daysLeftText(daysLeft(d.date, today))}
              uncertain={d.certainty === 'uncertain'}
              onShow={showQuote(d.quote)}
            />
          ))}
          {deadlines.length === 0 && (
            <li className="tile tile-date">
              <p className="tile-label">לא מצאנו תאריך אחרון במכתב</p>
            </li>
          )}
          {result.amounts.map((a, i) => (
            <FactTile
              key={`a${i}`}
              tone="amount"
              label={a.label}
              value={formatAmount(a)}
              uncertain={a.certainty === 'uncertain'}
              onShow={showQuote(a.quote)}
            />
          ))}
        </ul>

        <Steps steps={result.steps} />

        {result.uncertain.length > 0 && (
          <section className="note-box" aria-labelledby="unsure-title">
            <h2 id="unsure-title">לא בטוחים</h2>
            <ul>
              {result.uncertain.map((u, i) => (
                <li key={i}>
                  <Rich text={u} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="row actions">
          {upcoming && (
            <button type="button" className="btn btn-main" onClick={downloadIcs}>
              להוסיף ליומן
            </button>
          )}
          <a
            className={`btn ${upcoming ? 'btn-soft' : 'btn-main'}`}
            href={`https://wa.me/?text=${encodeURIComponent(whatsappText(result))}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            לשלוח בוואטסאפ
          </a>
          {result.draftReply?.trim() && (
            <button type="button" className="btn btn-soft" ref={draftButton} onClick={() => setDrafting(true)}>
              לנסח תשובה
            </button>
          )}
          <ReadAloud text={spoken} />
          <button type="button" className="btn btn-soft" onClick={onAnother}>
            מכתב נוסף
          </button>
        </div>
        <p className="small">לפני שמשלמים או שולחים מסמכים, השוו את התאריך והסכום למכתב עצמו.</p>
      </div>

      <LetterView transcript={result.transcript} highlight={highlight} />

      {drafting && result.draftReply && (
        <DraftDialog
          draft={result.draftReply}
          onClose={() => {
            setDrafting(false);
            draftButton.current?.focus();
          }}
        />
      )}
    </div>
  );
}
