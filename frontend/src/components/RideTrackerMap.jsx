import { Check } from 'lucide-react';

const STEPS = [
  { key: 'SEARCHING', label: 'Searching' },
  { key: 'ACCEPTED', label: 'Assigned' },
  { key: 'ARRIVED', label: 'Arrived' },
  { key: 'IN_PROGRESS', label: 'On Trip' },
  { key: 'COMPLETED', label: 'Completed' },
];

const STEP_INDEX = {
  REQUESTED: 0,
  SEARCHING: 0,
  ACCEPTED: 1,
  ARRIVED: 2,
  IN_PROGRESS: 3,
  COMPLETED: 4,
};

export default function RideTrackerMap({ ride }) {
  if (!ride) return null;

  const isCancelled = ride.status === 'CANCELLED';
  const currentIdx = STEP_INDEX[ride.status] ?? 0;

  // Compute relative coordinates on SVG canvas (440 x 200)
  const pLat = Number(ride.pickupLatitude);
  const pLng = Number(ride.pickupLongitude);
  const dLat = Number(ride.dropoffLatitude);
  const dLng = Number(ride.dropoffLongitude);

  const minLat = Math.min(pLat, dLat);
  const maxLat = Math.max(pLat, dLat);
  const minLng = Math.min(pLng, dLng);
  const maxLng = Math.max(pLng, dLng);

  const padLng = Math.max((maxLng - minLng) * 0.3, 0.005);
  const padLat = Math.max((maxLat - minLat) * 0.3, 0.005);

  const toX = (lng) => {
    const ratio = (lng - (minLng - padLng)) / (maxLng - minLng + padLng * 2);
    return 40 + ratio * 360;
  };
  const toY = (lat) => {
    const ratio = (lat - (minLat - padLat)) / (maxLat - minLat + padLat * 2);
    return 170 - ratio * 140;
  };

  const pickupPt = { x: toX(pLng), y: toY(pLat) };
  const dropoffPt = { x: toX(dLng), y: toY(dLat) };

  // Bike simulation position based on ride status
  let bikePt = null;
  if (ride.status === 'ACCEPTED') {
    bikePt = { x: pickupPt.x - 28, y: pickupPt.y - 22 };
  } else if (ride.status === 'ARRIVED') {
    bikePt = { x: pickupPt.x, y: pickupPt.y };
  } else if (ride.status === 'IN_PROGRESS') {
    bikePt = {
      x: (pickupPt.x + dropoffPt.x) / 2,
      y: (pickupPt.y + dropoffPt.y) / 2,
    };
  } else if (ride.status === 'COMPLETED') {
    bikePt = { x: dropoffPt.x, y: dropoffPt.y };
  }

  return (
    <div>
      <svg className="map-canvas" viewBox="0 0 440 200" role="img" aria-label="Ride Dispatch Simulation Map">
        {/* Subtle coordinate grid */}
        <defs>
          <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#dbeafe" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="440" height="200" fill="url(#grid)" />

        {/* Route vector */}
        <line
          x1={pickupPt.x}
          y1={pickupPt.y}
          x2={dropoffPt.x}
          y2={dropoffPt.y}
          stroke={isCancelled ? '#fda4af' : '#94a3b8'}
          strokeWidth="3"
          strokeDasharray={ride.status === 'COMPLETED' ? 'none' : '6 5'}
        />

        {/* Searching radar ring */}
        {ride.status === 'SEARCHING' && (
          <>
            <circle cx={pickupPt.x} cy={pickupPt.y} r="28" fill="rgba(245, 158, 11, 0.14)" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 3" />
            <circle cx={pickupPt.x} cy={pickupPt.y} r="48" fill="none" stroke="rgba(245, 158, 11, 0.35)" strokeWidth="1" />
          </>
        )}

        {/* Pickup Marker */}
        <circle cx={pickupPt.x} cy={pickupPt.y} r="8" fill="#10b981" stroke="#ffffff" strokeWidth="2.5" />
        <text x={pickupPt.x} y={pickupPt.y - 13} textAnchor="middle" fontSize="11" fontWeight="700" fill="#065f46">
          Pickup
        </text>

        {/* Dropoff Marker */}
        <circle cx={dropoffPt.x} cy={dropoffPt.y} r="8" fill="#e11d48" stroke="#ffffff" strokeWidth="2.5" />
        <text x={dropoffPt.x} y={dropoffPt.y + 20} textAnchor="middle" fontSize="11" fontWeight="700" fill="#9f1239">
          Dropoff
        </text>

        {/* Simulated Bike Marker */}
        {bikePt && !isCancelled && (
          <g transform={`translate(${bikePt.x}, ${bikePt.y})`}>
            <circle r="13" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
            <text y="4" textAnchor="middle" fontSize="11" fontWeight="800" fill="#fbbf24">
              B
            </text>
          </g>
        )}
      </svg>

      {/* Stepper */}
      <div className="tracker-steps">
        {STEPS.map((step, index) => {
          let cls = 'tracker-step';
          if (isCancelled) {
            if (index === 0) cls += ' cancelled';
          } else if (index < currentIdx || ride.status === 'COMPLETED') {
            cls += ' done';
          } else if (index === currentIdx) {
            cls += ' current';
          }

          return (
            <div key={step.key} className={cls}>
              <div className="tracker-dot">
                {index < currentIdx || ride.status === 'COMPLETED' ? <Check size={14} /> : index + 1}
              </div>
              <span className="tracker-label">{step.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
