'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const API = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';
const AuthContext = createContext(null);
let refreshInFlight = null;

function getRefreshedAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' })
      .then(async response => {
        if (!response.ok) return null;
        const payload = await response.json().catch(() => null);
        return payload?.data?.accessToken || null;
      })
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadIdentity(accessToken) {
    const response = await fetch(`${API}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      credentials: 'include'
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.error?.message || 'Session expired.');
    return payload?.data ?? null;
  }

  async function refresh() {
    const accessToken = await getRefreshedAccessToken();
    if (!accessToken) return null;
    const identity = await loadIdentity(accessToken);
    setToken(accessToken);
    setUser(identity);
    return accessToken;
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const accessToken = await getRefreshedAccessToken();
        if (accessToken) {
          const identity = await loadIdentity(accessToken);
          if (active) { setToken(accessToken); setUser(identity); }
        }
      } catch { /* A missing refresh cookie is an ordinary signed-out state. */ }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  async function signIn(identifier, password) {
    const response = await fetch(`${API}/auth/login`, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(payload?.error?.message || 'Unable to sign in.');
    const accessToken = payload?.data?.accessToken;
    const identity = await loadIdentity(accessToken);
    setToken(accessToken); setUser(identity);
  }

  async function signOut() {
    await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {});
    setToken(null); setUser(null);
  }

  const value = useMemo(() => ({ token, user, loading, signIn, signOut, refresh }), [token, user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
