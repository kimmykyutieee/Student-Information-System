import React, { useEffect, useState } from 'react';

export const SCHOOL = 'Student Information System';
export const fmtGrade = (g) => (g === null || g === undefined || g === '' ? '—' : Number(g).toFixed(2));
export const fmtTime = (ts) => new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { dateStyle: 'medium' });
export const fullName = (s) => `${s.lastName}, ${s.firstName}${s.middleName ? ` ${s.middleName[0]}.` : ''}`;
export const ROLE_LABEL = { admin: 'Administrator', staff: 'Registrar staff', student: 'Student' };
export const GRADES = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 4, 5];
export const YEARS = [1, 2, 3, 4, 5, 6];
export const remarkClass = (r) => ({ Passed: 'ok', Failed: 'bad', Conditional: 'warn' }[r] || 'muted');

// Hash routing: #students/4 → ['students', '4']. Links survive refresh and can be bookmarked.
export function useRoute() {
  const read = () => decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export const go = (path) => { location.hash = '/' + path; };

export function useAction() {
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (fn, ok) => {
    setErr(''); setMsg(''); setBusy(true);
    try { const r = await fn(); if (ok) setMsg(ok); return r ?? true; } catch (e) { setErr(e.message); return null; } finally { setBusy(false); }
  };
  return { msg, err, busy, run, clear: () => { setMsg(''); setErr(''); } };
}

export const Notice = ({ act }) => (act.err || act.msg) ? <p className={act.err ? 'notice error' : 'notice ok'} role={act.err ? 'alert' : 'status'}>{act.err || act.msg}</p> : null;

export function PageHead({ title, sub, children }) {
  return (
    <header className="pageHead">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      {children && <div className="actions noPrint">{children}</div>}
    </header>
  );
}

// A table that becomes a list of cards on narrow screens (each cell shows its column label).
export function Table({ cols, rows, rowKey = (r) => r.id, empty = 'Nothing to show.', onRow, rowClass, compact }) {
  return (
    <div className="tableWrap">
      <table className={compact ? 'rtable compact' : 'rtable'}>
        <thead><tr>{cols.map((c) => <th key={c.key} className={c.cls} scope="col">{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr className="emptyRow"><td colSpan={cols.length}>{empty}</td></tr>}
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)} className={[onRow ? 'clickable' : '', rowClass ? rowClass(r) : ''].join(' ')}
              onClick={onRow ? () => onRow(r) : undefined} tabIndex={onRow ? 0 : undefined}
              onKeyDown={onRow ? (e) => { if (e.key === 'Enter') onRow(r); } : undefined}>
              {cols.map((c) => <td key={c.key} data-label={c.label} className={c.cls}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Stat = ({ label, value, note, tone }) => (
  <div className={`stat ${tone || ''}`}><span className="statLabel">{label}</span><span className="statValue">{value}</span>{note && <span className="statNote">{note}</span>}</div>
);

export function Bars({ title, data, fmt = (x) => x }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="bars">
        {data.map((d) => (
          <div className="barRow" key={d.label}>
            <span className="barLabel">{fmt(d.label)}</span>
            <span className="barTrack"><span className="barFill" style={{ width: `${(d.n / max) * 100}%` }} /></span>
            <span className="barNum">{d.n}</span>
          </div>
        ))}
        {data.length === 0 && <p className="muted">No data yet.</p>}
      </div>
    </section>
  );
}

export const Field = ({ label, children, wide, hint }) => (
  <label className={wide ? 'field wide' : 'field'}><span>{label}</span>{children}{hint && <small className="muted">{hint}</small>}</label>
);

export const Badge = ({ children, tone }) => <span className={`badge ${tone || ''}`}>{children}</span>;
export const statusTone = (s) => ({ Active: 'ok', Graduated: 'info', 'On leave': 'warn', Inactive: 'muted', Dropped: 'bad' }[s] || 'muted');

export function Loading({ error }) {
  return error ? <p className="notice error" role="alert">{error}</p> : <p className="muted loading">Loading…</p>;
}

const PATHS = {
  grid: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  bell: 'M12 22c1.1 0 2-.9 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a1.5 1.5 0 0 0-3 0v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z',
  star: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  list: 'M3 5h4v4H3zm6 0h12v4H9zM3 11h4v4H3zm6 0h12v4H9zM3 17h4v4H3zm6 0h12v4H9z',
  mega: 'M4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm11.5 3c0-1.33-.58-2.53-1.5-3.35v6.69c.92-.81 1.5-2.01 1.5-3.34z',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 7V3.5L18.5 9H13zM8 13h8v1.5H8zm0 3h8v1.5H8z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-8 1.7-8 5v2h16v-2c0-3.3-4.7-5-8-5z',
  gear: 'M19.4 13a7.4 7.4 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.4a.5.5 0 0 0-.6-.2l-2.5 1a7.3 7.3 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6c-.6.2-1.2.6-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.4a.5.5 0 0 0 .1.6L4.6 11a7.4 7.4 0 0 0 0 2l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.4c.1.2.4.3.6.2l2.5-1c.5.4 1.1.7 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.3 0 .5-.2.5-.4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.4a.5.5 0 0 0-.1-.6L19.4 13zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
  history: 'M13 3a9 9 0 0 0-9 9H1l3.9 3.9.1.1L9 12H6a7 7 0 1 1 2 4.9l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z',
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 17h-2v-2h2v2zm2.1-7.7-.9.9c-.7.7-1.2 1.3-1.2 2.8h-2v-.5c0-1.1.5-2.1 1.2-2.8l1.2-1.3A2 2 0 1 0 10 9H8a4 4 0 1 1 8 0c0 .9-.4 1.7-.9 2.3z',
  check: 'M19 3h-4.2C14.4 1.8 13.300 1 12 1s-2.400.8-2.800 2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-2 14-4-4 1.400-1.400L10 14.200l6.600-6.600L18 9l-8 8z',
  menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
  home: 'M12 3 2 12h3v8h5v-6h4v6h5v-8h3z',
  people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  book: 'M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
  shield: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  save: 'M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10v4z',
  key: 'M12.65 10A6 6 0 1 0 12.65 14H17v4h4v-4h2v-4H12.65zM7 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
  addUser: 'M15 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
};
export const Icon = ({ n, size = 24 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={PATHS[n]} /></svg>;

export function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const d = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
  const t = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return <span className="pClock">📅 {d} {t}</span>;
}

export const Tile = ({ to, tone, icon, label, count, cls = '' }) => (
  <a href={`#/${to}`} className={`tile ${tone} ${cls}`}>
    <span className="tileIcon"><Icon n={icon} size={cls.includes('tall') ? 64 : 56} /></span>
    <span className="tileLabel"><span>{label}</span>{count !== undefined && <b>{count}</b>}</span>
  </a>
);

export function Calendar({ marks }) {
  const [view, setView] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const today = new Date();
  const start = view.getDay();
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const prevDays = new Date(view.getFullYear(), view.getMonth(), 0).getDate();
  const rows = Math.ceil((start + days) / 7);
  const cells = Array.from({ length: rows * 7 }, (_, i) => {
    const n = i - start + 1;
    if (n < 1) return { n: prevDays + n, out: true };
    if (n > days) return { n: n - days, out: true };
    const date = new Date(view.getFullYear(), view.getMonth(), n);
    return { n, date, today: date.toDateString() === today.toDateString(), mark: marks.has(date.toDateString()) };
  });
  const shift = (d) => setView(new Date(view.getFullYear(), view.getMonth() + d, 1));
  return (
    <section className="pCard calendar">
      <div className="calHead">
        <h2>{view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <span className="calBtns">
          <button className="calToday" onClick={() => setView(new Date(today.getFullYear(), today.getMonth(), 1))}>today</button>
          <button aria-label="Previous month" onClick={() => shift(-1)}>◀</button>
          <button aria-label="Next month" onClick={() => shift(1)}>▶</button>
        </span>
      </div>
      <table className="calGrid">
        <thead><tr>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <th key={d}>{d}</th>)}</tr></thead>
        <tbody>{Array.from({ length: rows }, (_, r) => (
          <tr key={r}>{cells.slice(r * 7, r * 7 + 7).map((c, i) => (
            <td key={i} className={`${c.out ? 'out' : ''} ${c.today ? 'today' : ''}`}><span>{c.n}</span>{c.mark && <i className="dot" title="Announcement posted" />}</td>
          ))}</tr>
        ))}</tbody>
      </table>
    </section>
  );
}

// Shows /logo.png if you saved one in web/public, otherwise a plain "SIS" badge.
export function SchoolLogo({ className = 'schoolLogo' }) {
  const [ok, setOk] = useState(true);
  return ok ? <img className={className} src="/logo.png" alt="" onError={() => setOk(false)} /> : <span className="logo small" aria-hidden="true">SIS</span>;
}
