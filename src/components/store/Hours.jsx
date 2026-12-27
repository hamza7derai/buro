import { useHours, useNow } from '../../hooks/useHours';
import { hoursLines, statusNow } from '../../lib/hours';

export default function Hours() {
  const { hours } = useHours();
  const now = useNow();
  const { open, text } = statusNow(hours, now);
  return (
    <span className="block">
      <b className={`font-extrabold ${open ? 'text-success' : 'text-txt-1'}`}>{text}</b>
      {hoursLines(hours, now).map(l => <span key={l} className="block">{l}</span>)}
    </span>
  );
}
