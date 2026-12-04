import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bike, Check, CircleDollarSign, Clock3, MapPin, Navigation, Power, RefreshCw, ShieldAlert, Signal, Wallet, X } from 'lucide-react';
import AlertBanner from '../components/AlertBanner';
import AuthPanel from '../components/AuthPanel';
import EmptyState from '../components/EmptyState';
import { CaptainLocationPicker } from '../components/LocationPicker';
import { LoadingBlock, Spinner } from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { captainApi } from '../services/api';
import { subscribeToCaptainOffers } from '../services/ws';
import { formatCurrency, formatDateTime, isActiveRideStatus } from '../utils/formatters';

const ACTIVE_CAPTAIN_STATUSES = ['ACCEPTED', 'ARRIVED', 'IN_PROGRESS'];

export default function CaptainPage() {
  const { captain, setCaptain, captainMeta, updateCaptainMeta } = useSession();
  const [offers, setOffers] = useState([]);
  const [rides, setRides] = useState([]);
  const [earnings, setEarnings] = useState(null);
  const [liveRide, setLiveRide] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [finalFare, setFinalFare] = useState('');
  const [captainLocation, setCaptainLocation] = useState(null);
  const [offerConnection, setOfferConnection] = useState('DISCONNECTED');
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
  const hasSavedLocation = Boolean(captainLocation?.address?.trim()
    && Number.isFinite(Number(captainLocation.latitude))
    && Number.isFinite(Number(captainLocation.longitude)));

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
    let mounted = true;
    captainApi.getLocation(captain.id)
      .then((saved) => {
        if (!mounted) return;
        const selected = saved.latitude === null || saved.latitude === undefined ? null : {
          latitude: Number(saved.latitude),
          longitude: Number(saved.longitude),
          address: saved.address || '',
        };
        setCaptainLocation(selected);
        updateCaptainMeta({
          online: saved.online,
          latitude: selected?.latitude ?? null,
          longitude: selected?.longitude ?? null,
          address: selected?.address ?? null,
        });
      })
      .catch((error) => { if (mounted) setNotice({ type: 'error', message: error.message }); });
    return () => { mounted = false; };
  }, [captain?.id, updateCaptainMeta]);

  useEffect(() => {
    if (!captain?.id || approved) return undefined;
    const refreshApproval = async () => {
      try {
        const profile = await captainApi.getProfile(captain.id);
        if (profile.status !== captain.status) {
          setCaptain(profile);
          setNotice({ type: 'success', message: `Captain account status updated: ${profile.status}.` });
        }
      } catch { /* Keep the existing status; the next poll retries. */ }
    };
    const timer = window.setInterval(refreshApproval, 5000);
    return () => window.clearInterval(timer);
  }, [captain?.id, captain?.status, approved, setCaptain]);

  useEffect(() => {
    if (!captain?.id) return undefined;
    const timer = window.setInterval(() => loadData(true), 5000);
    return () => window.clearInterval(timer);
  }, [captain?.id, loadData]);

  useEffect(() => {
    if (!captain?.id || !approved) return undefined;
    return subscribeToCaptainOffers(captain.id, {
      onOffer: (offer) => {
        setOffers((current) => [offer, ...current.filter((item) => item.rideId !== offer.rideId)]);
        setNotice({ type: 'info', message: `New nearby request: ride #${offer.rideId}.` });
        loadData(true);
      },
      onStatusChange: setOfferConnection,
    });
  }, [captain?.id, approved, loadData]);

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
    if (!captainLocation || !hasSavedLocation) {
      setNotice({ type: 'error', message: 'Search for a place or click the map, then enter its readable address.' });
      return;
    }
    setBusy('location');
    try {
      const saved = await captainApi.updateLocation(captain.id, captainLocation);
      const selected = { latitude: Number(saved.latitude), longitude: Number(saved.longitude), address: saved.address };
      setCaptainLocation(selected);
      updateCaptainMeta({ latitude: selected.latitude, longitude: selected.longitude, address: selected.address, online: saved.online });
      setNotice({ type: 'success', message: `Operating location saved: ${selected.address}.` });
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
      setNotice({ type: 'success', message: 'Arrival recorded. The rider can view the ride-start code in their signed-in ride details. No SMS is sent.' });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function reissueOtp() {
    if (!activeRide) return;
    setBusy('reissue');
    try {
      const updated = await captainApi.reissueStartOtp(activeRide.id, captain.id);
      setLiveRide(updated);
      setOtpInput('');
      setNotice({ type: 'success', message: 'A new ride-start code is ready for the rider. The previous code is invalid.' });
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  async function startRide(event) {
    event.preventDefault();
    if (!activeRide || !/^\d{8}$/.test(otpInput)) return setNotice({ type: 'error', message: 'Enter the eight-digit rider ride-start code.' });
    setBusy('start');
    try {
      const updated = await captainApi.startRide(activeRide.id, captain.id, otpInput);
      setLiveRide(updated);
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
        <div className="header-actions"><button className={`toggle-switch ${online ? 'online' : ''}`} type="button" disabled={!approved || busy === 'availability' || (!online && !hasSavedLocation)} onClick={toggleAvailability}><span className="toggle-dot" />{busy === 'availability' ? 'Updating…' : online ? 'Online' : 'Go online'}<Power size={15} /></button><button className="btn btn-secondary btn-sm" type="button" onClick={() => loadData()}><RefreshCw size={15} /> Refresh</button><button className="btn btn-secondary btn-sm" type="button" onClick={() => { setCaptain(null); setLiveRide(null); }}>Sign out</button></div>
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
          <section className="card location-card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon blue-icon"><MapPin size={17} /></span>Operating location</h2><p className="card-subtitle">Choose the Captain’s current operating point. This is manually selected for the demo, not live GPS.</p></div><span className="badge badge-neutral">MANUAL · NOT GPS</span></div>
            <CaptainLocationPicker location={captainLocation} onChange={setCaptainLocation} />
            <div className="location-control-row"><div className="location-coord"><span className="field-label">Saved location</span><code>{hasSavedLocation ? captainLocation.address : 'Select a map point or search result'}</code></div>
              <button className="btn btn-secondary" type="button" disabled={!approved || !hasSavedLocation || busy === 'location'} onClick={sendLocation}>{busy === 'location' ? <Spinner /> : <MapPin size={16} />} Save operating location</button></div>
            {!approved && <p className="field-hint">After admin approval, save this location before going online.</p>}
            {approved && !hasSavedLocation && <p className="field-hint">A saved location with a readable address is required before you can go online.</p>}
          </section>

          {activeRide ? <section className="card active-trip-card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Bike size={17} /></span>Your active trip</h2><p className="card-subtitle">Ride #{activeRide.id} · {activeRide.estimatedDistanceKm ? `${Number(activeRide.estimatedDistanceKm).toFixed(2)} km · ` : ''}Fare estimate {formatCurrency(activeRide.estimatedFare)}</p></div><StatusBadge status={activeRide.status} /></div>
            <div className="trip-route-box"><div className="trip-route-line"><span className="pickup-marker" /><i /><span className="drop-marker" /></div><div className="trip-route-text"><div><small>PICKUP</small><b>{activeRide.pickupAddress || `${activeRide.pickupLatitude}, ${activeRide.pickupLongitude}`}</b></div><div><small>DESTINATION</small><b>{activeRide.dropoffAddress || `${activeRide.dropoffLatitude}, ${activeRide.dropoffLongitude}`}</b></div></div></div>
            {activeRide.status === 'ACCEPTED' && <button className="btn btn-primary" type="button" disabled={busy === 'arrived'} onClick={markArrived}>{busy === 'arrived' ? <Spinner /> : <MapPin size={16} />} Mark arrived</button>}
            {activeRide.status === 'ARRIVED' && <div className="otp-workflow"><p className="field-hint">Ask the rider to retrieve the code from their signed-in ride details, then enter it here. No SMS is sent.</p>
              <form className="otp-form" onSubmit={startRide}><label className="field"><span className="field-label">Rider ride-start code</span><input className="input mono otp-input" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} value={otpInput} onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="8-digit code" required /></label><button className="btn btn-dark" type="submit" disabled={busy === 'start' || otpInput.length !== 8}>{busy === 'start' ? <Spinner /> : <Check size={16} />} Start ride</button></form>
              <button className="btn btn-secondary btn-sm" type="button" disabled={busy === 'reissue'} onClick={reissueOtp}>{busy === 'reissue' ? <Spinner /> : <RefreshCw size={14} />} Reissue code</button></div>}
            {activeRide.status === 'IN_PROGRESS' && <div className="complete-panel"><div><b>Ride in progress</b><small>Complete the trip to record the rider fare and captain earnings.</small></div><label className="field"><span className="field-label">Final fare <span className="optional">Optional</span></span><input className="input" type="number" min="0" max="99999999.99" step="0.01" placeholder={activeRide.estimatedFare} value={finalFare} onChange={(e) => setFinalFare(e.target.value)} /></label><button className="btn btn-success" type="button" disabled={busy === 'complete'} onClick={completeRide}>{busy === 'complete' ? <Spinner /> : <Check size={16} />} Complete ride</button></div>}
          </section> : <section className="card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Navigation size={17} /></span>Nearby ride offers</h2><p className="card-subtitle">Instant alerts: {!approved ? 'available after approval' : offerConnection === 'CONNECTED' ? 'connected' : 'reconnecting'} · REST refresh every 5 seconds.</p></div><button className="btn btn-secondary btn-sm" type="button" onClick={() => loadData(true)}><RefreshCw size={14} /> Refresh</button></div>
            {!online && <div className="inline-warning"><Power size={16} /> Go online to receive nearby rider requests.</div>}
          {loading && offers.length === 0 ? <LoadingBlock label="Checking dispatch offers…" /> : offers.length === 0 ? <EmptyState icon={Bike} title="No offers right now" description={online ? 'Stay online. New nearby ride requests will appear here.' : 'When you go online, nearby offers will appear here.'} /> : <div className="offer-list">{offers.map((offer) => <article className="offer-card" key={offer.rideId}>
            <div className="offer-top"><div><span className="offer-tag">NEW REQUEST</span><h3>Ride #{offer.rideId}</h3></div><div className="offer-expiry"><Clock3 size={14} /> Until {formatDateTime(offer.expiresAt)}</div></div>
            <div className="offer-stops"><div><span className="pickup-marker" /><p>{offer.pickupAddress || `${offer.pickupLatitude}, ${offer.pickupLongitude}`}</p></div><div><span className="drop-marker" /><p>{offer.dropoffAddress || `${offer.dropoffLatitude}, ${offer.dropoffLongitude}`}</p></div></div>
            <p className="offer-estimate">{offer.estimatedDistanceKm ? `${Number(offer.estimatedDistanceKm).toFixed(2)} km` : 'Distance unavailable'} · Estimated fare {formatCurrency(offer.estimatedFare)}</p>
            <div className="btn-row"><button className="btn btn-success" type="button" disabled={Boolean(busy)} onClick={() => offerAction(offer, 'accept')}>{busy === `accept-${offer.rideId}` ? <Spinner /> : <Check size={16} />} Accept ride</button><button className="btn btn-secondary" type="button" disabled={Boolean(busy)} onClick={() => offerAction(offer, 'reject')}>{busy === `reject-${offer.rideId}` ? <Spinner /> : <X size={16} />} Decline</button></div>
          </article>)}</div>}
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
