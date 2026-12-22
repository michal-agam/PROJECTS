'use client';

import { useEffect, useState } from 'react';

const hebrewVoice = () => speechSynthesis.getVoices().find((v) => /^(he|iw)\b/i.test(v.lang));

export function ReadAloud({ text }: { text: string }) {
  const [available, setAvailable] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const check = () => setAvailable(Boolean(hebrewVoice()));
    check();
    speechSynthesis.addEventListener?.('voiceschanged', check);
    return () => {
      speechSynthesis.removeEventListener?.('voiceschanged', check);
      speechSynthesis.cancel();
    };
  }, []);

  if (!available) return null;

  function toggle() {
    speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    // משפט בכל פעם, כי Chrome קוטע הקראה ארוכה
    const parts = text.split(/(?<=[.!?])\s+|\n+/).filter((p) => p.trim());
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = 'he-IL';
      u.voice = hebrewVoice() ?? null;
      u.rate = 0.95;
      if (i === parts.length - 1) u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      speechSynthesis.speak(u);
    });
    setSpeaking(true);
  }

  return (
    <button type="button" className="btn btn-soft" onClick={toggle}>
      {speaking ? 'לעצור את ההקראה' : 'להקריא לי'}
    </button>
  );
}
