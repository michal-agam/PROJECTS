import { Rich } from './Rich';

type Props = {
  tone: 'date' | 'amount';
  label: string;
  value: string | null;
  note?: string | null;
  uncertain: boolean;
  /** null כשהציטוט לא נמצא במכתב ואין לאן לגלול */
  onShow: (() => void) | null;
};

export function FactTile({ tone, label, value, note, uncertain, onShow }: Props) {
  return (
    <li className={`tile tile-${tone}${uncertain ? ' tile-uncertain' : ''}`}>
      <p className="tile-label">
        <Rich text={label} />
      </p>
      {value && <p className="tile-value">{value}</p>}
      {uncertain ? <p className="tile-note">לא בטוחים, בדקו במכתב</p> : note && <p className="tile-note">{note}</p>}
      {onShow && (
        <button type="button" className="link" onClick={onShow}>
          להראות איפה זה כתוב<span className="sr-only">: {label}</span>
        </button>
      )}
    </li>
  );
}
