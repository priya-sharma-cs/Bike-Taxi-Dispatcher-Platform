import { CAPTAIN_STATUS_META, RIDE_STATUS_META } from '../utils/formatters';

export default function StatusBadge({ status, type = 'ride' }) {
  if (!status) return <span className="badge badge-neutral">Unknown</span>;

  const map = type === 'captain' ? CAPTAIN_STATUS_META : RIDE_STATUS_META;
  const meta = map[status] || { label: status, tone: 'neutral' };

  return <span className={`badge badge-${meta.tone}`}>{meta.label}</span>;
}
