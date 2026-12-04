import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Clock3, CreditCard, LocateFixed, MapPin, RefreshCw, Route, ShieldAlert, X } from 'lucide-react';
import AlertBanner from '../components/AlertBanner';
import AuthPanel from '../components/AuthPanel';
import EmptyState from '../components/EmptyState';
import { LoadingBlock, Spinner } from '../components/LoadingSpinner';
import RideTrackerMap from '../components/RideTrackerMap';
import StatusBadge from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { fareApi, rideApi, riderApi } from '../services/api';
import { subscribeToRideUpdates } from '../services/ws';
import { LOCATION_PRESETS, validateCoordinate } from '../utils/locations';
import { formatCoord, formatCurrency, formatDateTime, isActiveRideStatus } from '../utils/formatters';

const FIRST = LOCATION_PRESETS[0];
const SECOND = LOCATION_PRESETS[5];

export default function RiderPage() {
  const { rider, setRider } = useSession();
  const [pickup, setPickup] = useState({ latitude: FIRST.latitude, longitude: FIRST.longitude, address: FIRST.label });
  const [dropoff, setDropoff] = useState({ latitude: SECOND.latitude, longitude: SECOND.longitude, address: SECOND.label });
  const [pickupPreset, setPickupPreset] = useState(FIRST.id);
  const [dropoffPreset, setDropoffPreset] = useState(SECOND.id);
  const [estimate, setEstimate] = useState(null);
  const [rides, setRides] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [liveRide, setLiveRide] = useState(null);
  const [loading, setLoading] = useState(false);
  const [booking, setBooking] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [connection, setConnection] = useState('CONNECTING');

  const activeHistoryRide = useMemo(() => rides.find((ride) => isActiveRideStatus(ride.status)), [rides]);
  const currentRide = liveRide && isActiveRideStatus(liveRide.status) ? liveRide : activeHistoryRide;

  const loadData = useCallback(async (quiet = false) => {
    if (!rider?.id) return;
    if (!quiet) setLoading(true);
    try {
      const [history, balance] = await Promise.all([riderApi.getRides(rider.id), riderApi.getWallet(rider.id)]);
      setRides(Array.isArray(history) ? history : []);
      setWallet(balance);
      setNotice(null);
    } catch (error) {
      setNotice({ type: 'error', message: error.message });
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [rider?.id]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!rider?.id || !currentRide?.id || !isActiveRideStatus(currentRide.status)) return undefined;
    const stop = subscribeToRideUpdates(currentRide.id, {
      onMessage: (updated) => setLiveRide(updated),
      onStatusChange: setConnection,
    });
    const poll = window.setInterval(async () => {
      try {
        const updated = await rideApi.getById(currentRide.id);
        setLiveRide(updated);
        if (!isActiveRideStatus(updated.status)) loadData(true);
      } catch { /* The next poll retries; the page keeps the last received state. */ }
    }, 5000);
    return () => { stop(); window.clearInterval(poll); };
  }, [rider?.id, currentRide?.id, currentRide?.status, loadData]);

  function updatePlace(setPlace, key, value) {
    setPlace((current) => ({ ...current, [key]: value }));
    setEstimate(null);
  }

  function applyPreset(setPlace, setPreset, presetId) {
    const preset = LOCATION_PRESETS.find((place) => place.id === presetId);
    if (preset) {
      setPlace({ latitude: preset.latitude, longitude: preset.longitude, address: preset.label });
      setPreset(preset.id);
    } else setPreset('custom');
    setEstimate(null);
  }

  function validateRoute() {
    const errors = [
      validateCoordinate(pickup.latitude, -90, 90, 'Pickup latitude'),
      validateCoordinate(pickup.longitude, -180, 180, 'Pickup longitude'),
      validateCoordinate(dropoff.latitude, -90, 90, 'Destination latitude'),
      validateCoordinate(dropoff.longitude, -180, 180, 'Destination longitude'),
    ].filter(Boolean);
    if (errors.length) { setNotice({ type: 'error', message: errors[0] }); return false; }
    return true;
  }

  async function estimateFare(event) {
    event.preventDefault();
    if (!validateRoute()) return;
    setBusy('estimate');
    try {
      const result = await fareApi.estimate({
        pickupLatitude: Number(pickup.latitude), pickupLongitude: Number(pickup.longitude),
        dropoffLatitude: Number(dropoff.latitude), dropoffLongitude: Number(dropoff.longitude),
      });
      setEstimate(result);
      setNotice(null);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function bookRide() {
    if (!rider?.id || !validateRoute()) return;
    setBooking(true);
    try {
      const created = await rideApi.book({
        riderId: rider.id,
        pickupLatitude: Number(pickup.latitude), pickupLongitude: Number(pickup.longitude),
        dropoffLatitude: Number(dropoff.latitude), dropoffLongitude: Number(dropoff.longitude),
        pickupAddress: pickup.address.trim() || null,
        dropoffAddress: dropoff.address.trim() || null,
      });
      setLiveRide(created);
      setNotice({ type: 'success', message: `Ride #${created.id} requested. Nearby captains have received an offer.` });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBooking(false); }
  }

  async function cancelRide() {
    if (!currentRide) return;
    setBusy('cancel');
    try {
      const updated = await rideApi.cancel(currentRide.id, 'RIDER', rider.id);
      setLiveRide(updated);
      setNotice({ type: 'success', message: 'Ride cancelled.' });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  if (!rider) {
    return <div className="auth-layout"><div className="auth-intro"><p className="eyebrow">RIDER PORTAL</p><h1>Your next ride<br />starts here.</h1><p>Sign in to request a bike taxi and follow your booking through the dispatch flow.</p><div className="auth-note"><ShieldAlert size={17} /> Demo sessions use account IDs. The backend does not issue login tokens.</div></div><AuthPanel role="rider" /></div>;
  }

  return (
    <div className="portal-page">
      <div className="portal-header rider-header">
        <div><p className="eyebrow">RIDER PORTAL</p><h1 className="portal-title">Good day, {rider.fullName?.split(' ')[0] || 'Rider'} <span className="title-wave">✦</span></h1>
          <div className="portal-meta">Account #{rider.id} <span className="meta-dot" /> Plan your next city ride</div></div>
        <div className="header-actions"><button className="btn btn-secondary btn-sm" onClick={() => loadData()} type="button"><RefreshCw size={15} /> Refresh</button>
          <button className="btn btn-secondary btn-sm" onClick={() => { setRider(null); setLiveRide(null); }} type="button">Sign out</button></div>
      </div>
      {notice && <AlertBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      <div className="grid-stats rider-stats">
        <div className="stat-card stat-accent-amber"><div className="stat-label"><CreditCard size={14} /> Wallet balance</div><div className="stat-value">{wallet ? formatCurrency(wallet.balance) : '—'}</div><div className="stat-note">Calculated from ride ledger entries</div></div>
        <div className="stat-card"><div className="stat-label"><Route size={14} /> Total rides</div><div className="stat-value">{rides.length}</div><div className="stat-note">Your ride history</div></div>
        <div className="stat-card"><div className="stat-label"><MapPin size={14} /> Current trip</div><div className="stat-value stat-value-small">{currentRide ? <StatusBadge status={currentRide.status} /> : 'No active ride'}</div><div className="stat-note">{currentRide ? `Ride #${currentRide.id}` : 'Ready when you are'}</div></div>
      </div>

      {loading && rides.length === 0 ? <LoadingBlock label="Loading rider details…" /> : <div className="rider-layout">
        <div className="stack-lg">
          <section className="card booking-card">
            <div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Route size={17} /></span>Plan your ride</h2><p className="card-subtitle">Choose locations and request an estimate from the backend.</p></div><span className="live-label"><span className="live-dot" /> API FARE</span></div>
            <form onSubmit={estimateFare}>
              <div className="route-fields">
                <div className="route-rail"><span className="route-marker pickup-marker" /><span className="route-line" /><span className="route-marker drop-marker" /></div>
                <div className="route-inputs">
                  <label className="field"><span className="field-label">Pickup point</span>
                    <select className="select preset-select" value={pickupPreset} onChange={(e) => applyPreset(setPickup, setPickupPreset, e.target.value)}><option value="custom">Quick choose a Bengaluru location…</option>{LOCATION_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
                    <input className="input" aria-label="Pickup address" placeholder="Pickup address or landmark" value={pickup.address} onChange={(e) => updatePlace(setPickup, 'address', e.target.value)} maxLength={255} /></label>
                  <label className="field"><span className="field-label">Destination</span>
                    <select className="select preset-select" value={dropoffPreset} onChange={(e) => applyPreset(setDropoff, setDropoffPreset, e.target.value)}><option value="custom">Quick choose a Bengaluru location…</option>{LOCATION_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
                    <input className="input" aria-label="Destination address" placeholder="Destination address or landmark" value={dropoff.address} onChange={(e) => updatePlace(setDropoff, 'address', e.target.value)} maxLength={255} /></label>
                </div>
              </div>
              <div className="coordinate-grid">
                <label className="field"><span className="field-label">Pickup latitude</span><input className="input mono" inputMode="decimal" value={pickup.latitude} onChange={(e) => updatePlace(setPickup, 'latitude', e.target.value)} required /></label>
                <label className="field"><span className="field-label">Pickup longitude</span><input className="input mono" inputMode="decimal" value={pickup.longitude} onChange={(e) => updatePlace(setPickup, 'longitude', e.target.value)} required /></label>
                <label className="field"><span className="field-label">Destination latitude</span><input className="input mono" inputMode="decimal" value={dropoff.latitude} onChange={(e) => updatePlace(setDropoff, 'latitude', e.target.value)} required /></label>
                <label className="field"><span className="field-label">Destination longitude</span><input className="input mono" inputMode="decimal" value={dropoff.longitude} onChange={(e) => updatePlace(setDropoff, 'longitude', e.target.value)} required /></label>
              </div>
              <div className="btn-row booking-actions"><button className="btn btn-secondary" disabled={busy === 'estimate' || booking} type="submit">{busy === 'estimate' ? <Spinner /> : <LocateFixed size={16} />} Estimate fare</button>
                <button className="btn btn-primary" type="button" disabled={!estimate || booking || Boolean(currentRide && isActiveRideStatus(currentRide.status))} onClick={bookRide}>{booking ? <Spinner /> : <ArrowUp size={16} />}{booking ? 'Requesting…' : 'Request ride'}</button></div>
            </form>
            {estimate && <div className="estimate-result"><div><span>Estimated fare</span><b>{formatCurrency(estimate.estimatedFare)}</b></div><div><span>Distance</span><b>{Number(estimate.distanceKm).toFixed(2)} km</b></div><div><span>Travel time</span><b>~{estimate.estimatedDurationMinutes} min</b></div><small>Estimate calculated by the backend using straight-line distance.</small></div>}
          </section>

          {currentRide && isActiveRideStatus(currentRide.status) && <section className="card ride-live-card">
            <div className="card-header"><div><h2 className="card-title"><span className="section-icon green-icon"><MapPin size={17} /></span>Your ride is moving</h2><p className="card-subtitle">Ride #{currentRide.id} · Live status from dispatch</p></div><StatusBadge status={currentRide.status} /></div>
            <RideTrackerMap ride={currentRide} />
            <div className="ride-live-meta"><span><ArrowDown size={14} /> {currentRide.pickupAddress || formatCoord(currentRide.pickupLatitude, currentRide.pickupLongitude)}</span><span><ArrowUp size={14} /> {currentRide.dropoffAddress || formatCoord(currentRide.dropoffLatitude, currentRide.dropoffLongitude)}</span><span><Clock3 size={14} /> {connection === 'CONNECTED' ? 'Live updates connected' : 'Refreshing status automatically'}</span></div>
            {currentRide.captainId && <p className="assigned-note">Captain assigned · #{currentRide.captainId}</p>}
            {['SEARCHING', 'ACCEPTED', 'ARRIVED'].includes(currentRide.status) && <button className="btn btn-danger-outline btn-sm" disabled={busy === 'cancel'} onClick={cancelRide} type="button">{busy === 'cancel' ? <Spinner /> : <X size={15} />} Cancel ride</button>}
          </section>}

          <section className="card">
            <div className="card-header"><div><h2 className="card-title">Ride history</h2><p className="card-subtitle">Past and current bookings tied to your rider account.</p></div><span className="badge badge-neutral">{rides.length} rides</span></div>
            {loading && rides.length === 0 ? <LoadingBlock label="Loading ride history…" /> : rides.length === 0 ? <EmptyState icon={Route} title="No rides yet" description="Your completed and active rides will appear here." /> : <div className="table-wrap"><table className="table"><thead><tr><th>Ride</th><th>Route</th><th>Status</th><th>Fare</th><th>Requested</th></tr></thead><tbody>{rides.map((ride) => <tr key={ride.id}><td className="mono">#{ride.id}</td><td><div className="route-cell">{ride.pickupAddress || formatCoord(ride.pickupLatitude, ride.pickupLongitude)}<span>to</span>{ride.dropoffAddress || formatCoord(ride.dropoffLatitude, ride.dropoffLongitude)}</div></td><td><StatusBadge status={ride.status} /></td><td>{formatCurrency(ride.finalFare ?? ride.estimatedFare)}</td><td>{formatDateTime(ride.createdAt)}</td></tr>)}</tbody></table></div>}
          </section>
        </div>
        <aside className="rider-side stack-lg">
          <section className="side-note-card"><div className="side-note-icon"><MapPin size={18} /></div><p className="eyebrow">CITY DEMO</p><h3>Bengaluru, on your time.</h3><p>Pick one of the sample landmarks or enter coordinates for your own route.</p><div className="side-note-footer"><span className="pulse-dot" /> {LOCATION_PRESETS.length} sample pickup points</div></section>
          <section className="card wallet-card"><div className="wallet-top"><span className="wallet-icon"><CreditCard size={17} /></span><span className="wallet-label">RIDER WALLET</span></div><b className="wallet-total">{wallet ? formatCurrency(wallet.balance) : '—'}</b><span className="field-hint">Balance is the total of ride settlement ledger entries.</span></section>
          <div className="demo-disclaimer"><ShieldAlert size={16} /><span>Demo note: fare distance is straight-line, and no real payment is taken.</span></div>
        </aside>
      </div>}
    </div>
  );
}
