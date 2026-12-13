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

// Shows /logo.png if you saved one in web/public, otherwise a plain "SIS" badge.
export function SchoolLogo({ className = 'schoolLogo' }) {
  const [ok, setOk] = useState(true);
  return ok ? <img className={className} src="/logo.png" alt="" onError={() => setOk(false)} /> : <span className="logo small" aria-hidden="true">SIS</span>;
}
