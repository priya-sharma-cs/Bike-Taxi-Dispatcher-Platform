import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Clock3, CreditCard, KeyRound, LocateFixed, MapPin, RefreshCw, Route, ShieldAlert, X } from 'lucide-react';
import AlertBanner from '../components/AlertBanner';
import AuthPanel from '../components/AuthPanel';
import EmptyState from '../components/EmptyState';
import { LoadingBlock, Spinner } from '../components/LoadingSpinner';
import LocationPicker from '../components/LocationPicker';
import RideTrackerMap from '../components/RideTrackerMap';
import StatusBadge from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { fareApi, rideApi, riderApi } from '../services/api';
import { subscribeToRideUpdates } from '../services/ws';
import { formatCoord, formatCurrency, formatDateTime, isActiveRideStatus } from '../utils/formatters';

export default function RiderPage() {
  const { rider, setRider, riderAccessToken } = useSession();
  const [pickup, setPickup] = useState(null);
  const [dropoff, setDropoff] = useState(null);
  const [estimate, setEstimate] = useState(null);
  const [rideRoute, setRideRoute] = useState(null);
  const [rideRouteLoading, setRideRouteLoading] = useState(false);
  const [rideRouteError, setRideRouteError] = useState('');
  const [rideOtp, setRideOtp] = useState(null);
  const [rideOtpLoading, setRideOtpLoading] = useState(false);
  const [rideOtpError, setRideOtpError] = useState('');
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

  function updateLocation(which, value) {
    if (which === 'pickup') setPickup(value);
    else setDropoff(value);
    setEstimate(null);
  }

  function validateRoute() {
    if (!pickup || !dropoff) {
      setNotice({ type: 'error', message: 'Search for and select both a pickup and a destination before estimating the fare.' });
      return false;
    }
    const coordinates = [pickup.latitude, pickup.longitude, dropoff.latitude, dropoff.longitude];
    if (coordinates.some((coordinate) => !Number.isFinite(Number(coordinate)))) {
      setNotice({ type: 'error', message: 'Both selected locations must have valid map coordinates.' });
      return false;
    }
    return true;
  }

  async function estimateFare() {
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
      setRideRoute({ rideId: created.id, data: estimate });
      setRideRouteError('');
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

  async function signOut() {
    const token = riderAccessToken;
    setRider(null);
    setLiveRide(null);
    setRides([]);
    setWallet(null);
    setRideOtp(null);
    if (!token) return;
    try {
      await riderApi.logout(token);
    } catch (error) {
      setNotice({ type: 'error', message: `Signed out on this device, but the backend session could not be revoked: ${error.message}` });
    }
  }

  useEffect(() => {
    if (!currentRide?.id) {
      setRideRoute(null);
      setRideRouteError('');
      setRideRouteLoading(false);
      return undefined;
    }
    if (rideRoute?.rideId === currentRide.id) return undefined;

    let active = true;
    setRideRouteLoading(true);
    setRideRouteError('');
    fareApi.estimate({
      pickupLatitude: Number(currentRide.pickupLatitude),
      pickupLongitude: Number(currentRide.pickupLongitude),
      dropoffLatitude: Number(currentRide.dropoffLatitude),
      dropoffLongitude: Number(currentRide.dropoffLongitude),
    }).then((data) => {
      if (active) setRideRoute({ rideId: currentRide.id, data });
    }).catch((error) => {
      if (active) setRideRouteError(error.message);
    }).finally(() => {
      if (active) setRideRouteLoading(false);
    });
    return () => { active = false; };
  }, [currentRide?.id, currentRide?.pickupLatitude, currentRide?.pickupLongitude,
    currentRide?.dropoffLatitude, currentRide?.dropoffLongitude]);

  useEffect(() => {
    setRideOtp(null);
    setRideOtpError('');
    if (!rider || !currentRide || currentRide.status !== 'ARRIVED') {
      setRideOtpLoading(false);
      return undefined;
    }
    if (!riderAccessToken) {
      setRideOtpError('Your secure rider session is missing. Sign out and sign in again to view this code.');
      setRideOtpLoading(false);
      return undefined;
    }

    let active = true;
    setRideOtpLoading(true);
    riderApi.getStartOtp(currentRide.id, riderAccessToken)
      .then((result) => { if (active) setRideOtp(result); })
      .catch((error) => { if (active) setRideOtpError(error.message); })
      .finally(() => { if (active) setRideOtpLoading(false); });
    return () => { active = false; };
  }, [rider?.id, riderAccessToken, currentRide?.id, currentRide?.status]);

  if (!rider) {
    return <>{notice && <AlertBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}<div className="auth-layout"><div className="auth-intro"><p className="eyebrow">RIDER PORTAL</p><h1>Your next ride<br />starts here.</h1><p>Sign in to request a bike taxi and follow your booking through the dispatch flow.</p><div className="auth-note"><ShieldAlert size={17} /> Your signed-in session protects your ride-start code. No SMS is sent.</div></div><AuthPanel role="rider" /></div></>;
  }

  return (
    <div className="portal-page">
      <div className="portal-header rider-header">
        <div><p className="eyebrow">RIDER PORTAL</p><h1 className="portal-title">Good day, {rider.fullName?.split(' ')[0] || 'Rider'} <span className="title-wave">✦</span></h1>
          <div className="portal-meta">Account #{rider.id} <span className="meta-dot" /> Plan your next city ride</div></div>
        <div className="header-actions"><button className="btn btn-secondary btn-sm" onClick={() => loadData()} type="button"><RefreshCw size={15} /> Refresh</button>
          <button className="btn btn-secondary btn-sm" onClick={signOut} type="button">Sign out</button></div>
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
            <div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Route size={17} /></span>Plan your ride</h2><p className="card-subtitle">Search for real addresses or click the map to set either location.</p></div><span className="live-label"><span className="live-dot" /> ROUTE FARE</span></div>
            <LocationPicker
              pickup={pickup}
              destination={dropoff}
              onChange={updateLocation}
              onRouteChange={setEstimate}
              routeCoordinates={estimate?.routeCoordinates}
            />
            <div className="btn-row booking-actions"><button className="btn btn-secondary" disabled={busy === 'estimate' || booking} type="button" onClick={estimateFare}>{busy === 'estimate' ? <Spinner /> : <LocateFixed size={16} />} Estimate route and fare</button>
              <button className="btn btn-primary" type="button" disabled={!estimate || booking || Boolean(currentRide && isActiveRideStatus(currentRide.status))} onClick={bookRide}>{booking ? <Spinner /> : <ArrowUp size={16} />}{booking ? 'Requesting…' : 'Request ride'}</button></div>
            {estimate && <div className="estimate-result"><div><span>Estimated fare</span><b>{formatCurrency(estimate.estimatedFare)}</b></div><div><span>Road distance</span><b>{Number(estimate.distanceKm).toFixed(2)} km</b></div><div><span>Estimated travel time</span><b>~{estimate.estimatedDurationMinutes} min</b></div><small>Route distance and duration are returned by OSRM. Fare uses the backend base fare, per-kilometre rate and surge multiplier.</small></div>}
          </section>

          {currentRide && isActiveRideStatus(currentRide.status) && <section className="card ride-live-card">
            <div className="card-header"><div><h2 className="card-title"><span className="section-icon green-icon"><MapPin size={17} /></span>Your ride is moving</h2><p className="card-subtitle">Ride #{currentRide.id} · Live status from dispatch</p></div><StatusBadge status={currentRide.status} /></div>
            <RideTrackerMap
              ride={currentRide}
              routeEstimate={rideRoute?.rideId === currentRide.id ? rideRoute.data : null}
              routeLoading={rideRouteLoading}
              routeError={rideRouteError}
            />
            {currentRide.status === 'ARRIVED' && <div className="rider-otp-panel">
              <div className="rider-otp-heading"><KeyRound size={18} /><div><b>Secure ride-start code</b><span>Only visible in your signed-in rider details</span></div></div>
              {rideOtpLoading && <p className="field-hint">Loading your ride-start code…</p>}
              {rideOtpError && <p className="rider-otp-error" role="alert">{rideOtpError}</p>}
              {rideOtp && <div className="rider-otp-value"><code>{rideOtp.otp}</code><span>Expires {formatDateTime(rideOtp.expiresAt)}</span><small>Read this code to your captain when they are ready to start. No SMS was sent.</small></div>}
            </div>}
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
          <section className="side-note-card"><div className="side-note-icon"><MapPin size={18} /></div><p className="eyebrow">LOCATION SEARCH</p><h3>Choose the real place.</h3><p>Search supported addresses or select a precise point on the map. Route estimates require a road route.</p><div className="side-note-footer"><span className="pulse-dot" /> OpenStreetMap · OSRM</div></section>
          <section className="card wallet-card"><div className="wallet-top"><span className="wallet-icon"><CreditCard size={17} /></span><span className="wallet-label">RIDER WALLET</span></div><b className="wallet-total">{wallet ? formatCurrency(wallet.balance) : '—'}</b><span className="field-hint">Balance is the total of ride settlement ledger entries.</span></section>
          <div className="demo-disclaimer"><ShieldAlert size={16} /><span>Fare shown is an estimate based on routed distance. Payments are not processed by this demo.</span></div>
        </aside>
      </div>}
    </div>
  );
}
