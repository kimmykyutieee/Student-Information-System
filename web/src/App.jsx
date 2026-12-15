import React, { useEffect, useState } from 'react';
import { api, setToken, hasToken } from './services/api.js';
import { go, Loading } from './components/common/ui.jsx';
import { StudentShell } from './screens/student/portal.jsx';
import { AdminShell } from './screens/admin/admin.jsx';
import LoginScreen from './screens/auth/LoginScreen.jsx';

export default function App() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(hasToken());
  useEffect(() => {
    if (!hasToken()) return;
    api('GET', '/me').then(setMe).catch(() => setToken(null)).finally(() => setChecking(false));
  }, []);
  useEffect(() => { // any 401 (expired session) sends you back to sign in
    const out = () => { setToken(null); setMe(null); };
    window.addEventListener('sis:unauthorized', out);
    return () => window.removeEventListener('sis:unauthorized', out);
  }, []);
  const logout = async () => { try { await api('POST', '/logout'); } catch { /* ignore */ } setToken(null); setMe(null); go(''); };
  if (checking) return <div className="center"><Loading /></div>;
  if (!me) return <LoginScreen onDone={(m) => { setMe(m); go('dashboard'); }} />;
  if (me.user.role === 'student') return <StudentShell me={me} onLogout={logout} />;
  return <AdminShell me={me} onLogout={logout} />;
}
