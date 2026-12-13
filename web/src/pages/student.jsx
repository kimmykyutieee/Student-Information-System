import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { SCHOOL, PageHead, Table, Stat, Notice, Field, Badge, Loading, useAction, fmtGrade, fmtDate, remarkClass, statusTone } from '../ui.jsx';

function useMyRecords() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('GET', '/student/enrollments').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  return { data, error, reload: load };
}

export function Announcements({ limit }) {
  const [list, setList] = useState(null);
  useEffect(() => { api('GET', '/announcements').then(setList).catch(() => setList([])); }, []);
  if (!list) return null;
  return (
    <section className="card">
      <h2>Announcements</h2>
      {list.length === 0 && <p className="muted">No announcements.</p>}
      {list.slice(0, limit || 20).map((a) => (
        <article key={a.id} className="announce">
          <h3>{a.title}</h3>
          <p className="muted small">{fmtDate(a.createdAt)} · {a.author}</p>
          <p className="preline">{a.body}</p>
        </article>
      ))}
    </section>
  );
}

export function Dashboard({ me }) {
  const { data, error } = useMyRecords();
  if (!data) return <Loading error={error} />;
  const s = data.student;
  const terms = [...new Set(data.enrollments.map((e) => e.term))];
  const current = terms[0];
  const now = data.enrollments.filter((e) => e.term === current);
  return (
    <>
      <PageHead title={`Hello, ${s.firstName}`} sub={`${s.studentNo} · ${s.course} ${s.yearLevel}`}>
        <a className="button ghost" href="#/grades">View all grades</a>
      </PageHead>
      <p className="noPrint" style={{ marginTop: '-1rem' }}><Badge tone={statusTone(s.status)}>{s.status}</Badge></p>
      <div className="stats">
        <Stat label="General weighted average" value={data.gwa === null ? '—' : data.gwa.toFixed(2)} tone="accent" />
        <Stat label="Units earned" value={data.unitsEarned} />
        <Stat label={current ? `Subjects · ${current}` : 'Subjects this term'} value={now.length} />
        <Stat label="Grades pending" value={now.filter((e) => e.grade === null).length} />
      </div>
      <div className="twoCol">
        <section className="card">
          <h2>{current ? `Current load · ${current}` : 'Current load'}</h2>
          <Table cols={[
            { key: 'code', label: 'Code', cls: 'm-code' }, { key: 'title', label: 'Subject', cls: 'm-title' }, { key: 'units', label: 'Units', cls: 'num m-units' },
            { key: 'grade', label: 'Grade', cls: 'num m-grade', render: (r) => <b>{fmtGrade(r.grade)}</b> },
          ]} compact rows={now} empty="You are not enrolled in any subjects yet." />
        </section>
        <Announcements limit={3} />
      </div>
    </>
  );
}

export function Grades() {
  const { data, error } = useMyRecords();
  if (!data) return <Loading error={error} />;
  const s = data.student;
  const terms = [...new Set(data.enrollments.map((e) => e.term))];
  return (
    <>
      <div className="printOnly printHead">
        <strong>{SCHOOL}</strong><span>Report of Grades</span>
        <span>{s.lastName}, {s.firstName} {s.middleName} · {s.studentNo} · {s.course} {s.yearLevel}</span>
        <span>Printed {fmtDate(Date.now())}</span>
      </div>
      <PageHead title="My grades" sub={`GWA ${data.gwa === null ? '—' : data.gwa.toFixed(2)} · ${data.unitsEarned} units earned`}>
        <button className="primary" onClick={() => window.print()}>Print grade report</button>
      </PageHead>
      {terms.length === 0 && <p className="muted">No grades yet.</p>}
      {terms.map((t) => {
        const rows = data.enrollments.filter((e) => e.term === t);
        const graded = rows.filter((r) => r.grade !== null);
        const u = graded.reduce((n, r) => n + r.units, 0);
        const avg = u ? graded.reduce((n, r) => n + r.grade * r.units, 0) / u : null;
        return (
          <section key={t} className="card keep">
            <div className="cardHead"><h2>{t} semester</h2><span className="muted">Term GWA <b>{avg === null ? '—' : avg.toFixed(2)}</b></span></div>
            <Table cols={[
              { key: 'code', label: 'Code', cls: 'm-code' }, { key: 'title', label: 'Subject', cls: 'm-title' }, { key: 'units', label: 'Units', cls: 'num m-units' },
              { key: 'grade', label: 'Grade', cls: 'num m-grade', render: (r) => <b>{fmtGrade(r.grade)}</b> },
              { key: 'remark', label: 'Remarks', cls: 'm-remark', render: (r) => <span className={remarkClass(r.remark)}>{r.remark}</span> },
            ]} compact rows={rows} />
          </section>
        );
      })}
      <p className="muted small">Grading: 1.00 highest · 3.00 lowest passing · 5.00 failed. GWA is weighted by units.</p>
    </>
  );
}

export function Profile() {
  const { data, error, reload } = useMyRecords();
  const [f, setF] = useState(null);
  const act = useAction();
  useEffect(() => { if (data) setF({ ...data.student }); }, [data]);
  if (!data || !f) return <Loading error={error} />;
  const s = data.student;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    const { email, contactNo, address, guardianName, guardianContact } = f;
    if (await act.run(() => api('PUT', '/student/profile', { email, contactNo, address, guardianName, guardianContact }), 'Profile saved.')) reload();
  };
  return (
    <>
      <PageHead title="My profile" sub="Your name, course and year are kept by the registrar. You can update your contact details." />
      <section className="card">
        <h2>Student record</h2>
        <dl className="facts">
          <div><dt>Student no.</dt><dd>{s.studentNo}</dd></div>
          <div><dt>Name</dt><dd>{s.lastName}, {s.firstName} {s.middleName}</dd></div>
          <div><dt>Course / year</dt><dd>{s.course} {s.yearLevel}</dd></div>
          <div><dt>Status</dt><dd><Badge tone={statusTone(s.status)}>{s.status}</Badge></dd></div>
          <div><dt>Sex</dt><dd>{s.sex || '—'}</dd></div>
          <div><dt>Birthdate</dt><dd>{s.birthdate || '—'}</dd></div>
        </dl>
      </section>
      <form className="card" onSubmit={save}>
        <h2>Contact details</h2>
        <div className="formGrid">
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} maxLength={100} /></Field>
          <Field label="Mobile number" hint="e.g. 09171234567"><input inputMode="tel" value={f.contactNo} onChange={set('contactNo')} maxLength={13} /></Field>
          <Field label="Home address" wide><input value={f.address} onChange={set('address')} maxLength={200} /></Field>
          <Field label="Parent / guardian"><input value={f.guardianName} onChange={set('guardianName')} maxLength={60} /></Field>
          <Field label="Guardian mobile"><input inputMode="tel" value={f.guardianContact} onChange={set('guardianContact')} maxLength={13} /></Field>
        </div>
        <Notice act={act} />
        <button className="primary" disabled={act.busy}>Save changes</button>
      </form>
      <ChangePassword />
    </>
  );
}

export function ChangePassword() {
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const act = useAction();
  const save = async (e) => {
    e.preventDefault();
    if (f.next !== f.again) { act.run(() => { throw new Error('New passwords do not match.'); }); return; }
    if (await act.run(() => api('POST', '/me/password', { current: f.current, next: f.next }), 'Password changed.')) setF({ current: '', next: '', again: '' });
  };
  return (
    <form className="card" onSubmit={save}>
      <h2>Change password</h2>
      <p className="muted small">At least 8 characters with an uppercase letter, a lowercase letter, a number and a symbol. Must not contain your username.</p>
      <div className="formGrid">
        <Field label="Current password"><input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" /></Field>
        <Field label="New password"><input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} autoComplete="new-password" /></Field>
        <Field label="Repeat new password"><input type="password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} autoComplete="new-password" /></Field>
      </div>
      <Notice act={act} />
      <button className="primary" disabled={act.busy || !f.current || !f.next}>Change password</button>
    </form>
  );
}
