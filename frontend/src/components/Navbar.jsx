import { NavLink } from 'react-router-dom';
import { Bike, User, ShieldCheck, Compass, RefreshCw } from 'lucide-react';
import { useSession } from '../context/SessionContext';

export default function Navbar({ health, onRefreshHealth }) {
  const { rider, captain, adminKey } = useSession();

  const healthState = health.loading
    ? 'checking'
    : health.data?.status === 'UP'
      ? 'up'
      : 'down';

  const healthLabel = health.loading
    ? 'Checking API...'
    : health.data?.status === 'UP'
      ? `API UP · DB ${health.data.database}`
      : 'Backend Offline';

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <Bike size={20} strokeWidth={2.4} />
          </span>
          <span>
            SwiftRide
            <span className="brand-sub">Bike Taxi Dispatch</span>
          </span>
        </NavLink>

        <nav className="nav-links" aria-label="Portal Navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Compass size={16} />
            Overview
          </NavLink>
          <NavLink
            to="/rider"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <User size={16} />
            Rider
            {rider && <span className="badge badge-amber">#{rider.id}</span>}
          </NavLink>
          <NavLink
            to="/captain"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Bike size={16} />
            Captain
            {captain && <span className="badge badge-sky">#{captain.id}</span>}
          </NavLink>
          <NavLink
            to="/admin"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <ShieldCheck size={16} />
            Admin
            {adminKey && <span className="badge badge-emerald">Key</span>}
          </NavLink>
        </nav>

        <button
          type="button"
          className="health-pill"
          onClick={onRefreshHealth}
          title="Click to re-check /api/health"
          aria-label={`Backend status: ${healthLabel}. Activate to refresh.`}
        >
          <span className={`health-dot ${healthState}`} />
          <span aria-live="polite">{healthLabel}</span>
          <RefreshCw size={12} />
        </button>
      </div>
    </header>
  );
}
