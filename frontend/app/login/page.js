'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../components/auth-provider';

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
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [destination, setDestination] = useState('');

  useEffect(() => {
    const requested = safeNext(new URLSearchParams(window.location.search).get('next'));
    setDestination(requested);
  }, []);

  useEffect(() => {
    if (!loading && token && user) {
      const target = destination && canAccess(user, destination) ? destination : defaultWorkspace(user);
      router.replace(target);
    }
  }, [loading, token, user, destination, router]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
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
          <p className="eyebrow">WELCOME TO BLOODLINK</p>
          <h2>Sign in to continue</h2>
          <p className="muted">{destination ? 'You will continue to your selected workspace after your access is verified.' : 'Your account determines which workspaces are available.'}</p>
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit} className="form-stack">
            <label className="field"><span>Email or phone</span><input required value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" /></label>
            <label className="field"><span>Password</span><input required type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label>
            <button className="primary-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="switch-mode">New to BloodLink? <a href="/donor">Create a public account</a></p>
          <p className="switch-mode"><a href="/">← Back to BloodLink home</a></p>
        </div>
        <p className="legal-note">Workspace access is determined by your active account memberships and assigned permissions.</p>
      </section>
    </main>
  );
}
