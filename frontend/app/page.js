'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../components/auth-provider';

const API = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

async function request(path, { token, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || payload?.message || `Request failed (${response.status})`);
  return payload?.data ?? payload;
}

function Field({ label, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>;
}

export default function Home() {
  const { token, user, loading, signIn, signOut } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', email: '', phoneE164: '', identifier: '', password: '' });
  const [tab, setTab] = useState('overview');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [donor, setDonor] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [slots, setSlots] = useState([]);
  const [branches, setBranches] = useState([]);
  const [profile, setProfile] = useState({ dateOfBirth: '', sexOrGender: '', bloodGroup: '', preferredContactMethod: 'EMAIL' });
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [busy, setBusy] = useState(false);

  const initials = useMemo(() => (user?.fullName || user?.email || 'U').slice(0, 1).toUpperCase(), [user]);

  async function loadBranches() {
    if (!token) return;
    try {
      const data = await request('/appointments/branches', { token });
      setBranches(Array.isArray(data) ? data : []);
    } catch (e) { setError(e.message); }
  }

  async function loadWorkspace() {
    if (!token) return;
    setError('');
    try {
      const [d, a] = await Promise.all([
        request('/donors/me', { token }).catch(() => null),
        request('/appointments/me', { token }).catch(() => [])
      ]);
      setDonor(d);
      setAppointments(Array.isArray(a) ? a : []);
      if (d) setProfile({
        dateOfBirth: d.dateOfBirth ? String(d.dateOfBirth).slice(0, 10) : '',
        sexOrGender: d.sexOrGender || '',
        bloodGroup: d.bloodGroup || '',
        preferredContactMethod: d.preferredContactMethod || 'EMAIL'
      });
    } catch (e) { setError(e.message); }
  }

  useEffect(() => { loadWorkspace(); loadBranches(); }, [token]);

  async function submitAuth(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (mode === 'register') {
        await request('/auth/register', { method: 'POST', body: {
          fullName: form.fullName, email: form.email || undefined,
          phoneE164: form.phoneE164 || undefined, password: form.password
        }});
        setNotice('Account created. It is pending verification and cannot sign in until an authorized verification process activates it.');
        setMode('login');
      } else {
        await signIn(form.identifier, form.password);
        setNotice('Signed in successfully.');
      }
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function saveDonor(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const body = {
        dateOfBirth: profile.dateOfBirth || undefined,
        sexOrGender: profile.sexOrGender || undefined,
        preferredContactMethod: profile.preferredContactMethod
      };
      if (!donor && profile.bloodGroup) body.bloodGroup = profile.bloodGroup;
      const result = donor
        ? await request('/donors/me', { token, method: 'PATCH', body })
        : await request('/donors/me', { token, method: 'POST', body });
      setDonor(result); setNotice('Donor profile saved. Blood group and eligibility verification remain controlled by authorized workflows.');
      await loadWorkspace();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function findSlots(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if (!selectedBranch) throw new Error('Select a blood bank branch first.');
      const data = await request(`/appointments/slots?branchPublicId=${encodeURIComponent(selectedBranch)}`, { token });
      setSlots(Array.isArray(data) ? data : []);
      if (!data?.length) setNotice('No open appointment slots were returned for this branch.');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function bookSlot(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await request('/appointments/me', { token, method: 'POST', body: { slotPublicId: selectedSlot } });
      setNotice('Appointment booked.'); setSelectedSlot(''); await loadWorkspace();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function cancelAppointment(publicId) {
    setBusy(true); setError(''); setNotice('');
    try { await request(`/appointments/me/${publicId}/cancel`, { token, method: 'PATCH', body: { reason: 'Cancelled by donor' } }); setNotice('Appointment cancelled.'); await loadWorkspace(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (loading) return <main className="loading">Loading BloodLink…</main>;

  if (!token) return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="brand"><span className="brand-mark">✚</span> BloodLink</div>
        <div className="story-copy">
          <p className="eyebrow">CONNECTED CARE NETWORK</p>
          <h1>Every donation can make a difference.</h1>
          <p>One coordinated workspace for donors, blood banks and hospitals—with traceability and responsible access at every step.</p>
        </div>
        <div className="story-foot"><span>Donor-first</span><span>Organization-aware</span><span>Traceable workflows</span></div>
      </section>
      <section className="auth-panel">
        <div className="mobile-brand brand"><span className="brand-mark">✚</span> BloodLink</div>
        <div className="auth-card">
          <p className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'JOIN THE NETWORK'}</p>
          <h2>{mode === 'login' ? 'Sign in to your workspace' : 'Create your account'}</h2>
          <p className="muted">{mode === 'login' ? 'Access your donor or organization workspace.' : 'Create a public account to start your donor journey.'}</p>
          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}
          <form onSubmit={submitAuth} className="form-stack">
            {mode === 'register' && <Field label="Full name" required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} autoComplete="name" />}
            {mode === 'login'
              ? <Field label="Email or phone" required value={form.identifier} onChange={e => setForm({ ...form, identifier: e.target.value })} autoComplete="username" />
              : <>
                  <Field label="Email address" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} autoComplete="email" />
                  <Field label="Phone (E.164)" placeholder="+919876543210" value={form.phoneE164} onChange={e => setForm({ ...form, phoneE164: e.target.value })} />
                </>}
            <Field label="Password" type="password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>
          <p className="switch-mode">{mode === 'login' ? 'New to BloodLink?' : 'Already registered?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
        </div>
        <p className="legal-note">By continuing, you agree to use this platform in accordance with applicable privacy, donor-consent and blood-bank operating policies.</p>
      </section>
    </main>
  );

  const nav = [
    ['overview', 'Overview', '⌂'],
    ['donor', 'Donor profile', '♡'],
    ['appointments', 'Donate blood', '◷'],
    ['organization', 'Organization access', '▦']
  ];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">✚</span> BloodLink</div>
        <div className="workspace-label">PERSONAL WORKSPACE</div>
        <nav>{nav.map(([id, label, icon]) => <button key={id} className={tab === id ? 'nav-item active' : 'nav-item'} onClick={() => setTab(id)}><span>{icon}</span>{label}</button>)}</nav>
        <div className="sidebar-bottom"><div className="security-note"><span>●</span><div><b>Secure session</b><small>Access is permission-scoped</small></div></div><button className="logout-button" onClick={async () => { await signOut(); setDonor(null); }}>Sign out</button></div>
      </aside>
      <section className="main-area">
        <header className="topbar"><div><p className="eyebrow">BLOODLINK / PERSONAL</p><h1>{nav.find(n => n[0] === tab)?.[1]}</h1></div><div className="user-chip"><span className="avatar">{initials}</span><span><b>{user?.fullName || 'Account'}</b><small>{user?.email || 'Authenticated user'}</small></span></div></header>
        <div className="content">
          {error && <div className="alert error">{error}</div>}
          {notice && <div className="alert success">{notice}</div>}
          {tab === 'overview' && <>
            <div className="welcome-card"><div><p className="eyebrow">YOUR BLOODLINK JOURNEY</p><h2>Welcome{user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}.</h2><p>Manage your donor details and appointments from one place.</p></div><div className="welcome-symbol">✚</div></div>
            <div className="metric-grid"><div className="metric-card"><span>Donor profile</span><strong>{donor ? 'Created' : 'Not started'}</strong><small>{donor ? 'Your profile is on file' : 'Create a profile to book a visit'}</small></div><div className="metric-card"><span>Appointments</span><strong>{appointments.length}</strong><small>Upcoming and previous bookings</small></div><div className="metric-card"><span>Account status</span><strong>Active</strong><small>Signed-in account</small></div></div>
            <div className="section-heading"><div><p className="eyebrow">GET STARTED</p><h3>Quick actions</h3></div></div>
            <div className="action-grid"><button className="action-card" onClick={() => setTab('donor')}><span className="action-icon">♡</span><b>{donor ? 'Update donor profile' : 'Create donor profile'}</b><small>Keep your contact and donor information current.</small><em>Open profile →</em></button><button className="action-card" onClick={() => setTab('appointments')}><span className="action-icon">◷</span><b>Donate blood</b><small>Find an available slot and manage your bookings.</small><em>View appointments →</em></button><a className="action-card" href="/requests"><span className="action-icon">+</span><b>Blood request centre</b><small>Submit and track a public or hospital request.</small><em>Open requests →</em></a><a className="action-card" href="/operations"><span className="action-icon">▦</span><b>Branch operations</b><small>Authorized staff can manage lab, inventory and distribution workflows.</small><em>Open operations →</em></a></div>
            <div className="section-heading"><div><p className="eyebrow">YOUR AUTHORIZED WORKSPACES</p><h3>Switch workspace</h3></div></div>
            <div className="action-grid">
              {user?.organizations?.some(o => o.organizationType === 'HOSPITAL') && <a className="action-card" href="/hospital"><span className="action-icon">▦</span><b>Hospital workspace</b><small>Manage hospital requests, departments and delivery tracking.</small><em>Open hospital portal →</em></a>}
              {user?.organizations?.some(o => o.organizationType === 'BLOOD_BANK') && <a className="action-card" href="/operations"><span className="action-icon">✚</span><b>Blood bank workspace</b><small>Manage appointments, laboratory, inventory and distribution.</small><em>Open blood bank portal →</em></a>}
              {user?.platformRoles?.length > 0 && <a className="action-card" href="/platform"><span className="action-icon">⚙</span><b>Platform administration</b><small>Manage the organization network and platform governance.</small><em>Open platform console →</em></a>}
            </div>
            <div className="notice-card"><b>Important</b><p>A self-reported blood group is not a verified result. Donor eligibility, testing and component release are determined only through authorized, approved clinical workflows.</p></div>
          </>}
          {tab === 'donor' && <div className="panel"><div className="panel-heading"><div><p className="eyebrow">DONOR SERVICES</p><h2>{donor ? 'Your donor profile' : 'Create your donor profile'}</h2><p className="muted">Only the fields supported by donor self-service are editable here.</p></div><span className="status-pill">{donor?.donorStatus || 'POTENTIAL'}</span></div><form className="profile-grid" onSubmit={saveDonor}><Field label="Date of birth" type="date" required value={profile.dateOfBirth} onChange={e => setProfile({ ...profile, dateOfBirth: e.target.value })} /><label className="field"><span>Sex / gender (as recorded)</span><select value={profile.sexOrGender} onChange={e => setProfile({ ...profile, sexOrGender: e.target.value })}><option value="">Select</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option><option value="UNDISCLOSED">Prefer not to say</option></select></label><label className="field"><span>{donor ? 'Blood group (read-only)' : 'Self-reported blood group'}</span><select disabled={!!donor} value={profile.bloodGroup} onChange={e => setProfile({ ...profile, bloodGroup: e.target.value })}><option value="">Not provided</option>{['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(v => <option key={v}>{v}</option>)}</select></label><label className="field"><span>Preferred contact</span><select value={profile.preferredContactMethod} onChange={e => setProfile({ ...profile, preferredContactMethod: e.target.value })}><option value="EMAIL">Email</option><option value="SMS">SMS</option><option value="PHONE">Phone</option></select></label><div className="form-actions"><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save donor profile'}</button></div></form><div className="notice-card"><b>Clinical data protection</b><p>Eligibility, deferral status and verified blood group cannot be changed through donor self-service.</p></div></div>}
          {tab === 'appointments' && <><div className="panel"><div className="panel-heading"><div><p className="eyebrow">DONOR SERVICES</p><h2>Find a blood bank and book a visit</h2><p className="muted">Choose a blood bank branch by name and location. The application handles its internal identifier automatically.</p></div></div><form className="inline-form" onSubmit={findSlots}><label className="field"><span>Blood bank and branch</span><select required value={selectedBranch} onChange={e => { setSelectedBranch(e.target.value); setSlots([]); setSelectedSlot(''); }}><option value="">Select a blood bank branch</option>{branches.map(b => <option key={b.branchPublicId} value={b.branchPublicId}>{b.organizationName} — {b.branchName}, {b.city}, {b.stateOrRegion} {b.postalCode || ''}</option>)}</select></label><button className="primary-button" disabled={busy || !selectedBranch}>Find available dates</button></form>{branches.length===0 && <div className="empty-state">No active blood-bank branches are currently listed. Please try again later.</div>}{slots.length > 0 && <form onSubmit={bookSlot} className="slot-list"><label className="field"><span>Available appointment dates and times</span><select required value={selectedSlot} onChange={e => setSelectedSlot(e.target.value)}><option value="">Choose an available time</option>{slots.map(s => <option key={s.publicId} value={s.publicId}>{new Date(s.startsAt).toLocaleString()} · {s.availableCapacity} places available</option>)}</select></label><button className="primary-button" disabled={busy || !selectedSlot}>Book appointment</button></form>}{slots.length===0 && selectedBranch && <p className="muted">Select “Find available dates” to see bookable appointment times for this branch.</p>}</div><div className="panel"><div className="panel-heading"><div><p className="eyebrow">YOUR BOOKINGS</p><h2>Appointment history</h2></div><span className="count-pill">{appointments.length}</span></div>{appointments.length ? <div className="table-wrap"><table><thead><tr><th>Branch</th><th>Date and time</th><th>Status</th><th></th></tr></thead><tbody>{appointments.map(a => <tr key={a.publicId}><td>{a.branchName}</td><td>{new Date(a.appointmentStartAt).toLocaleString()}</td><td><span className="status-pill">{a.status}</span></td><td>{['PENDING','CONFIRMED'].includes(a.status) && <button className="text-button" onClick={() => cancelAppointment(a.publicId)} disabled={busy}>Cancel</button>}</td></tr>)}</tbody></table></div> : <div className="empty-state">No appointments yet. Choose a blood bank branch above to find an available time.</div>}</div></>}
          {tab === 'organization' && <div className="panel"><p className="eyebrow">ORGANIZATION WORKSPACE</p><h2>Organization access</h2><p className="muted">Organization administration is permission-scoped and requires an approved membership and role assignment. This account view does not grant operational access by itself.</p><div className="notice-card"><b>For blood banks and hospitals</b><p>Organization onboarding, branch setup, staff membership and role assignment are available through the authenticated REST API. An organization remains pending approval until the platform approval process is completed.</p></div><p className="api-link">API reference: <a href="http://localhost:4000/api-docs" target="_blank" rel="noreferrer">OpenAPI documentation endpoint (configure your API host)</a></p></div>}
        </div>
        <footer className="footer">BloodLink · Responsible access · Traceable workflows</footer>
      </section>
    </main>
  );
}
