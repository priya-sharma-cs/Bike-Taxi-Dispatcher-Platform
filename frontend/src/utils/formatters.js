export function formatCurrency(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatCoord(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return '—';
  }
  return `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`;
}

export const RIDE_STATUS_META = {
  REQUESTED: { label: 'Requested', tone: 'neutral' },
  SEARCHING: { label: 'Searching Captain', tone: 'amber' },
  ACCEPTED: { label: 'Captain Assigned', tone: 'sky' },
  ARRIVED: { label: 'Captain Arrived', tone: 'indigo' },
  IN_PROGRESS: { label: 'In Progress', tone: 'sky' },
  COMPLETED: { label: 'Completed', tone: 'emerald' },
  CANCELLED: { label: 'Cancelled', tone: 'rose' },
};

export const CAPTAIN_STATUS_META = {
  PENDING_APPROVAL: { label: 'Pending Approval', tone: 'amber' },
  APPROVED: { label: 'Approved', tone: 'emerald' },
  REJECTED: { label: 'Rejected', tone: 'rose' },
  SUSPENDED: { label: 'Suspended', tone: 'rose' },
};

export function isActiveRideStatus(status) {
  return ['REQUESTED', 'SEARCHING', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS'].includes(status);
}
