import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

const ICONS = {
  error: AlertCircle,
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Info,
};

export default function AlertBanner({ type = 'info', message, onClose }) {
  if (!message) return null;
  const Icon = ICONS[type] || Info;

  return (
    <div className={`alert alert-${type}`} role="alert">
      <div className="alert-content">
        <Icon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>{message}</div>
      </div>
      {onClose && (
        <button type="button" className="alert-close" onClick={onClose} aria-label="Dismiss">
          <X size={16} />
        </button>
      )}
    </div>
  );
}
