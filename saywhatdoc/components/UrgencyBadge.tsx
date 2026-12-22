import type { Urgency } from '@/lib/schema';

const LEVELS: Record<Urgency, { word: string; icon: React.ReactNode }> = {
  high: { word: 'דחוף', icon: <path d="M12 3 2 21h20L12 3Zm0 6v6m0 2.5v.5" /> },
  mid: { word: 'צריך לטפל', icon: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2" /> },
  low: { word: 'רק לידיעה', icon: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9 3 3 5-6" /> }
};

export function UrgencyBadge({ level }: { level: Urgency }) {
  return (
    <p className={`badge badge-${level}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {LEVELS[level].icon}
      </svg>
      {LEVELS[level].word}
    </p>
  );
}
