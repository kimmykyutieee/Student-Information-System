import React, { useCallback, useEffect, useState } from 'react';
import { api, setToken, hasToken } from './api.js';

const fmtGrade = (g) => (g === null || g === undefined ? '—' : Number(g).toFixed(2));
const fmtTime = (ts) => new Date(ts).toLocaleString();
const ROLE_LABEL = { admin: 'Administrator', staff: 'Staff', student: 'Student' };

export default function App() {
  const [me, setMe] = useState(null);
  const [booting, setBooting] = useState(hasToken());

  useEffect(() => {
    if (!hasToken()) return;
    api('GET', '/me').then(setMe).catch(() => setToken(null)).finally(() => setBooting(false));
  }, []);

  const logout = () => { setToken(null); setMe(null); };
  if (booting) return <p className="center">Loading…</p>;
  if (!me) return <Login onDone={setMe} />;
  return (
    <div className="shell">
      <header className="top">
        <div>
          <strong className="brand">Student Portal</strong>
          <span className="who">{me.student ? `${me.student.firstName} ${me.student.lastName}` : me.user.username} · {ROLE_LABEL[me.user.role] || me.user.role}</span>
        </div>
        <button className="ghost" onClick={logout}>Log out</button>
      </header>
      <main>{me.user.role === 'student' ? <StudentHome me={me} /> : <Admin role={me.user.role} />}</main>
    </div>
  );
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
    } catch (err) { setError(err.message); setP(''); }
    finally { setBusy(false); }
  };
  return (
    <div className="login">
      <form onSubmit={submit} className="loginCard">
        <h1>Student Portal</h1>
        <p className="muted">Sign in to see your records. Staff and administrators sign in here too.</p>
        <label>Username<input value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" autoFocus maxLength={20} /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" maxLength={64} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

function StudentHome({ me }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showPw, setShowPw] = useState(false);
  useEffect(() => { api('GET', '/student/enrollments').then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading your records…</p>;
  const terms = [...new Set(data.enrollments.map((e) => e.term))];
  const s = data.student;
  return (
    <>
      <section className="hero">
        <div>
          <h1>{s.firstName} {s.lastName}</h1>
          <p className="muted">{s.studentNo} · {s.course}, year {s.yearLevel}{s.email ? ` · ${s.email}` : ''}</p>
        </div>
        <div className="gwa" aria-label="General weighted average">
          <span className="gwaNum">{data.gwa === null ? '—' : data.gwa.toFixed(2)}</span>
          <span className="gwaLabel">General weighted average</span>
        </div>
      </section>
      {terms.length === 0 && <p className="muted">You are not enrolled in any subjects yet.</p>}
      {terms.map((t) => {
        const rows = data.enrollments.filter((e) => e.term === t);
        return (
          <section key={t} className="ledger">
            <h2>{t} term</h2>
            <table>
              <thead><tr><th>Code</th><th>Subject</th><th className="num">Units</th><th className="num">Grade</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}><td>{r.code}</td><td>{r.title}</td><td className="num">{r.units}</td><td className={'num grade' + (r.grade >= 3.01 ? ' fail' : '')}>{fmtGrade(r.grade)}</td></tr>
              ))}</tbody>
            </table>
          </section>
        );
      })}
      <p><button className="ghost" onClick={() => setShowPw(!showPw)}>{showPw ? 'Hide' : 'Change password'}</button></p>
      {showPw && <ChangePassword onDone={() => setShowPw(false)} />}
    </>
  );
}

function ChangePassword({ onDone }) {
  const [current, setC] = useState(''); const [next, setN] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault(); setErr(''); setMsg('');
    try { await api('POST', '/me/password', { current, next }); setMsg('Password changed.'); setC(''); setN(''); setTimeout(onDone, 1200); }
    catch (x) { setErr(x.message); }
  };
  return (
    <form onSubmit={go} className="panel narrow">
      <label>Current password<input type="password" value={current} onChange={(e) => setC(e.target.value)} autoComplete="current-password" /></label>
      <label>New password<input type="password" value={next} onChange={(e) => setN(e.target.value)} autoComplete="new-password" /></label>
      <p className="muted small">At least 8 characters with upper case, lower case, a number and a symbol.</p>
      {err && <p className="error">{err}</p>}{msg && <p className="ok">{msg}</p>}
      <button className="primary" disabled={!current || !next}>Save password</button>
    </form>
  );
}

// ---------------- Administrator ----------------
const TABS = {
  admin: [['students', 'Students'], ['subjects', 'Subjects'], ['staff', 'Staff'], ['audit', 'Audit log'], ['backup', 'Backup']],
  staff: [['students', 'Students']],
};
function Admin({ role }) {
  const [tab, setTab] = useState('students');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const isAdmin = role === 'admin';
  const review = () => { setAlertsOnly(true); setTab('audit'); };
  return (
    <>
      {isAdmin && <AlertBanner onReview={review} />}
      <nav className="tabs" role="tablist">
        {(TABS[role] || []).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </nav>
      {tab === 'students' && <Students isAdmin={isAdmin} />}
      {isAdmin && tab === 'subjects' && <Subjects />}
      {isAdmin && tab === 'staff' && <Staff />}
      {isAdmin && tab === 'audit' && <Audit alertsOnly={alertsOnly} setAlertsOnly={setAlertsOnly} />}
      {isAdmin && tab === 'backup' && <Backup />}
    </>
  );
}

// Intrusion alert: checks every 20 seconds for new security alerts (brute force, injection attempts, lockouts, access denied).
function AlertBanner({ onReview }) {
  const [since, setSince] = useState(() => { try { return Number(sessionStorage.getItem('sis_alerts_seen')) || 0; } catch { return 0; } });
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let live = true;
    const poll = () => api('GET', `/admin/alerts?since=${since}`).then((r) => live && setInfo(r)).catch(() => {});
    poll();
    const t = setInterval(poll, 20000);
    return () => { live = false; clearInterval(t); };
  }, [since]);
  if (!info || info.count === 0) return null;
  const seen = () => { const now = Date.now(); try { sessionStorage.setItem('sis_alerts_seen', String(now)); } catch { /* ignore */ } setSince(now); };
  return (
    <div className="alertBanner" role="alert">
      <div>
        <strong>⚠ {info.count} security alert{info.count > 1 ? 's' : ''}</strong>
        <span className="muted"> · latest: {info.latest[0]?.action} — {info.latest[0]?.details}</span>
      </div>
      <div className="right">
        <button className="ghost small" onClick={() => { seen(); onReview(); }}>Review</button>{' '}
        <button className="ghost small" onClick={seen}>Dismiss</button>
      </div>
    </div>
  );
}

function useAction() {
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const run = async (fn, ok) => {
    setErr(''); setMsg('');
    try { const r = await fn(); if (ok) setMsg(ok); return r; } catch (e) { setErr(e.message); }
  };
  return { msg, err, run, clear: () => { setMsg(''); setErr(''); } };
}

function Students({ isAdmin }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/students?q=' + encodeURIComponent(q)).then(setList).catch((e) => act.run(() => { throw e; })), [q]); // eslint-disable-line
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  if (open) return <StudentDetail id={open} isAdmin={isAdmin} onBack={() => { setOpen(null); load(); }} />;
  return (
    <>
      <div className="bar">
        <input className="search" placeholder="Search name, student no. or username" value={q} onChange={(e) => setQ(e.target.value)} />
        {isAdmin && <button className="primary" onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add student'}</button>}
      </div>
      {act.err && <p className="error">{act.err}</p>}
      {adding && <AddStudent onDone={() => { setAdding(false); load(); }} />}
      <table className="roster">
        <thead><tr><th>Student no.</th><th>Name</th><th>Course</th><th className="num">Year</th><th /></tr></thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <td>{s.studentNo}</td><td>{s.lastName}, {s.firstName}{s.locked ? ' 🔒' : ''}</td><td>{s.course}</td><td className="num">{s.yearLevel}</td>
              <td className="right"><button className="ghost" onClick={() => setOpen(s.id)}>Open</button></td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan="5" className="muted">No students found.</td></tr>}
        </tbody>
      </table>
    </>
  );
}

function AddStudent({ onDone }) {
  const [f, setF] = useState({ username: '', password: '', firstName: '', lastName: '', course: 'BSIT', yearLevel: 1, email: '' });
  const act = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    const r = await act.run(() => api('POST', '/admin/students', { ...f, yearLevel: Number(f.yearLevel) }));
    if (r) onDone();
  };
  return (
    <form onSubmit={submit} className="panel grid">
      <label>First name<input value={f.firstName} onChange={set('firstName')} /></label>
      <label>Last name<input value={f.lastName} onChange={set('lastName')} /></label>
      <label>Course<input value={f.course} onChange={set('course')} /></label>
      <label>Year level<select value={f.yearLevel} onChange={set('yearLevel')}>{[1, 2, 3, 4, 5, 6].map((y) => <option key={y}>{y}</option>)}</select></label>
      <label>Email<input value={f.email} onChange={set('email')} /></label>
      <label>Username<input value={f.username} onChange={set('username')} maxLength={20} /></label>
      <label>Temporary password<input type="text" value={f.password} onChange={set('password')} /></label>
      <div className="full">{act.err && <p className="error">{act.err}</p>}<button className="primary">Create student</button></div>
    </form>
  );
}

function StudentDetail({ id, isAdmin, onBack }) {
  const [data, setData] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [sel, setSel] = useState('');
  const [term, setTerm] = useState('2026-2027 1st');
  const [pw, setPw] = useState('');
  const act = useAction();
  const load = useCallback(async () => {
    setData(await api('GET', `/admin/students/${id}/enrollments`));
    setSubjects(await api('GET', '/admin/subjects'));
  }, [id]);
  useEffect(() => { load().catch((e) => act.run(() => { throw e; })); }, [load]); // eslint-disable-line
  if (!data) return <p className="muted">Loading…</p>;
  const s = data.student;
  const doit = (fn, ok) => act.run(async () => { await fn(); await load(); }, ok);
  return (
    <>
      <p><button className="ghost" onClick={onBack}>← All students</button></p>
      <section className="hero">
        <div><h1>{s.firstName} {s.lastName}</h1><p className="muted">{s.studentNo} · {s.course}, year {s.yearLevel}</p></div>
      </section>
      {act.err && <p className="error">{act.err}</p>}{act.msg && <p className="ok">{act.msg}</p>}
      <section className="ledger">
        <h2>Enrollments and grades</h2>
        <table>
          <thead><tr><th>Term</th><th>Code</th><th>Subject</th><th className="num">Grade</th><th /></tr></thead>
          <tbody>
            {data.enrollments.map((e) => <GradeRow key={e.id} e={e} onSave={(g) => doit(() => api('PUT', `/admin/enrollments/${e.id}/grade`, { grade: g }), 'Grade saved and logged.')} onRemove={() => confirm(`Remove ${e.code}?`) && doit(() => api('DELETE', `/admin/enrollments/${e.id}`), 'Removed.')} />)}
            {data.enrollments.length === 0 && <tr><td colSpan="5" className="muted">Not enrolled in anything yet.</td></tr>}
          </tbody>
        </table>
      </section>
      <div className="panel grid">
        <label>Subject<select value={sel} onChange={(e) => setSel(e.target.value)}><option value="">Choose…</option>{subjects.map((x) => <option key={x.id} value={x.id}>{x.code} — {x.title}</option>)}</select></label>
        <label>Term<input value={term} onChange={(e) => setTerm(e.target.value)} /></label>
        <div className="full"><button className="primary" disabled={!sel} onClick={() => doit(() => api('POST', '/admin/enrollments', { studentId: s.id, subjectId: Number(sel), term }), 'Enrolled.')}>Enroll</button></div>
      </div>
      <div className="panel grid">
        {isAdmin && <label>Reset password<input type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New temporary password" /></label>}
        <div className="full">
          {isAdmin && <><button className="ghost" disabled={!pw} onClick={() => doit(() => api('POST', `/admin/students/${s.id}/reset-password`, { password: pw }), 'Password reset.').then(() => setPw(''))}>Reset password</button>{' '}</>}
          <button className="ghost" onClick={() => doit(() => api('POST', `/admin/students/${s.id}/unlock`), 'Account unlocked.')}>Unlock account</button>{' '}
          {isAdmin && <button className="danger" onClick={() => confirm(`Delete ${s.firstName} ${s.lastName} and all records?`) && act.run(async () => { await api('DELETE', `/admin/students/${s.id}`); onBack(); })}>Delete student</button>}
        </div>
      </div>
    </>
  );
}

function GradeRow({ e, onSave, onRemove }) {
  const [v, setV] = useState(e.grade ?? '');
  useEffect(() => setV(e.grade ?? ''), [e.grade]);
  const changed = String(v) !== String(e.grade ?? '');
  return (
    <tr>
      <td>{e.term}</td><td>{e.code}</td><td>{e.title}</td>
      <td className="num"><input className="gradeIn" inputMode="decimal" value={v} onChange={(x) => setV(x.target.value)} aria-label={`Grade for ${e.code}`} /></td>
      <td className="right">
        <button className="primary small" disabled={!changed} onClick={() => onSave(v === '' ? null : Number(v))}>Save</button>{' '}
        <button className="ghost small" onClick={onRemove}>Remove</button>
      </td>
    </tr>
  );
}

function Subjects() {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ code: '', title: '', units: 3 });
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/subjects').then(setList), []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => { e.preventDefault(); const r = await act.run(() => api('POST', '/admin/subjects', { ...f, units: Number(f.units) })); if (r) { setF({ code: '', title: '', units: 3 }); load(); } };
  return (
    <>
      <form onSubmit={add} className="panel grid">
        <label>Code<input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></label>
        <label>Title<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label>Units<select value={f.units} onChange={(e) => setF({ ...f, units: e.target.value })}>{[1, 2, 3, 4, 5, 6].map((u) => <option key={u}>{u}</option>)}</select></label>
        <div className="full"><button className="primary">Add subject</button></div>
      </form>
      {act.err && <p className="error">{act.err}</p>}
      <table className="roster">
        <thead><tr><th>Code</th><th>Title</th><th className="num">Units</th><th /></tr></thead>
        <tbody>{list.map((s) => (
          <tr key={s.id}><td>{s.code}</td><td>{s.title}</td><td className="num">{s.units}</td>
            <td className="right"><button className="ghost small" onClick={() => confirm(`Delete ${s.code}?`) && act.run(async () => { await api('DELETE', `/admin/subjects/${s.id}`); await load(); })}>Delete</button></td></tr>
        ))}</tbody>
      </table>
    </>
  );
}

function Audit({ alertsOnly, setAlertsOnly }) {
  const [rows, setRows] = useState([]);
  const [chain, setChain] = useState(null);
  useEffect(() => { api('GET', `/admin/audit?limit=200${alertsOnly ? '&alerts=1' : ''}`).then(setRows); }, [alertsOnly]);
  return (
    <>
      <div className="bar">
        <label className="check"><input type="checkbox" checked={alertsOnly} onChange={(e) => setAlertsOnly(e.target.checked)} /> Alerts only</label>
        <button className="ghost" onClick={async () => setChain(await api('GET', '/admin/audit/verify'))}>Verify log integrity</button>
        {chain && <span className={chain.ok ? 'ok' : 'error'}>{chain.ok ? `Log intact (${chain.count} entries)` : `Tampering detected at entry ${chain.badId}`}</span>}
      </div>
      <table className="roster">
        <thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className={r.severity}><td>{fmtTime(r.ts)}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.details}</td></tr>
        ))}</tbody>
      </table>
    </>
  );
}

function Staff() {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ username: '', password: '' });
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/staff').then(setList), []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => { e.preventDefault(); const r = await act.run(() => api('POST', '/admin/staff', f), 'Staff account created.'); if (r) { setF({ username: '', password: '' }); load(); } };
  return (
    <>
      <p className="muted">Staff can view students, enroll them and encode grades. Only administrators manage students, subjects, staff, the audit log and backups.</p>
      <form onSubmit={add} className="panel grid">
        <label>Username<input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} maxLength={20} /></label>
        <label>Temporary password<input type="text" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <div className="full">{act.err && <p className="error">{act.err}</p>}{act.msg && <p className="ok">{act.msg}</p>}<button className="primary">Add staff</button></div>
      </form>
      <table className="roster">
        <thead><tr><th>Username</th><th>Created</th><th /></tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id}><td>{u.username}{u.locked ? ' 🔒' : ''}</td><td>{fmtTime(u.createdAt)}</td>
            <td className="right">
              {u.locked && <><button className="ghost small" onClick={() => act.run(async () => { await api('POST', `/admin/staff/${u.id}/unlock`); await load(); }, 'Unlocked.')}>Unlock</button>{' '}</>}
              <button className="ghost small" onClick={() => confirm(`Delete staff account ${u.username}?`) && act.run(async () => { await api('DELETE', `/admin/staff/${u.id}`); await load(); })}>Delete</button>
            </td></tr>
        ))}
        {list.length === 0 && <tr><td colSpan="3" className="muted">No staff accounts yet.</td></tr>}</tbody>
      </table>
    </>
  );
}

function Backup() {
  const [list, setList] = useState([]);
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/backups').then(setList), []);
  useEffect(() => { load(); }, [load]);
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  const restore = (name) => confirm(`Restore ${name}? Students, subjects, grades and accounts go back to that moment. The audit log is kept.`) &&
    act.run(async () => { await api('POST', `/admin/backups/${name}/restore`); await load(); }, 'Restored. If your account changed, log out and back in.');
  return (
    <>
      <div className="bar">
        <button className="primary" onClick={() => act.run(async () => { await api('POST', '/admin/backups'); await load(); }, 'Backup created.')}>Back up now</button>
        <span className="muted small">Backups are full copies of the database, encrypted with AES-256-GCM.</span>
      </div>
      {act.err && <p className="error">{act.err}</p>}{act.msg && <p className="ok">{act.msg}</p>}
      <table className="roster">
        <thead><tr><th>Backup</th><th>Created</th><th className="num">Size</th><th /></tr></thead>
        <tbody>{list.map((b) => (
          <tr key={b.name}><td>{b.name}</td><td>{fmtTime(b.createdAt)}</td><td className="num">{kb(b.size)}</td>
            <td className="right"><button className="ghost small" onClick={() => restore(b.name)}>Restore</button></td></tr>
        ))}
        {list.length === 0 && <tr><td colSpan="4" className="muted">No backups yet.</td></tr>}</tbody>
      </table>
    </>
  );
}
