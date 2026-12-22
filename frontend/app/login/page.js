'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../components/auth-provider';

const API = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

function defaultWorkspace(user) {
  if (user?.platformRoles?.length) return '/owner';
  const organizations = user?.organizations || [];
  if (organizations.some(item => item.organizationType === 'BLOOD_BANK')) return '/blood_bank';
  if (organizations.some(item => item.organizationType === 'HOSPITAL')) return '/hospital';
  return '/donor';
}

function canAccess(user, path) {
  if (path === '/owner') return !!user?.platformRoles?.length;
  if (path === '/blood_bank') return (user?.organizations || []).some(item => item.organizationType === 'BLOOD_BANK');
  if (path === '/hospital') return (user?.organizations || []).some(item => item.organizationType === 'HOSPITAL');
  return path === '/donor' || path === '/requests';
}

function safeNext(value) {
  return ['/donor', '/hospital', '/blood_bank', '/owner', '/requests'].includes(value) ? value : '';
}

export default function LoginPage() {
  const { token, user, loading, signIn } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneE164, setPhoneE164] = useState('');
  const [notice, setNotice] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [destination, setDestination] = useState('');
  const [destinationReady, setDestinationReady] = useState(false);

  useEffect(() => {
    const requested = safeNext(new URLSearchParams(window.location.search).get('next'));
    setDestination(requested);
    setDestinationReady(true);
  }, []);

  useEffect(() => {
    if (destinationReady && !loading && token && user) {
      const target = destination && canAccess(user, destination) ? destination : defaultWorkspace(user);
      router.replace(target);
    }
  }, [destinationReady, loading, token, user, destination, router]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'register') {
        const response = await fetch(`${API}/auth/register`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName, email: email || undefined, phoneE164: phoneE164 || undefined, password }) });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error?.message || 'Unable to create account.');
        setMode('login');
        setNotice('Account created. It is pending verification and cannot sign in until an authorized verification process activates it.');
        return;
      }
      await signIn(identifier.trim(), password);
      // AuthProvider updates the identity; the effect above performs the role-aware redirect.
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  if (loading || (token && user)) return <main className="loading">Preparing your BloodLink workspace…</main>;

  return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="brand"><span className="brand-mark">✚</span> BloodLink</div>
        <div className="story-copy">
          <p className="eyebrow">CONNECTED CARE NETWORK</p>
          <h1>One secure sign-in. The right workspace.</h1>
          <p>Sign in with your registered email or phone. BloodLink will open the workspace you selected, provided your account has the required access.</p>
        </div>
        <div className="story-foot"><span>Donors</span><span>Hospitals</span><span>Blood banks</span></div>
      </section>
      <section className="auth-panel">
        <div className="mobile-brand brand"><span className="brand-mark">✚</span> BloodLink</div>
        <div className="auth-card">
          <p className="eyebrow">{mode === 'login' ? 'WELCOME TO BLOODLINK' : 'JOIN THE NETWORK'}</p>
          <h2>{mode === 'login' ? 'Sign in to continue' : 'Create your account'}</h2>
          <p className="muted">{mode === 'login' ? (destination ? 'You will continue to your selected workspace after your access is verified.' : 'Your account determines which workspaces are available.') : 'Create a public account to begin your donor journey.'}</p>
          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}
          <form onSubmit={submit} className="form-stack">
            {mode === 'register' ? <>
              <label className="field"><span>Full name</span><input required value={fullName} onChange={event => setFullName(event.target.value)} autoComplete="name" /></label>
              <label className="field"><span>Email address</span><input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" /></label>
              <label className="field"><span>Phone (E.164)</span><input placeholder="+919876543210" value={phoneE164} onChange={event => setPhoneE164(event.target.value)} /></label>
            </> : <label className="field"><span>Email or phone</span><input required value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" /></label>}
            <label className="field"><span>Password</span><input required type="password" minLength={12} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,128}" value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>
          <p className="switch-mode">{mode === 'login' ? 'New to BloodLink?' : 'Already registered?'} <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
          <p className="switch-mode"><a href="/">← Back to BloodLink home</a></p>
        </div>
        <p className="legal-note">Workspace access is determined by your active account memberships and assigned permissions.</p>
      </section>
    </main>
  );
}
