import { ERRORS } from '@/lib/errors';
import type { ErrorCode } from '@/lib/schema';

type Props = { code: ErrorCode; onRetry: () => void; onPick: () => void; onCamera: () => void; onHome: () => void };

export function ErrorPanel({ code, onRetry, onPick, onCamera, onHome }: Props) {
  const { message, label, action } = ERRORS[code];
  const run = { retry: onRetry, pick: onPick, camera: onCamera }[action];
  return (
    <div className="narrow">
      <h1 tabIndex={-1}>זה לא עבד הפעם</h1>
      <p role="alert" className="lead">
        {message}
      </p>
      <div className="row">
        <button type="button" className="btn btn-main" onClick={run}>
          {label}
        </button>
        <button type="button" className="btn btn-soft" onClick={onHome}>
          לחזור להתחלה
        </button>
      </div>
    </div>
  );
}
