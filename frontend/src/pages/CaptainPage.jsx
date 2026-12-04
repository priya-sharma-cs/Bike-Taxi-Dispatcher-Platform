import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bike, Check, CircleDollarSign, Clock3, MapPin, Navigation, Power, RefreshCw, ShieldAlert, Signal, Wallet, X } from 'lucide-react';
import AlertBanner from '../components/AlertBanner';
import AuthPanel from '../components/AuthPanel';
import EmptyState from '../components/EmptyState';
import { LoadingBlock, Spinner } from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { captainApi } from '../services/api';
import { LOCATION_PRESETS } from '../utils/locations';
import { formatCurrency, formatDateTime, isActiveRideStatus } from '../utils/formatters';

const ACTIVE_CAPTAIN_STATUSES = ['ACCEPTED', 'ARRIVED', 'IN_PROGRESS'];

export default function CaptainPage() {
  const { captain, setCaptain, captainMeta, updateCaptainMeta } = useSession();
  const [offers, setOffers] = useState([]);
  const [rides, setRides] = useState([]);
  const [earnings, setEarnings] = useState(null);
  const [liveRide, setLiveRide] = useState(null);
  const [demoOtp, setDemoOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [finalFare, setFinalFare] = useState('');
  const [locationIndex, setLocationIndex] = useState(0);
  const locationIndexRef = useRef(0);
  const [simulating, setSimulating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);

  const activeRide = useMemo(() => {
    const savedRide = rides.find((ride) => ACTIVE_CAPTAIN_STATUSES.includes(ride.status));
    if (liveRide && ACTIVE_CAPTAIN_STATUSES.includes(liveRide.status)) return liveRide;
    return savedRide || null;
  }, [liveRide, rides]);
  const approved = captain?.status === 'APPROVED';
  const online = Boolean(captainMeta.online);
  const selectedLocation = LOCATION_PRESETS[locationIndex] || LOCATION_PRESETS[0];

  const loadData = useCallback(async (quiet = false) => {
    if (!captain?.id) return;
    if (!quiet) setLoading(true);
    try {
      const [nextOffers, nextRides, nextEarnings] = await Promise.all([
        captainApi.getOffers(captain.id), captainApi.getRides(captain.id), captainApi.getEarnings(captain.id),
      ]);
      setOffers(Array.isArray(nextOffers) ? nextOffers : []);
      setRides(Array.isArray(nextRides) ? nextRides : []);
      setEarnings(nextEarnings);
      setNotice(null);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { if (!quiet) setLoading(false); }
  }, [captain?.id]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    if (!captain?.id) return undefined;
    const timer = window.setInterval(() => loadData(true), 5000);
    return () => window.clearInterval(timer);
  }, [captain?.id, loadData]);

  useEffect(() => {
    if (!simulating || !online || !approved) return undefined;
    const timer = window.setInterval(async () => {
      const next = (locationIndexRef.current + 1) % LOCATION_PRESETS.length;
      locationIndexRef.current = next;
      setLocationIndex(next);
      const place = LOCATION_PRESETS[next];
      try {
        await captainApi.updateLocation(captain.id, Number(place.latitude), Number(place.longitude));
        updateCaptainMeta({ latitude: place.latitude, longitude: place.longitude });
      } catch (error) { setNotice({ type: 'error', message: `Location simulation paused: ${error.message}` }); setSimulating(false); }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [simulating, online, approved, captain?.id, updateCaptainMeta]);

  async function toggleAvailability() {
    setBusy('availability');
    try {
      await captainApi.setAvailability(captain.id, !online);
      updateCaptainMeta({ online: !online });
      setNotice({ type: 'success', message: !online ? 'You are online and can receive offers.' : 'You are now offline.' });
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function sendLocation() {
    setBusy('location');
    try {
      await captainApi.updateLocation(captain.id, Number(selectedLocation.latitude), Number(selectedLocation.longitude));
      updateCaptainMeta({ latitude: selectedLocation.latitude, longitude: selectedLocation.longitude });
      setNotice({ type: 'success', message: `Location sent: ${selectedLocation.label}.` });
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function offerAction(offer, action) {
    setBusy(`${action}-${offer.rideId}`);
    try {
      if (action === 'accept') {
        const accepted = await captainApi.acceptOffer(offer.rideId, captain.id);
        setLiveRide(accepted);
        setNotice({ type: 'success', message: `Ride #${offer.rideId} assigned to you.` });
      } else {
        await captainApi.rejectOffer(offer.rideId, captain.id);
        setNotice({ type: 'info', message: `Offer for ride #${offer.rideId} declined.` });
      }
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function markArrived() {
    if (!activeRide) return;
    setBusy('arrived');
    try {
      const result = await captainApi.markArrived(activeRide.id, captain.id);
      setLiveRide(result.ride);
      setDemoOtp(result.demoOtp || '');
      setNotice({ type: 'success', message: 'Arrival recorded. Share the demo OTP with the rider to start the trip.' });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function startRide(event) {
    event.preventDefault();
    if (!activeRide || !/^\d{6}$/.test(otpInput)) return setNotice({ type: 'error', message: 'Enter the six-digit rider OTP.' });
    setBusy('start');
    try {
      const updated = await captainApi.startRide(activeRide.id, captain.id, otpInput);
      setLiveRide(updated);
      setDemoOtp('');
      setOtpInput('');
      setNotice({ type: 'success', message: 'OTP accepted. Ride started.' });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function completeRide() {
    if (!activeRide) return;
    setBusy('complete');
    try {
      const updated = await captainApi.completeRide(activeRide.id, captain.id, finalFare);
      setLiveRide(updated);
      setFinalFare('');
      setNotice({ type: 'success', message: 'Ride completed and settlement recorded in the backend ledger.' });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  if (!captain) {
    return <div className="auth-layout"><div className="auth-intro captain-intro"><p className="eyebrow">CAPTAIN PORTAL</p><h1>Take the lead<br />on every ride.</h1><p>Set your location, get matched with nearby riders and track every completed trip.</p><div className="auth-note"><ShieldAlert size={17} /> New captain accounts need admin approval before going online.</div></div><AuthPanel role="captain" /></div>;
  }

  return (
    <div className="portal-page">
      <div className="portal-header captain-header"><div><p className="eyebrow">CAPTAIN PORTAL</p><h1 className="portal-title">Welcome, {captain.fullName?.split(' ')[0] || 'Captain'}</h1><div className="portal-meta">Captain #{captain.id} <span className="meta-dot" /> <StatusBadge status={captain.status} type="captain" /></div></div>
        <div className="header-actions"><button className={`toggle-switch ${online ? 'online' : ''}`} type="button" disabled={!approved || busy === 'availability'} onClick={toggleAvailability}><span className="toggle-dot" />{busy === 'availability' ? 'Updating…' : online ? 'Online' : 'Go online'}<Power size={15} /></button><button className="btn btn-secondary btn-sm" type="button" onClick={() => loadData()}><RefreshCw size={15} /> Refresh</button><button className="btn btn-secondary btn-sm" type="button" onClick={() => { setCaptain(null); setLiveRide(null); setSimulating(false); }}>Sign out</button></div>
      </div>
      {notice && <AlertBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}
      {!approved && <div className="approval-panel"><span className="approval-icon"><Clock3 size={20} /></span><div><b>{captain.status === 'PENDING_APPROVAL' ? 'Your application is being reviewed' : `Account status: ${captain.status}`}</b><p>{captain.status === 'PENDING_APPROVAL' ? 'An admin must approve your captain account before you can go online or receive trip offers.' : 'Contact the demo admin if this status is unexpected.'}</p></div></div>}

      <div className="grid-stats captain-stats">
        <div className="stat-card stat-accent-green"><div className="stat-label"><CircleDollarSign size={14} /> Total earnings</div><div className="stat-value">{earnings ? formatCurrency(earnings.totalEarnings) : '—'}</div><div className="stat-note">From completed rides</div></div>
        <div className="stat-card"><div className="stat-label"><Signal size={14} /> Availability</div><div className="stat-value stat-value-small"><span className={`availability-state ${online ? 'is-online' : ''}`} />{online ? 'Online' : 'Offline'}</div><div className="stat-note">{online ? 'Eligible for new dispatch offers' : 'Go online to receive offers'}</div></div>
        <div className="stat-card"><div className="stat-label"><Bike size={14} /> Active ride</div><div className="stat-value stat-value-small">{activeRide ? `#${activeRide.id}` : 'None'}</div><div className="stat-note">{activeRide ? <StatusBadge status={activeRide.status} /> : 'No trip in progress'}</div></div>
        <div className="stat-card"><div className="stat-label"><Navigation size={14} /> Offers</div><div className="stat-value">{offers.length}</div><div className="stat-note">Current unexpired dispatch offers</div></div>
      </div>

      <div className="captain-layout">
        <div className="stack-lg">
          <section className="card location-card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon blue-icon"><MapPin size={17} /></span>Location simulator</h2><p className="card-subtitle">Send a sample Bengaluru coordinate to the dispatch backend.</p></div><span className="badge badge-neutral">SIMULATED GPS</span></div>
            <div className="location-control-row"><label className="field location-select"><span className="field-label">Current demo location</span><select className="select" value={locationIndex} onChange={(e) => { const idx = Number(e.target.value); setLocationIndex(idx); locationIndexRef.current = idx; }} disabled={!approved}><option value="" disabled>Choose location</option>{LOCATION_PRESETS.map((place, idx) => <option key={place.id} value={idx}>{place.label}</option>)}</select></label>
              <div className="location-coord"><span className="field-label">Coordinates</span><code>{selectedLocation.latitude}, {selectedLocation.longitude}</code></div>
              <button className="btn btn-secondary" type="button" disabled={!approved || busy === 'location'} onClick={sendLocation}>{busy === 'location' ? <Spinner /> : <MapPin size={16} />} Update location</button></div>
            <div className="simulation-row"><div><b>Cycle through sample locations</b><small>Updates backend location every 8 seconds while online.</small></div><button className={`toggle-switch ${simulating ? 'online' : ''}`} type="button" disabled={!approved || !online} onClick={() => setSimulating((value) => !value)}>{simulating ? 'Stop simulation' : 'Start simulation'}</button></div>
            {!online && <p className="field-hint">Go online before starting the simulated movement.</p>}
          </section>

          {activeRide ? <section className="card active-trip-card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Bike size={17} /></span>Your active trip</h2><p className="card-subtitle">Ride #{activeRide.id} · Fare estimate {formatCurrency(activeRide.estimatedFare)}</p></div><StatusBadge status={activeRide.status} /></div>
            <div className="trip-route-box"><div className="trip-route-line"><span className="pickup-marker" /><i /><span className="drop-marker" /></div><div className="trip-route-text"><div><small>PICKUP</small><b>{activeRide.pickupAddress || `${activeRide.pickupLatitude}, ${activeRide.pickupLongitude}`}</b></div><div><small>DESTINATION</small><b>{activeRide.dropoffAddress || `${activeRide.dropoffLatitude}, ${activeRide.dropoffLongitude}`}</b></div></div></div>
            {activeRide.status === 'ACCEPTED' && <button className="btn btn-primary" type="button" disabled={busy === 'arrived'} onClick={markArrived}>{busy === 'arrived' ? <Spinner /> : <MapPin size={16} />} Mark arrived · generate OTP</button>}
            {activeRide.status === 'ARRIVED' && <div className="otp-workflow">{demoOtp ? <div className="otp-box"><div><span className="otp-caption">SHARE WITH RIDER</span><span className="otp-code">{demoOtp}</span></div><span className="badge badge-amber">Demo OTP</span></div> : <p className="field-hint">If you refreshed the page after arrival, request the rider to share their OTP.</p>}
              <form className="otp-form" onSubmit={startRide}><label className="field"><span className="field-label">Rider OTP</span><input className="input mono otp-input" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otpInput} onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" required /></label><button className="btn btn-dark" type="submit" disabled={busy === 'start' || otpInput.length !== 6}>{busy === 'start' ? <Spinner /> : <Check size={16} />} Start ride</button></form></div>}
            {activeRide.status === 'IN_PROGRESS' && <div className="complete-panel"><div><b>Ride in progress</b><small>Complete the trip to record the rider fare and captain earnings.</small></div><label className="field"><span className="field-label">Final fare <span className="optional">Optional</span></span><input className="input" type="number" min="0" max="99999999.99" step="0.01" placeholder={activeRide.estimatedFare} value={finalFare} onChange={(e) => setFinalFare(e.target.value)} /></label><button className="btn btn-success" type="button" disabled={busy === 'complete'} onClick={completeRide}>{busy === 'complete' ? <Spinner /> : <Check size={16} />} Complete ride</button></div>}
          </section> : <section className="card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Navigation size={17} /></span>Nearby ride offers</h2><p className="card-subtitle">Offers refresh automatically every 5 seconds.</p></div><button className="btn btn-secondary btn-sm" type="button" onClick={() => loadData(true)}><RefreshCw size={14} /> Refresh</button></div>
            {!online && <div className="inline-warning"><Power size={16} /> Go online to receive nearby rider requests.</div>}
            {loading && offers.length === 0 ? <LoadingBlock label="Checking dispatch offers…" /> : offers.length === 0 ? <EmptyState icon={Bike} title="No offers right now" description={online ? 'Stay online. New nearby ride requests will appear here.' : 'When you go online, nearby offers will appear here.'} /> : <div className="offer-list">{offers.map((offer) => <article className="offer-card" key={offer.rideId}><div className="offer-top"><div><span className="offer-tag">NEW REQUEST</span><h3>Ride #{offer.rideId}</h3></div><div className="offer-expiry"><Clock3 size={14} /> Until {formatDateTime(offer.expiresAt)}</div></div><div className="offer-stops"><div><span className="pickup-marker" /><p>{offer.pickupAddress || 'Pickup coordinates shared after opening ride'}</p></div><div><span className="drop-marker" /><p>{offer.dropoffAddress || 'Destination coordinates shared after opening ride'}</p></div></div><div className="btn-row"><button className="btn btn-success" type="button" disabled={Boolean(busy)} onClick={() => offerAction(offer, 'accept')}>{busy === `accept-${offer.rideId}` ? <Spinner /> : <Check size={16} />} Accept ride</button><button className="btn btn-secondary" type="button" disabled={Boolean(busy)} onClick={() => offerAction(offer, 'reject')}>{busy === `reject-${offer.rideId}` ? <Spinner /> : <X size={16} />} Decline</button></div></article>)}</div>}
          </section>}

          <section className="card"><div className="card-header"><div><h2 className="card-title">Recent trips</h2><p className="card-subtitle">Trips assigned to your captain account.</p></div><span className="badge badge-neutral">{rides.length}</span></div>
            {rides.length === 0 ? <EmptyState icon={Bike} title="No trips yet" description="Accepted and completed rides will show here." /> : <div className="table-wrap"><table className="table"><thead><tr><th>Ride</th><th>Status</th><th>Fare</th><th>Completed</th></tr></thead><tbody>{rides.slice(0, 10).map((ride) => <tr key={ride.id}><td className="mono">#{ride.id}</td><td><StatusBadge status={ride.status} /></td><td>{formatCurrency(ride.finalFare ?? ride.estimatedFare)}</td><td>{formatDateTime(ride.createdAt)}</td></tr>)}</tbody></table></div>}
          </section>
        </div>
        <aside className="captain-side stack-lg"><section className="earnings-card"><span className="earnings-icon"><Wallet size={18} /></span><span className="earnings-label">TOTAL EARNINGS</span><b>{earnings ? formatCurrency(earnings.totalEarnings) : '—'}</b><small>Captain share from completed rides</small><div className="earnings-bottom"><span className="pulse-dot" /> Ledger synced from backend</div></section><div className="demo-disclaimer"><ShieldAlert size={16} /><span>Captain logins do not create authenticated tokens. Use this interface for the supervised project demo only.</span></div></aside>
      </div>
    </div>
  );
}
