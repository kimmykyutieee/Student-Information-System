import React, { useEffect, useState } from 'react';
import { api, setToken, hasToken } from './api.js';
import { SCHOOL, ROLE_LABEL, useRoute, go, Loading } from './ui.jsx';
import * as M from './pages/manage.jsx';
import * as P from './pages/student.jsx';

// Pages each role can open. The server enforces the same rules; this only builds the menu.
const MENU = {
  admin: [['dashboard', 'Dashboard', '▦'], ['students', 'Students', '👥'], ['classes', 'Classes & grades', '✎'], ['subjects', 'Subjects', '📚'],
    ['announcements', 'Announcements', '📣'], ['staff', 'Staff accounts', '🪪'], ['audit', 'Audit log', '🛡'], ['backup', 'Backup & restore', '💾']],
  staff: [['dashboard', 'Dashboard', '▦'], ['students', 'Students', '👥'], ['classes', 'Classes & grades', '✎'], ['announcements', 'Announcements', '📣']],
  student: [['dashboard', 'Dashboard', '▦'], ['grades', 'My grades', '✎'], ['profile', 'My profile', '👤']],
};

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
  if (!me) return <Login onDone={(m) => { setMe(m); go('dashboard'); }} />;
  return <Shell me={me} onLogout={logout} />;
}

function Login({ onDone }) {
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const r = await api('POST', '/login', { username, password });
      setToken(r.token);
      onDone(await api('GET', '/me'));
    } catch (err) { setError(err.message); setP(''); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <div className="loginBrand">
        <span className="logo" aria-hidden="true">SIS</span>
        <h1>{SCHOOL}</h1>
        <p>Records, enrollment and grades in one secure place for students, registrar staff and administrators.</p>
      </div>
      <form onSubmit={submit} className="loginCard">
        <h2>Sign in</h2>
        <label className="field"><span>Username</span><input value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" autoFocus maxLength={20} /></label>
        <label className="field"><span>Password</span><input type="password" value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" maxLength={64} /></label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="primary block" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="muted small">5 wrong passwords lock the account for 15 minutes. Forgot your password? Ask the registrar to reset it.</p>
      </form>
    </div>
  );
}

function Shell({ me, onLogout }) {
  const route = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = me.user.role;
  const items = MENU[role] || [];
  const page = items.some(([k]) => k === route[0]) ? route[0] : 'dashboard';
  useEffect(() => setMenuOpen(false), [route.join('/')]);
  const name = me.student ? `${me.student.firstName} ${me.student.lastName}` : me.user.username;
  return (
    <div className={menuOpen ? 'app menuOpen' : 'app'}>
      <header className="topbar noPrint">
        <button className="menuBtn" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
        <a className="brand" href="#/dashboard"><span className="logo small" aria-hidden="true">SIS</span><span>{SCHOOL}</span></a>
        <div className="userBox">
          <span className="userName">{name}<small>{ROLE_LABEL[role]}</small></span>
          <button className="ghost small" onClick={onLogout}>Log out</button>
        </div>
      </header>
      <nav className="sidebar noPrint" aria-label="Main">
        {items.map(([k, label, icon]) => (
          <a key={k} href={`#/${k}`} className={page === k ? 'on' : ''} aria-current={page === k ? 'page' : undefined}>
            <span className="navIcon" aria-hidden="true">{icon}</span>{label}
          </a>
        ))}
        <button className="ghost navLogout" onClick={onLogout}>Log out</button>
      </nav>
      <div className="scrim noPrint" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <main className="content">
        {role === 'admin' && <M.AlertBanner />}
        {role === 'student' ? <StudentPages page={page} me={me} /> : <ManagePages page={page} sub={route.slice(1)} role={role} />}
      </main>
    </div>
  );
}

function StudentPages({ page, me }) {
  if (page === 'grades') return <P.Grades />;
  if (page === 'profile') return <P.Profile />;
  return <P.Dashboard me={me} />;
}

function ManagePages({ page, sub, role }) {
  const isAdmin = role === 'admin';
  switch (page) {
    case 'students':
      if (sub[0] === 'new' && isAdmin) return <M.StudentForm />;
      if (sub[0] && sub[1] === 'edit' && isAdmin) return <M.StudentForm id={sub[0]} />;
      if (sub[0]) return <M.StudentDetail id={sub[0]} isAdmin={isAdmin} />;
      return <M.Students isAdmin={isAdmin} />;
    case 'classes': return sub[0] ? <M.ClassList subjectId={sub[0]} term={sub[1]} /> : <M.Classes />;
    case 'subjects': return <M.Subjects />;
    case 'announcements': return <M.Announcements isAdmin={isAdmin} />;
    case 'staff': return <M.Staff />;
    case 'audit': return <M.Audit alertsOnly={sub[0] === 'alerts'} />;
    case 'backup': return <M.Backup />;
    default: return <M.Dashboard isAdmin={isAdmin} />;
  }
}
