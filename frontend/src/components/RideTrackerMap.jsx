import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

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

function validCoordinate(value, min, max) {
  if (value === null || value === undefined || value === '') return false;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max;
}

function createMarkerIcon(kind, label) {
  return L.divIcon({
    className: 'ride-map-icon-shell',
    html: `<span class="ride-map-marker ride-map-marker-${kind}"><span>${label}</span></span>`,
    iconSize: [36, 42],
    iconAnchor: [18, 39],
    popupAnchor: [0, -38],
  });
}

const pickupIcon = createMarkerIcon('pickup', 'P');
const dropoffIcon = createMarkerIcon('dropoff', 'D');

function FitRideBounds({ pickup, dropoff }) {
  const map = useMap();

  useEffect(() => {
    if (!pickup || !dropoff) return;
    const bounds = L.latLngBounds(pickup, dropoff);
    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
      map.setView(pickup, 15, { animate: true });
      return;
    }
    map.fitBounds(bounds, { padding: [42, 42], maxZoom: 15, animate: true });
  }, [map, pickup?.[0], pickup?.[1], dropoff?.[0], dropoff?.[1]]);

  return null;
}

export default function RideTrackerMap({ ride, routeEstimate, routeLoading = false, routeError = '' }) {
  const [tilesFailed, setTilesFailed] = useState(false);
  if (!ride) return null;

  const isCancelled = ride.status === 'CANCELLED';
  const currentIdx = STEP_INDEX[ride.status] ?? 0;
  const pickup = validCoordinate(ride.pickupLatitude, -90, 90)
    && validCoordinate(ride.pickupLongitude, -180, 180)
    ? [Number(ride.pickupLatitude), Number(ride.pickupLongitude)]
    : null;
  const dropoff = validCoordinate(ride.dropoffLatitude, -90, 90)
    && validCoordinate(ride.dropoffLongitude, -180, 180)
    ? [Number(ride.dropoffLatitude), Number(ride.dropoffLongitude)]
    : null;
  const routeCoordinates = Array.isArray(routeEstimate?.routeCoordinates)
    ? routeEstimate.routeCoordinates.map((point) => [Number(point.latitude), Number(point.longitude)])
    : [];

  return (
    <div className="ride-tracker-map">
      {pickup && dropoff ? (
        <div className="map-canvas" aria-label="Street map showing the ride pickup, destination and returned road route">
          <MapContainer center={pickup} zoom={13} scrollWheelZoom zoomControl className="ride-leaflet-map">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              eventHandlers={{
                tileerror: () => setTilesFailed(true),
                load: () => setTilesFailed(false),
              }}
            />
            <FitRideBounds pickup={pickup} dropoff={dropoff} />
            <Marker position={pickup} icon={pickupIcon}>
              <Popup><strong>Pickup</strong><br />{ride.pickupAddress || `${pickup[0].toFixed(5)}, ${pickup[1].toFixed(5)}`}</Popup>
            </Marker>
            <Marker position={dropoff} icon={dropoffIcon}>
              <Popup><strong>Destination</strong><br />{ride.dropoffAddress || `${dropoff[0].toFixed(5)}, ${dropoff[1].toFixed(5)}`}</Popup>
            </Marker>
            {routeCoordinates.length > 1 && <Polyline positions={routeCoordinates} pathOptions={{ color: '#237a57', weight: 5, opacity: 0.88 }} />}
          </MapContainer>
          {tilesFailed && <div className="map-service-notice" role="status">Map tiles could not load. Check your internet connection and try again.</div>}
        </div>
      ) : (
        <div className="map-empty-state" role="status">
          <strong>Map unavailable for this ride</strong>
          <span>Pickup and destination coordinates are missing or invalid.</span>
        </div>
      )}

      <div className="map-caption" aria-live="polite">
        <span>
          {routeLoading && 'Calculating a road route…'}
          {!routeLoading && routeError && `Road route unavailable: ${routeError}`}
          {!routeLoading && !routeError && routeEstimate && routeCoordinates.length > 1
            && `Road route · ${Number(routeEstimate.distanceKm).toFixed(2)} km · about ${routeEstimate.estimatedDurationMinutes} min`}
          {!routeLoading && !routeError && !routeEstimate && 'Route details are not loaded yet.'}
        </span>
        <small>Map: OpenStreetMap · Route: OSRM · Captain location is not live GPS.</small>
      </div>

      <div className="tracker-steps">
        {STEPS.map((step, index) => {
          let className = 'tracker-step';
          if (isCancelled) {
            if (index === 0) className += ' cancelled';
          } else if (index < currentIdx || ride.status === 'COMPLETED') {
            className += ' done';
          } else if (index === currentIdx) {
            className += ' current';
          }

          return (
            <div key={step.key} className={className}>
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
