'use client';

import Link from 'next/link';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { Envelope } from '@/components/Envelope';
import { ErrorPanel } from '@/components/ErrorPanel';
import { PagesReview } from '@/components/PagesReview';
import { PasteForm } from '@/components/PasteForm';
import { Reading } from '@/components/Reading';
import { Result } from '@/components/Result';
import { requestAnalysis } from '@/lib/client';
import { SAMPLES } from '@/lib/samples';
import { MAX_PAGES, type LetterInput } from '@/lib/schema';
import { reducer } from '@/lib/state';

const IMAGES = 'image/jpeg,image/png,image/webp';
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const inFlow = () => Boolean((history.state as { swd?: boolean } | null)?.swd);

export default function Page() {
  const [state, dispatch] = useReducer(reducer, { view: 'home' });
  const main = useRef<HTMLElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const adder = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);

  // רשומה אחת בהיסטוריה לכל הזרימה, בלי תוכן: "חזרה" תמיד מחזירה לבית
  const enter = useCallback(() => {
    if (!inFlow()) history.pushState({ swd: true }, '');
  }, []);

  const goHome = useCallback(() => {
    request.current?.abort();
    dispatch({ type: 'home' });
    if (inFlow()) history.back();
  }, []);

  useEffect(() => {
    const onPop = () => {
      request.current?.abort();
      dispatch({ type: 'home' });
    };
    addEventListener('popstate', onPop);
    return () => {
      removeEventListener('popstate', onPop);
      request.current?.abort();
    };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scrollTo(0, 0);
    main.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [state.view]);

  async function read(input: LetterInput) {
    enter();
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    dispatch({ type: 'read', input });
    const outcome = await requestAnalysis(input, controller.signal);
    if (controller.signal.aborted) return;
    if (outcome.ok) dispatch({ type: 'done', result: outcome.result, input });
    else dispatch({ type: 'fail', code: outcome.code, input });
  }

  function choose(files: File[], existing: File[] = []) {
    if (!files.length) return;
    enter();
    const pdf = files.find(isPdf);
    if (pdf && files.length === 1 && !existing.length) return void read({ kind: 'pdf', file: pdf });
    if (pdf) {
      const images = [...existing, ...files.filter((f) => f.type.startsWith('image/'))].slice(0, MAX_PAGES);
      if (!images.length) return dispatch({ type: 'fail', code: 'UNSUPPORTED' });
      return dispatch({
        type: 'pages',
        files: images,
        notice: 'קובץ PDF נשלח לבדו, בלי תמונות. השארנו כאן רק את התמונות.'
      });
    }
    if (files.some((f) => !f.type.startsWith('image/'))) return dispatch({ type: 'fail', code: 'UNSUPPORTED' });
    const all = [...existing, ...files];
    dispatch({
      type: 'pages',
      files: all.slice(0, MAX_PAGES),
      notice: all.length > MAX_PAGES ? `אפשר עד ${MAX_PAGES} עמודים. השארנו את ${MAX_PAGES} הראשונים.` : undefined
    });
  }

  const onInput = (existing: File[] = []) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    choose(files, existing);
  };

  const hidden = { type: 'file', hidden: true } as const;
  const current = state.view === 'pages' ? state.files : [];

  function missingAction() {
    if (state.view !== 'result' || !state.input) return null;
    const { input } = state;
    if (input.kind === 'pages')
      return {
        label: 'להוסיף עמוד ולנתח מחדש',
        run: () => dispatch({ type: 'pages', files: input.files })
      };
    if (input.kind === 'text')
      return { label: 'להשלים את הטקסט ולנתח מחדש', run: () => dispatch({ type: 'paste', text: input.text }) };
    return { label: 'לבחור קובץ מלא', run: () => picker.current?.click() };
  }

  return (
    <>
      <header className="top">
        {state.view === 'home' ? (
          <span className="logo" dir="ltr">
            SayWhatDoc
          </span>
        ) : (
          <button type="button" className="logo" dir="ltr" onClick={goHome} aria-label="SayWhatDoc, חזרה למסך הבית">
            SayWhatDoc
          </button>
        )}
      </header>

      <input {...hidden} ref={camera} accept="image/*" capture="environment" onChange={onInput()} data-testid="camera" />
      <input {...hidden} ref={picker} accept={`${IMAGES},application/pdf`} multiple onChange={onInput()} data-testid="picker" />
      <input {...hidden} ref={adder} accept={IMAGES} multiple onChange={onInput(current)} data-testid="adder" />

      <main ref={main} id="main">
        {state.view === 'home' && (
          <div className="home">
            <div className="intro">
              <h1 tabIndex={-1}>מה הם רוצים?</h1>
              <p className="lead">
                קיבלתם מכתב רשמי ולא ברור מה כתוב בו? צלמו אותו, ותראו מה רוצים מכם, עד מתי ומה לעשות.
              </p>
            </div>
            <Envelope
              onCamera={() => camera.current?.click()}
              onPick={() => picker.current?.click()}
              onPaste={() => {
                enter();
                dispatch({ type: 'paste', text: '' });
              }}
              onDrop={choose}
            />
            <section className="samples" aria-labelledby="samples-title">
              <h2 id="samples-title">אין מכתב ביד? נסו דוגמה</h2>
              <ul>
                {SAMPLES.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => {
                        enter();
                        dispatch({ type: 'done', result: s.build() });
                      }}
                    >
                      <strong>{s.name}</strong>
                      <span>{s.hint}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
        {state.view === 'pages' && (
          <PagesReview
            files={state.files}
            notice={state.notice}
            onChange={(files) => (files.length ? dispatch({ type: 'pages', files }) : goHome())}
            onAdd={() => adder.current?.click()}
            onSubmit={() => read({ kind: 'pages', files: state.files })}
          />
        )}
        {state.view === 'paste' && (
          <PasteForm initial={state.text} onSubmit={(text) => read({ kind: 'text', text })} />
        )}
        {state.view === 'reading' && <Reading onCancel={goHome} />}
        {state.view === 'result' && (
          <Result result={state.result} onAnother={goHome} missing={missingAction()} />
        )}
        {state.view === 'error' && (
          <ErrorPanel
            code={state.code}
            onRetry={() => (state.input ? read(state.input) : goHome())}
            onPick={() => picker.current?.click()}
            onCamera={() => camera.current?.click()}
            onHome={goHome}
          />
        )}
      </main>

      {state.view === 'home' && (
        <footer className="foot">
          <Link href="/privacy">פרטיות</Link>
          <Link href="/accessibility">נגישות</Link>
        </footer>
      )}
    </>
  );
}
