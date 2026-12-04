import { useEffect, useRef, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { locationsApi } from '../services/api';
import { INDIA_MAP_CENTER } from '../utils/locations';


const pickupIcon = L.divIcon({
  className: 'location-marker-shell',
  html: '<span class="location-marker location-marker-pickup"><span>P</span></span>',
  iconSize: [34, 40],
  iconAnchor: [17, 37],
});
const destinationIcon = L.divIcon({
  className: 'location-marker-shell',
  html: '<span class="location-marker location-marker-destination"><span>D</span></span>',
  iconSize: [34, 40],
  iconAnchor: [17, 37],
});

function MapClickSelector({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function FitLocationBounds({ pickup, destination }) {
  const map = useMap();

  useEffect(() => {
    if (pickup && destination) {
      map.fitBounds(L.latLngBounds(pickup, destination), { padding: [36, 36], maxZoom: 15 });
    } else if (pickup || destination) {
      map.setView(pickup || destination, 14);
    }
  }, [map, pickup?.[0], pickup?.[1], destination?.[0], destination?.[1]]);

  return null;
}

function FitCaptainLocation({ position }) {
  const map = useMap();

  useEffect(() => {
    if (position) map.setView(position, 14, { animate: true });
  }, [map, position?.[0], position?.[1]]);

  return null;
}

const captainIcon = L.divIcon({
  className: 'location-marker-shell',
  html: '<span class="location-marker location-marker-captain"><span>C</span></span>',
  iconSize: [34, 40],
  iconAnchor: [17, 37],
});

function PlaceSearchField({ target, title, value, query, onQueryChange, onSelect, onClear }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function search(event) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      setError('Enter at least 3 characters to search.');
      return;
    }

    setLoading(true);
    setError('');
    setResults([]);
    try {
      const places = await locationsApi.search(trimmed);
      setResults(places);
      if (places.length === 0) setError('No matching places found. Try a nearby street, landmark or locality.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function selectPlace(place) {
    onSelect(target, place);
    setResults([]);
    setError('');
  }

  return (
    <section className="place-search-card">
      <div className="place-search-title">
        <span className={`place-marker-dot ${target}`} />
        <div>
          <h3>{title}</h3>
          <span>{value ? `${Number(value.latitude).toFixed(5)}, ${Number(value.longitude).toFixed(5)}` : 'No location selected'}</span>
        </div>
      </div>
      <form className="place-search-form" onSubmit={search}>
        <label className="field">
          <span className="field-label">Search an address or place</span>
          <input
            className="input"
            type="search"
            autoComplete="off"
            maxLength={200}
            value={query}
            placeholder="e.g. a street, landmark or locality"
            onChange={(event) => {
              const nextQuery = event.target.value;
              onQueryChange(target, nextQuery);
              if (value && nextQuery !== value.address) onClear(target);
              setResults([]);
              setError('');
            }}
          />
        </label>
        <button className="btn btn-secondary" type="submit" disabled={loading}>
          <Search size={16} /> {loading ? 'Searching…' : 'Search places'}
        </button>
      </form>
      <p className="place-search-hint">Search runs only when submitted; public Nominatim does not permit keystroke autocomplete.</p>
      {error && <p className="place-search-message" role="status">{error}</p>}
      {results.length > 0 && (
        <ul className="place-search-results" aria-label={`${title} search results`}>
          {results.map((place, index) => (
            <li key={`${place.latitude}-${place.longitude}-${index}`}>
              <button type="button" onClick={() => selectPlace(place)}>
                <MapPin size={15} />
                <span>{place.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {value?.address && <p className="selected-place-label"><MapPin size={14} /> {value.address}</p>}
    </section>
  );
}

export default function LocationPicker({ pickup, destination, onChange, onRouteChange, routeCoordinates = [] }) {
  const [target, setTarget] = useState('pickup');
  const [queries, setQueries] = useState({ pickup: '', destination: '' });
  const [reverseStatus, setReverseStatus] = useState('');
  const [tilesFailed, setTilesFailed] = useState(false);
  const reverseRequestId = useRef(0);

  const pickupPosition = pickup ? [Number(pickup.latitude), Number(pickup.longitude)] : null;
  const destinationPosition = destination ? [Number(destination.latitude), Number(destination.longitude)] : null;
  const center = pickupPosition || destinationPosition || INDIA_MAP_CENTER;
  const route = routeCoordinates.map((point) => [Number(point.latitude), Number(point.longitude)]);

  function clearLocation(which) {
    onChange(which, null);
    onRouteChange(null);
  }

  function selectPlace(which, place) {
    reverseRequestId.current += 1;
    const selection = {
      address: place.displayName,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
    };
    setQueries((current) => ({ ...current, [which]: place.displayName }));
    setReverseStatus('');
    onChange(which, selection);
    onRouteChange(null);
  }

  async function selectMapCoordinates(latitude, longitude) {
    const requestId = ++reverseRequestId.current;
    const selection = { address: '', latitude, longitude };
    setQueries((current) => ({ ...current, [target]: '' }));
    setReverseStatus('Looking up the address for the selected map point…');
    onChange(target, selection);
    onRouteChange(null);
    try {
      const place = await locationsApi.reverse(latitude, longitude);
      if (requestId !== reverseRequestId.current) return;
      setQueries((current) => ({ ...current, [target]: place.displayName }));
      setReverseStatus('');
      onChange(target, { ...selection, address: place.displayName });
    } catch {
      if (requestId !== reverseRequestId.current) return;
      setReverseStatus('No address was returned for this point. Its coordinates are selected; you can still search for a nearby address.');
    }
  }

  function mapQueryChanged(which, query) {
    setQueries((current) => ({ ...current, [which]: query }));
  }

  return (
    <div className="location-picker">
      <div className="place-search-grid">
        <PlaceSearchField
          target="pickup"
          title="Pickup"
          value={pickup}
          query={queries.pickup}
          onQueryChange={mapQueryChanged}
          onSelect={selectPlace}
          onClear={clearLocation}
        />
        <PlaceSearchField
          target="destination"
          title="Destination"
          value={destination}
          query={queries.destination}
          onQueryChange={mapQueryChanged}
          onSelect={selectPlace}
          onClear={clearLocation}
        />
      </div>

      <div className="map-pick-toolbar">
        <span>Click the map to set:</span>
        <div className="map-target-switch" role="group" aria-label="Select which location to set on the map">
          <button type="button" className={target === 'pickup' ? 'active' : ''} onClick={() => setTarget('pickup')}>Pickup</button>
          <button type="button" className={target === 'destination' ? 'active' : ''} onClick={() => setTarget('destination')}>Destination</button>
        </div>
      </div>
      <div className="location-picker-map" aria-label="Interactive OpenStreetMap location selector">
        <MapContainer center={center} zoom={12} scrollWheelZoom className="location-leaflet-map">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{
              tileerror: () => setTilesFailed(true),
              load: () => setTilesFailed(false),
            }}
          />
          <MapClickSelector onSelect={selectMapCoordinates} />
          <FitLocationBounds pickup={pickupPosition} destination={destinationPosition} />
          {pickupPosition && <Marker position={pickupPosition} icon={pickupIcon}><Popup>Pickup{pickup?.address ? ` · ${pickup.address}` : ''}</Popup></Marker>}
          {destinationPosition && <Marker position={destinationPosition} icon={destinationIcon}><Popup>Destination{destination?.address ? ` · ${destination.address}` : ''}</Popup></Marker>}
          {route.length > 1 && <Polyline positions={route} pathOptions={{ color: '#237a57', weight: 5, opacity: 0.9 }} />}
        </MapContainer>
        {tilesFailed && <div className="map-service-notice" role="status">Map tiles are unavailable. Search still works; try again when the map service is reachable.</div>}
      </div>
      <div className="location-picker-footer" aria-live="polite">
        <span>{reverseStatus || 'Search for a place or click the map to choose an exact pickup or destination.'}</span>
        <small>Map tiles and address data © OpenStreetMap contributors</small>
      </div>
    </div>
  );
}

export function CaptainLocationPicker({ location, onChange }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');
  const [tilesFailed, setTilesFailed] = useState(false);
  const reverseRequestId = useRef(0);
  const hasCoordinates = location
    && Number.isFinite(Number(location.latitude))
    && Number.isFinite(Number(location.longitude));
  const position = hasCoordinates ? [Number(location.latitude), Number(location.longitude)] : null;

  async function searchPlaces(event) {
    event.preventDefault();
    const text = query.trim();
    if (text.length < 3) {
      setResults([]);
      setMessage('Enter at least 3 characters to search.');
      return;
    }
    setSearching(true);
    setResults([]);
    setMessage('');
    try {
      const places = await locationsApi.search(text);
      setResults(places);
      if (places.length === 0) setMessage('No matching Indian places found. Try a nearby street or landmark.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSearching(false);
    }
  }

  function choosePlace(place) {
    reverseRequestId.current += 1;
    const selected = {
      address: place.displayName,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
    };
    onChange(selected);
    setQuery(place.displayName);
    setResults([]);
    setMessage('');
  }

  async function chooseMapPoint(latitude, longitude) {
    const requestId = ++reverseRequestId.current;
    onChange({ address: '', latitude, longitude });
    setResults([]);
    setMessage('Finding an address for the selected map point…');
    try {
      const place = await locationsApi.reverse(latitude, longitude);
      if (requestId !== reverseRequestId.current) return;
      const selected = { address: place.displayName, latitude, longitude };
      onChange(selected);
      setQuery(place.displayName);
      setMessage('');
    } catch {
      if (requestId !== reverseRequestId.current) return;
      setMessage('Address lookup failed. Enter a nearby address or landmark below; the selected coordinates are kept.');
    }
  }

  function editAddress(address) {
    onChange(location ? { ...location, address } : null);
  }

  return (
    <div className="location-picker captain-location-picker">
      <section className="place-search-card">
        <div className="place-search-title">
          <span className="place-marker-dot pickup" />
          <div>
            <h3>Current operating location</h3>
            <span>{position ? `${position[0].toFixed(5)}, ${position[1].toFixed(5)}` : 'No location selected'}</span>
          </div>
        </div>
        <form className="place-search-form" onSubmit={searchPlaces}>
          <label className="field">
            <span className="field-label">Search an Indian address or place</span>
            <input className="input" type="search" autoComplete="off" maxLength={200}
              value={query} placeholder="e.g. a street, landmark or locality"
              onChange={(event) => { setQuery(event.target.value); setResults([]); setMessage(''); }} />
          </label>
          <button className="btn btn-secondary" type="submit" disabled={searching}>
            <Search size={16} /> {searching ? 'Searching…' : 'Search places'}
          </button>
        </form>
        <p className="place-search-hint">Search uses the same India-filtered place service as the Rider page. You can also click the map.</p>
        {results.length > 0 && <ul className="place-search-results" aria-label="Captain location search results">
          {results.map((place, index) => <li key={`${place.latitude}-${place.longitude}-${index}`}>
            <button type="button" onClick={() => choosePlace(place)}><MapPin size={15} /><span>{place.displayName}</span></button>
          </li>)}
        </ul>}
        {location && <label className="field captain-location-address">
          <span className="field-label">Selected readable address</span>
          <input className="input" maxLength={255} value={location.address || ''}
            placeholder="Choose a search result or enter a nearby address"
            onChange={(event) => editAddress(event.target.value)} />
        </label>}
        {message && <p className="place-search-message" role="status">{message}</p>}
        {location?.address && <p className="selected-place-label"><MapPin size={14} /> {location.address}</p>}
      </section>

      <div className="location-picker-map" aria-label="Select the captain operating location on the map">
        <MapContainer center={position || INDIA_MAP_CENTER} zoom={position ? 14 : 12} scrollWheelZoom className="location-leaflet-map">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{ tileerror: () => setTilesFailed(true), load: () => setTilesFailed(false) }} />
          <MapClickSelector onSelect={chooseMapPoint} />
          <FitCaptainLocation position={position} />
          {position && <Marker position={position} icon={captainIcon}>
            <Popup>{location.address || 'Selected captain operating location'}</Popup>
          </Marker>}
        </MapContainer>
        {tilesFailed && <div className="map-service-notice" role="status">Map tiles could not load. Check your internet connection.</div>}
      </div>
      <div className="location-picker-footer">
        <span>{position ? 'Selected captain operating location' : 'Click the map or search for a place to select a location.'}</span>
        <small>OSM map · selecting a point looks up its address</small>
      </div>
    </div>
  );
}
