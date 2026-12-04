import { Clock } from 'lucide-react';

export default function PendingApiNotice({ title, endpoint, description }) {
  return (
    <div className="pending-box">
      <Clock size={18} style={{ color: '#b45309', flexShrink: 0, marginTop: 2 }} />
      <div>
        <div className="pending-box-title">
          <span>{title}</span>
          <span className="badge badge-amber">Pending Backend API</span>
          {endpoint && <code className="mono" style={{ fontSize: '0.78rem' }}>{endpoint}</code>}
        </div>
        <p className="pending-box-desc">{description}</p>
      </div>
    </div>
  );
}
