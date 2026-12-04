import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, Bike, CircleCheck, Gauge, MapPin, ShieldCheck, UserRound } from 'lucide-react';

const portals = [
  { to: '/rider', icon: UserRound, name: 'Book a ride', text: 'Choose a route, preview your fare and follow every trip update.', tone: 'amber' },
  { to: '/captain', icon: Bike, name: 'Ride as a captain', text: 'Manage availability, respond to offers and complete trips.', tone: 'green' },
  { to: '/admin', icon: ShieldCheck, name: 'Dispatch control', text: 'Review captain applications and monitor platform activity.', tone: 'blue' },
];

export default function HomePage({ health, onRefreshHealth }) {
  return (
    <div className="home-page">
      <section className="hero hero-new">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="hero-kicker-dot" /> BIKE TAXI · BENGALURU</div>
          <h1>Your city,<br /><span>within reach.</span></h1>
          <p>Plan a bike taxi ride in a few simple steps. Preview a backend-calculated fare, request a captain and follow your trip from pickup to drop-off.</p>
          <div className="hero-actions">
            <Link to="/rider" className="btn btn-primary btn-lg">Book a ride <ArrowRight size={17} /></Link>
            <a href="#portals" className="hero-text-link">Explore the platform <ArrowDownRight size={16} /></a>
          </div>
          <div className="hero-proof"><CircleCheck size={16} /> Fare estimates from the API <span /> <MapPin size={16} /> Live ride status</div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-map-label"><span>SWIFTRIDE</span><span>BENGALURU</span></div>
          <div className="hero-route route-one" /><div className="hero-route route-two" />
          <div className="hero-orbit orbit-a" /><div className="hero-orbit orbit-b" />
          <div className="hero-pin pin-a"><span><MapPin size={16} /></span><i /></div>
          <div className="hero-pin pin-b"><span><Bike size={20} /></span><i /></div>
          <div className="hero-floating-card"><div className="mini-avatar"><Bike size={15} /></div><div><b>Made for city rides</b><small>Plan, match and move</small></div></div>
          <div className="hero-floating-metric"><Gauge size={17} /><div><small>Know your fare</small><b>Before you book</b></div></div>
          <div className="visual-caption">PICKUP <span>·</span> CAPTAIN <span>·</span> DESTINATION</div>
        </div>
      </section>

      <section className="service-strip">
        <div><span className="service-icon"><MapPin size={18} /></span><div><b>Set your route</b><small>Choose pickup and destination</small></div></div>
        <div><span className="service-icon"><Gauge size={18} /></span><div><b>See the fare first</b><small>Get an estimate before booking</small></div></div>
        <div><span className="service-icon"><Bike size={18} /></span><div><b>Follow your ride</b><small>See dispatch status as it changes</small></div></div>
      </section>

      <section className="portal-section" id="portals">
        <div className="section-heading"><div><p className="eyebrow">YOUR WAY IN</p><h2>Choose your portal</h2></div><span>Three roles, one dispatch system</span></div>
        <div className="portal-cards">
          {portals.map(({ to, icon: Icon, name, text, tone }, index) => (
            <Link to={to} className={`portal-card portal-${tone}`} key={to}>
              <div className="portal-card-top"><span className="portal-icon"><Icon size={20} /></span><span className="portal-index">0{index + 1}</span></div>
              <h3>{name}</h3><p>{text}</p><span className="portal-link">Open portal <ArrowRight size={15} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className={`connection-banner ${health.loading ? 'is-checking' : health.data?.status === 'UP' ? 'is-up' : 'is-down'}`}>
        <span className="connection-dot" />
        <div><b>{health.loading ? 'Checking backend connection' : health.data?.status === 'UP' ? 'Backend connected' : 'Backend connection unavailable'}</b>
          <small>{health.loading ? 'Contacting Spring Boot…' : health.data?.status === 'UP' ? `Spring Boot API is responding · Database ${health.data.database || 'unknown'}` : health.error || 'Start the backend and try again.'}</small></div>
        <button className="btn btn-secondary btn-sm" type="button" onClick={onRefreshHealth}>Check again</button>
      </section>
    </div>
  );
}
