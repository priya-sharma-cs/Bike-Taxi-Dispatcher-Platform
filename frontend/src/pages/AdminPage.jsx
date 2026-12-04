import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Bike, Check, Clock3, LayoutDashboard, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';
import AlertBanner from '../components/AlertBanner';
import EmptyState from '../components/EmptyState';
import { LoadingBlock, Spinner } from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import { useSession } from '../context/SessionContext';
import { adminApi } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'captains', label: 'Captain applications', icon: Bike },
  { id: 'riders', label: 'Riders', icon: Users },
  { id: 'rides', label: 'Ride monitor', icon: Activity },
];

export default function AdminPage() {
  const { adminKey, setAdminKey } = useSession();
  const [keyInput, setKeyInput] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [pending, setPending] = useState([]);
  const [captains, setCaptains] = useState([]);
  const [riders, setRiders] = useState([]);
  const [rides, setRides] = useState([]);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);

  const loadData = useCallback(async (quiet = false) => {
    if (!adminKey) return;
    if (!quiet) setLoading(true);
    try {
      const [stats, applications, captainList, riderList, rideList] = await Promise.all([
        adminApi.getDashboard(adminKey), adminApi.getPendingCaptains(adminKey),
        adminApi.getAllCaptains(adminKey), adminApi.getAllRiders(adminKey), adminApi.getAllRides(adminKey),
      ]);
      setDashboard(stats);
      setPending(Array.isArray(applications) ? applications : []);
      setCaptains(Array.isArray(captainList) ? captainList : []);
      setRiders(Array.isArray(riderList) ? riderList : []);
      setRides(Array.isArray(rideList) ? rideList : []);
      setNotice(null);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { if (!quiet) setLoading(false); }
  }, [adminKey]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    if (!adminKey) return undefined;
    const timer = window.setInterval(() => loadData(true), 15000);
    return () => window.clearInterval(timer);
  }, [adminKey, loadData]);

  const activeRides = useMemo(() => rides.filter((ride) => ['SEARCHING', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS'].includes(ride.status)), [rides]);

  async function connect(event) {
    event.preventDefault();
    const key = keyInput.trim();
    if (!key) return setNotice({ type: 'error', message: 'Enter the admin API key configured for the backend.' });
    setAdminKey(key);
    setLoading(true);
    try {
      const stats = await adminApi.getDashboard(key);
      setDashboard(stats);
      setNotice({ type: 'success', message: 'Admin key accepted. Dashboard data loaded from the backend.' });
    } catch (error) {
      setAdminKey('');
      setNotice({ type: 'error', message: error.message });
    } finally { setLoading(false); }
  }

  async function reviewCaptain(captainId, decision) {
    setBusy(`${decision}-${captainId}`);
    try {
      if (decision === 'approve') await adminApi.approveCaptain(captainId, adminKey);
      else await adminApi.rejectCaptain(captainId, adminKey);
      setNotice({ type: 'success', message: `Captain #${captainId} ${decision === 'approve' ? 'approved' : 'rejected'}.` });
      await loadData(true);
    } catch (error) { setNotice({ type: 'error', message: error.message }); }
    finally { setBusy(''); }
  }

  if (!adminKey) {
    return <div className="auth-layout admin-auth-layout"><div className="auth-intro admin-intro"><p className="eyebrow">DISPATCH CONTROL</p><h1>Keep every<br />ride in view.</h1><p>Review captain applications and monitor riders, captains and trips from one dashboard.</p><div className="auth-note"><ShieldCheck size={17} /> Admin access uses the backend's X-Admin-Key header.</div></div>
      <section className="auth-card"><div className="auth-heading"><span className="auth-icon admin-auth-icon"><ShieldCheck size={19} /></span><div><p className="eyebrow">ADMIN CONSOLE</p><h2>Connect to dashboard</h2></div></div>
        {notice && <AlertBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}
        <form className="stack-md auth-form" onSubmit={connect}><label className="field"><span className="field-label">Admin API key</span><input className="input" type="password" autoComplete="current-password" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="Enter the key from ADMIN_API_KEY" required /></label><p className="field-hint">The key is stored only in this browser tab's session storage.</p><button className="btn btn-dark auth-submit" disabled={loading} type="submit">{loading ? <Spinner /> : <ShieldCheck size={17} />}{loading ? 'Connecting…' : 'Open admin dashboard'}</button></form>
      </section></div>;
  }

  return (
    <div className="portal-page admin-page">
      <div className="portal-header"><div><p className="eyebrow">DISPATCH CONTROL</p><h1 className="portal-title">Admin dashboard</h1><div className="portal-meta">Live project data <span className="meta-dot" /><span className="live-label"><span className="live-dot" /> AUTO REFRESH · 15 SEC</span></div></div>
        <div className="header-actions"><button className="btn btn-secondary btn-sm" type="button" onClick={() => loadData()}><RefreshCw size={15} /> Refresh now</button><button className="btn btn-secondary btn-sm" type="button" onClick={() => { setAdminKey(''); setKeyInput(''); setDashboard(null); }}>Sign out</button></div>
      </div>
      {notice && <AlertBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}
      <nav className="admin-tabs" aria-label="Admin sections">{TABS.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`admin-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}><Icon size={16} />{label}{id === 'captains' && pending.length > 0 && <span className="tab-count">{pending.length}</span>}</button>)}</nav>

      {loading && !dashboard ? <LoadingBlock label="Loading dashboard from backend…" /> : <>
        {tab === 'overview' && <div className="stack-lg">
          <div className="grid-stats admin-stats">
            <div className="stat-card stat-accent-blue"><div className="stat-label"><Users size={14} /> Total riders</div><div className="stat-value">{dashboard?.totalRiders ?? '—'}</div><div className="stat-note">Registered accounts</div></div>
            <div className="stat-card stat-accent-amber"><div className="stat-label"><Bike size={14} /> Total captains</div><div className="stat-value">{dashboard?.totalCaptains ?? '—'}</div><div className="stat-note">{dashboard?.pendingCaptains ?? 0} awaiting approval</div></div>
            <div className="stat-card stat-accent-green"><div className="stat-label"><Activity size={14} /> Active rides</div><div className="stat-value">{dashboard?.activeRides ?? '—'}</div><div className="stat-note">Searching, assigned or in progress</div></div>
            <div className="stat-card"><div className="stat-label"><Check size={14} /> Completed rides</div><div className="stat-value">{dashboard?.completedRides ?? '—'}</div><div className="stat-note">Of {dashboard?.totalRides ?? '—'} total rides</div></div>
          </div>
          <div className="admin-overview-grid">
            <section className="card"><div className="card-header"><div><h2 className="card-title">Captain approvals</h2><p className="card-subtitle">Review new applications before they can receive offers.</p></div><button className="text-button" onClick={() => setTab('captains')} type="button">View all <span>→</span></button></div>
              {pending.length === 0 ? <EmptyState icon={Check} title="All caught up" description="There are no pending captain applications." /> : <div className="compact-list">{pending.slice(0, 4).map((person) => <div className="compact-row" key={person.id}><div className="person-avatar">{person.fullName?.slice(0, 1)}</div><div className="compact-main"><b>{person.fullName}</b><small>{person.email}</small></div><span className="badge badge-amber">Pending</span></div>)}</div>}
            </section>
            <section className="admin-dark-card"><span className="admin-dark-icon"><Activity size={19} /></span><p className="eyebrow">RIDE MONITOR</p><h3>{activeRides.length} active {activeRides.length === 1 ? 'ride' : 'rides'}</h3><p>Watch requested trips through captain assignment, arrival and completion.</p><button type="button" className="admin-dark-link" onClick={() => setTab('rides')}>Open ride monitor <span>→</span></button><div className="admin-dark-orbit" /></section>
          </div>
        </div>}

        {tab === 'captains' && <div className="stack-lg">
          <section className="card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon amber-icon"><Clock3 size={17} /></span>Pending applications</h2><p className="card-subtitle">Approve or reject applicants. Decisions are saved by the backend.</p></div><span className="badge badge-amber">{pending.length} pending</span></div>
            {pending.length === 0 ? <EmptyState icon={Check} title="No pending applications" description="New captain registrations will appear here." /> : <div className="application-grid">{pending.map((person) => <article className="application-card" key={person.id}><div className="application-avatar"><Bike size={19} /></div><div className="application-person"><h3>{person.fullName}</h3><p>{person.email}</p><small>Captain ID #{person.id}</small></div><div className="application-actions"><button className="btn btn-success btn-sm" type="button" disabled={Boolean(busy)} onClick={() => reviewCaptain(person.id, 'approve')}>{busy === `approve-${person.id}` ? <Spinner /> : <Check size={15} />} Approve</button><button className="btn btn-danger-outline btn-sm" type="button" disabled={Boolean(busy)} onClick={() => reviewCaptain(person.id, 'reject')}>{busy === `reject-${person.id}` ? <Spinner /> : <X size={15} />} Reject</button></div></article>)}</div>}
          </section>
          <section className="card"><div className="card-header"><div><h2 className="card-title">All captains</h2><p className="card-subtitle">Approval status for every captain account.</p></div><span className="badge badge-neutral">{captains.length} total</span></div>
            {captains.length === 0 ? <EmptyState icon={Bike} title="No captain accounts" description="Captain registrations will appear here." /> : <div className="table-wrap"><table className="table"><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Status</th></tr></thead><tbody>{captains.map((person) => <tr key={person.id}><td className="mono">#{person.id}</td><td>{person.fullName}</td><td>{person.email}</td><td><StatusBadge status={person.status} type="captain" /></td></tr>)}</tbody></table></div>}
          </section>
        </div>}

        {tab === 'riders' && <section className="card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon blue-icon"><Users size={17} /></span>Rider accounts</h2><p className="card-subtitle">Registered riders returned by the admin API.</p></div><span className="badge badge-neutral">{riders.length} riders</span></div>
          {riders.length === 0 ? <EmptyState icon={Users} title="No rider accounts" description="Rider registrations will appear here." /> : <div className="table-wrap"><table className="table"><thead><tr><th>Rider ID</th><th>Name</th><th>Email</th><th>Status</th></tr></thead><tbody>{riders.map((person) => <tr key={person.id}><td className="mono">#{person.id}</td><td>{person.fullName}</td><td>{person.email}</td><td><span className="badge badge-emerald">{person.status}</span></td></tr>)}</tbody></table></div>}
        </section>}

        {tab === 'rides' && <section className="card"><div className="card-header"><div><h2 className="card-title"><span className="section-icon green-icon"><Activity size={17} /></span>Ride monitor</h2><p className="card-subtitle">All rides from dispatch, refreshed automatically.</p></div><span className="badge badge-sky">{activeRides.length} active</span></div>
          {rides.length === 0 ? <EmptyState icon={Activity} title="No rides yet" description="Ride requests will appear here once a rider books." /> : <div className="table-wrap"><table className="table"><thead><tr><th>Ride</th><th>Rider</th><th>Captain</th><th>Status</th><th>Fare</th><th>Requested</th></tr></thead><tbody>{rides.map((ride) => <tr key={ride.id}><td className="mono">#{ride.id}</td><td>#{ride.riderId}</td><td>{ride.captainId ? `#${ride.captainId}` : '—'}</td><td><StatusBadge status={ride.status} /></td><td>{formatCurrency(ride.finalFare ?? ride.estimatedFare)}</td><td>{formatDateTime(ride.createdAt)}</td></tr>)}</tbody></table></div>}
        </section>}
      </>}
      <div className="admin-security-note"><ShieldCheck size={15} /> Admin API key is held in session storage and sent only in the <code>X-Admin-Key</code> header.</div>
    </div>
  );
}
