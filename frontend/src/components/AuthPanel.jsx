import { useState } from 'react';
import { ArrowRight, KeyRound, LogIn, UserPlus } from 'lucide-react';
import AlertBanner from './AlertBanner';
import { Spinner } from './LoadingSpinner';
import { captainApi, riderApi } from '../services/api';
import { useSession } from '../context/SessionContext';

const EMPTY_FORM = { fullName: '', email: '', phoneNumber: '', password: '', licenseNumber: '' };

export default function AuthPanel({ role }) {
  const isCaptain = role === 'captain';
  const config = isCaptain
    ? { noun: 'Captain', setSession: 'captain', api: captainApi }
    : { noun: 'Rider', setSession: 'rider', api: riderApi };
  const { setRider, setCaptain } = useSession();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const registering = mode === 'register';

  function update(event) {
    setForm((value) => ({ ...value, [event.target.name]: event.target.value }));
    setError('');
    setMessage('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    const email = form.email.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.');
    if (form.password.length < 8 || form.password.length > 72) return setError('Password must contain 8 to 72 characters.');
    if (registering && !form.fullName.trim()) return setError('Enter your full name.');
    if (registering && isCaptain && !form.licenseNumber.trim()) return setError('Enter your license number.');

    setBusy(true);
    try {
      const payload = registering
        ? {
            fullName: form.fullName.trim(),
            email,
            phoneNumber: form.phoneNumber.trim() || null,
            password: form.password,
            ...(isCaptain ? { licenseNumber: form.licenseNumber.trim() } : {}),
          }
        : { email, password: form.password };
      const account = await config.api[registering ? 'register' : 'login'](payload);
      if (config.setSession === 'rider') setRider(account);
      else setCaptain(account);
      setForm(EMPTY_FORM);
      setMessage(registering && isCaptain
        ? 'Application submitted. Admin approval is needed before you can go online.'
        : registering
          ? 'Account created. You are signed in.'
          : `Welcome back, ${account.fullName}.`);
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card">
      <div className="auth-heading">
        <span className="auth-icon"><KeyRound size={19} /></span>
        <div>
          <p className="eyebrow">{config.noun} access</p>
          <h2>{registering ? 'Create your account' : 'Sign in to continue'}</h2>
        </div>
      </div>
      <div className="auth-tabs" role="tablist" aria-label={`${config.noun} account actions`}>
        <button type="button" role="tab" aria-selected={!registering} className={`auth-tab ${!registering ? 'active' : ''}`}
          onClick={() => { setMode('login'); setError(''); setMessage(''); }}>Sign in</button>
        <button type="button" role="tab" aria-selected={registering} className={`auth-tab ${registering ? 'active' : ''}`}
          onClick={() => { setMode('register'); setError(''); setMessage(''); }}>Register</button>
      </div>
      {error && <AlertBanner type="error" message={error} onClose={() => setError('')} />}
      {message && <AlertBanner type="success" message={message} onClose={() => setMessage('')} />}
      <form className="stack-md auth-form" onSubmit={submit}>
        {registering && <label className="field"><span className="field-label">Full name</span>
          <input className="input" name="fullName" autoComplete="name" maxLength={120} value={form.fullName} onChange={update} required /></label>}
        <label className="field"><span className="field-label">Email address</span>
          <input className="input" type="email" name="email" autoComplete="email" maxLength={150} value={form.email} onChange={update} required /></label>
        {registering && <label className="field"><span className="field-label">Phone <span className="optional">Optional</span></span>
          <input className="input" name="phoneNumber" autoComplete="tel" maxLength={30} value={form.phoneNumber} onChange={update} /></label>}
        {registering && isCaptain && <label className="field"><span className="field-label">License number</span>
          <input className="input" name="licenseNumber" maxLength={60} value={form.licenseNumber} onChange={update} required /></label>}
        <label className="field"><span className="field-label">Password</span>
          <input className="input" type="password" name="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={8} maxLength={72} value={form.password} onChange={update} required />
          {registering && <span className="field-hint">Use 8–72 characters.</span>}</label>
        <button className="btn btn-primary auth-submit" disabled={busy} type="submit">
          {busy ? <Spinner /> : registering ? <UserPlus size={17} /> : <LogIn size={17} />}
          {busy ? 'Please wait…' : registering ? `Create ${config.noun.toLowerCase()} account` : `Sign in as ${config.noun.toLowerCase()}`}
          {!busy && <ArrowRight size={16} />}
        </button>
      </form>
      <p className="auth-security-note">{isCaptain
        ? 'Captain dispatch controls still use the supervised demo account flow.'
        : 'Rider sign-in issues a short-lived session used to protect your ride-start code.'}</p>
    </section>
  );
}
