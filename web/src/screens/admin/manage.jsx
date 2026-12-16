import React, { useCallback, useEffect, useState } from 'react';
import { api, download } from '../../services/api.js';
import { SCHOOL, PageHead, Table, Stat, Bars, Notice, Field, Badge, Loading, useAction, go, fmtGrade, fmtTime, fmtDate, fullName, remarkClass, statusTone, GRADES, YEARS, Tile, Calendar } from '../../components/common/ui.jsx';
const useMeta = () => {
  const [meta, setMeta] = useState({
    courses: [],
    terms: [],
    statuses: ['Active']
  });
  useEffect(() => {
    api('GET', '/admin/meta').then(setMeta).catch(() => {});
  }, []);
  return meta;
};
export function AlertBanner() {
  const [since, setSince] = useState(() => {
    try {
      return Number(sessionStorage.getItem('sis_alerts_seen')) || 0;
    } catch {
      return 0;
    }
  });
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let live = true;
    const poll = () => api('GET', `/admin/alerts?since=${since}`).then(r => live && setInfo(r)).catch(() => {});
    poll();
    const t = setInterval(poll, 20000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [since]);
  if (!info || info.count === 0) return null;
  const seen = () => {
    const now = Date.now();
    try {
      sessionStorage.setItem('sis_alerts_seen', String(now));
    } catch {}
    setSince(now);
  };
  return <div className="alertBanner noPrint" role="alert">
      <div><strong>⚠ {info.count} security alert{info.count > 1 ? 's' : ''}</strong> <span className="muted">· latest: {info.latest[0]?.action} — {info.latest[0]?.details}</span></div>
      <div className="actions">
        <button className="ghost small" onClick={() => {
        seen();
        go('audit/alerts');
      }}>Review</button>
        <button className="ghost small" onClick={seen}>Dismiss</button>
      </div>
    </div>;
}
export function Dashboard({
  isAdmin,
  name
}) {
  const [d, setD] = useState(null);
  const [ann, setAnn] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api('GET', '/admin/dashboard').then(setD).catch(e => setError(e.message));
    api('GET', '/announcements').then(setAnn).catch(() => {});
  }, []);
  if (!d) return <Loading error={error} />;
  const marks = new Set(ann.map(a => new Date(a.createdAt).toDateString()));
  return <>
      <div className="welcome"><span>Welcome back,</span> <b>{name}</b></div>
      <div className="stats">
        <Stat label="Students" value={d.students} note={`${d.active} active`} tone="accent" />
        <Stat label="Subjects" value={d.subjects} />
        <Stat label="Enrollments this term" value={d.enrollments} />
        <Stat label="Grades pending" value={d.pendingGrades} tone={d.pendingGrades ? 'warn' : 'ok'} note={d.pendingGrades ? 'to be encoded' : 'all encoded'} />
        {isAdmin && <Stat label="Security alerts (24h)" value={d.alerts24h} tone={d.alerts24h ? 'bad' : 'ok'} />}
      </div>
      <div className="dashGrid">
        <div className="tiles">
          <Tile to="students" tone="t-blue" icon="people" label="Students" count={d.students} cls="tall" />
          <Tile to="classes" tone="t-cyan" icon="edit" label="Classes & Grades" />
          {isAdmin && <Tile to="students/new" tone="t-green" icon="addUser" label="Add Student" />}
          {isAdmin && <Tile to="subjects" tone="t-purple" icon="book" label="Subjects" count={d.subjects} />}
          <Tile to="announcements" tone="t-salmon" icon="mega" label="Announcements" count={ann.length} />
          {isAdmin && <Tile to="staff" tone="t-orange" icon="key" label="Staff Accounts" />}
          {isAdmin && <Tile to={d.alerts24h ? 'audit/alerts' : 'audit'} tone={d.alerts24h ? 't-red' : 't-slate'} icon="shield" label="Audit Log" count={d.alerts24h || undefined} />}
          {isAdmin && <Tile to="backup" tone="t-teal" icon="save" label="Backup & Restore" />}
        </div>
        <div className="dashSide">
          <div className="banner">
            <span>Current term : <b>{d.term || '—'}</b></span>
            <small>{d.pendingGrades ? `${d.pendingGrades} grades waiting to be encoded` : 'All grades are encoded'} · {d.enrollments} enrollments</small>
          </div>
          <Calendar marks={marks} />
          <section className="pCard">
            <h2 className="pCardHead">Notice Board</h2>
            <div className="pCardBody">
              {ann.length === 0 && <p className="muted">No announcements.</p>}
              {ann.slice(0, 3).map(a => <article key={a.id} className="announce"><h3>{a.title}</h3><p className="muted small">{fmtDate(a.createdAt)}</p><p className="preline">{a.body}</p></article>)}
              {ann.length > 3 && <p className="small"><a href="#/announcements">See all announcements</a></p>}
            </div>
          </section>
        </div>
      </div>
      <div className="twoCol">
        <Bars title="Students by course" data={d.byCourse} />
        <Bars title="Students by year level" data={d.byYear} fmt={y => `Year ${y}`} />
      </div>
      {isAdmin && <section className="pCard">
          <div className="pCardHead feedHeadRow"><h2>Recent activity</h2><a href="#/audit" className="small">Open audit log</a></div>
          <div className="pCardBody">
            <ul className="activity">
              {d.recent.map(r => <li key={r.id} className={`sev-${r.severity}`}><b>{r.action}</b> <span className="muted">{r.actor} · {fmtTime(r.ts)}</span><br /><span className="small">{r.details}</span></li>)}
              {d.recent.length === 0 && <li className="muted">No activity yet.</li>}
            </ul>
          </div>
        </section>}
    </>;
}
export function Students({
  isAdmin
}) {
  const meta = useMeta();
  const [f, setF] = useState({
    q: '',
    course: '',
    year: '',
    status: ''
  });
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const act = useAction();
  useEffect(() => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const t = setTimeout(() => api('GET', `/admin/students?${qs}`).then(setRows).catch(e => setError(e.message)), 200);
    return () => clearTimeout(t);
  }, [f]);
  const qs = () => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  return <>
      <PageHead title="Students" sub={rows ? `${rows.length} shown` : ''}>
        {isAdmin && <button className="ghost" onClick={() => act.run(() => download(`/admin/students.csv?${qs()}`, 'students.csv'))}>Export CSV</button>}
        {isAdmin && <button className="primary" onClick={() => go('students/new')}>+ Add student</button>}
      </PageHead>
      <Notice act={act} />
      <div className="filters noPrint">
        <input type="search" placeholder="Search name, student no. or username" aria-label="Search students" value={f.q} onChange={e => setF({
        ...f,
        q: e.target.value
      })} />
        <select aria-label="Course" value={f.course} onChange={e => setF({
        ...f,
        course: e.target.value
      })}><option value="">All courses</option>{meta.courses.map(c => <option key={c}>{c}</option>)}</select>
        <select aria-label="Year level" value={f.year} onChange={e => setF({
        ...f,
        year: e.target.value
      })}><option value="">All years</option>{YEARS.slice(0, 5).map(y => <option key={y} value={y}>Year {y}</option>)}</select>
        <select aria-label="Status" value={f.status} onChange={e => setF({
        ...f,
        status: e.target.value
      })}><option value="">All statuses</option>{meta.statuses.map(s => <option key={s}>{s}</option>)}</select>
      </div>
      {!rows ? <Loading error={error} /> : <Table rows={rows} empty="No students match." onRow={r => go(`students/${r.id}`)} cols={[{
      key: 'studentNo',
      label: 'Student no.'
    }, {
      key: 'name',
      label: 'Name',
      render: r => <b>{fullName(r)}</b>
    }, {
      key: 'course',
      label: 'Course'
    }, {
      key: 'yearLevel',
      label: 'Year',
      cls: 'num'
    }, {
      key: 'status',
      label: 'Status',
      render: r => <><Badge tone={statusTone(r.status)}>{r.status}</Badge>{r.locked && <Badge tone="bad">Locked</Badge>}</>
    }]} />}
    </>;
}
const EMPTY = {
  username: '',
  password: '',
  firstName: '',
  middleName: '',
  lastName: '',
  course: '',
  yearLevel: 1,
  sex: '',
  birthdate: '',
  status: 'Active',
  email: '',
  contactNo: '',
  address: '',
  guardianName: '',
  guardianContact: ''
};
export function StudentForm({
  id
}) {
  const meta = useMeta();
  const [f, setF] = useState(id ? null : EMPTY);
  const act = useAction();
  useEffect(() => {
    if (id) api('GET', `/admin/students/${id}/enrollments`).then(r => setF({
      ...EMPTY,
      ...r.student
    }));
  }, [id]);
  if (!f) return <Loading />;
  const set = k => e => setF({
    ...f,
    [k]: e.target.value
  });
  const submit = async e => {
    e.preventDefault();
    const body = {
      ...f,
      yearLevel: Number(f.yearLevel)
    };
    const r = await act.run(() => id ? api('PUT', `/admin/students/${id}`, body) : api('POST', '/admin/students', body));
    if (r) go(`students/${id || r.id}`);
  };
  return <>
      <PageHead title={id ? `Edit ${f.firstName} ${f.lastName}` : 'Add student'}><a className="button ghost" href={id ? `#/students/${id}` : '#/students'}>Cancel</a></PageHead>
      <form className="card" onSubmit={submit}>
        {!id && <>
          <h2>Account</h2>
          <div className="formGrid">
            <Field label="Username *" hint="4–20 letters, numbers or _"><input value={f.username} onChange={set('username')} maxLength={20} required /></Field>
            <Field label="Temporary password *" hint="8+ chars with upper, lower, number, symbol"><input type="text" value={f.password} onChange={set('password')} required autoComplete="off" /></Field>
          </div>
        </>}
        <h2>Personal information</h2>
        <div className="formGrid">
          <Field label="First name *"><input value={f.firstName} onChange={set('firstName')} maxLength={60} required /></Field>
          <Field label="Middle name"><input value={f.middleName} onChange={set('middleName')} maxLength={60} /></Field>
          <Field label="Last name *"><input value={f.lastName} onChange={set('lastName')} maxLength={60} required /></Field>
          <Field label="Sex"><select value={f.sex} onChange={set('sex')}><option value="">—</option><option>Male</option><option>Female</option></select></Field>
          <Field label="Birthdate"><input type="date" value={f.birthdate} onChange={set('birthdate')} /></Field>
        </div>
        <h2>Academic</h2>
        <div className="formGrid">
          <Field label="Course / program *" hint="e.g. BSIT"><input list="courses" value={f.course} onChange={set('course')} maxLength={20} required /><datalist id="courses">{meta.courses.map(c => <option key={c} value={c} />)}</datalist></Field>
          <Field label="Year level *"><select value={f.yearLevel} onChange={set('yearLevel')}>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></Field>
          <Field label="Status"><select value={f.status} onChange={set('status')}>{meta.statuses.map(s => <option key={s}>{s}</option>)}</select></Field>
        </div>
        <h2>Contact <span className="muted small">(stored encrypted)</span></h2>
        <div className="formGrid">
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} maxLength={100} /></Field>
          <Field label="Mobile number" hint="09171234567"><input inputMode="tel" value={f.contactNo} onChange={set('contactNo')} maxLength={13} /></Field>
          <Field label="Home address" wide><input value={f.address} onChange={set('address')} maxLength={200} /></Field>
          <Field label="Parent / guardian"><input value={f.guardianName} onChange={set('guardianName')} maxLength={60} /></Field>
          <Field label="Guardian mobile"><input inputMode="tel" value={f.guardianContact} onChange={set('guardianContact')} maxLength={13} /></Field>
        </div>
        <Notice act={act} />
        <div className="formActions"><button className="primary" disabled={act.busy}>{id ? 'Save changes' : 'Create student'}</button></div>
      </form>
    </>;
}
function GradeCell({
  e,
  onSave
}) {
  const [v, setV] = useState(e.grade ?? '');
  useEffect(() => setV(e.grade ?? ''), [e.grade]);
  const changed = String(v) !== String(e.grade ?? '');
  return <span className="gradeCell">
      <select aria-label={`Grade for ${e.code}`} value={v} onChange={x => setV(x.target.value)}>
        <option value="">No grade</option>{GRADES.map(g => <option key={g} value={g}>{g.toFixed(2)}</option>)}
      </select>
      <button className="primary small" disabled={!changed} onClick={() => onSave(v === '' ? null : Number(v))}>Save</button>
    </span>;
}
export function StudentDetail({
  id,
  isAdmin
}) {
  const meta = useMeta();
  const [data, setData] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [sel, setSel] = useState('');
  const [term, setTerm] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const act = useAction();
  const load = useCallback(async () => {
    setData(await api('GET', `/admin/students/${id}/enrollments`));
    setSubjects(await api('GET', '/admin/subjects'));
  }, [id]);
  useEffect(() => {
    load().catch(e => setError(e.message));
  }, [load]);
  useEffect(() => {
    if (!term) setTerm(meta.terms[0] || '2026-2027 1st');
  }, [meta, term]);
  if (!data) return <Loading error={error} />;
  const s = data.student;
  const doit = (fn, ok) => act.run(async () => {
    await fn();
    await load();
  }, ok);
  const terms = [...new Set(data.enrollments.map(e => e.term))];
  return <>
      <PageHead title={`${s.firstName} ${s.middleName} ${s.lastName}`} sub={`${s.studentNo} · ${s.course} ${s.yearLevel}`}>
        <a className="button ghost" href="#/students">← All students</a>
        {isAdmin && <a className="button primary" href={`#/students/${s.id}/edit`}>Edit profile</a>}
      </PageHead>
      <Notice act={act} />
      <div className="stats">
        <Stat label="Status" value={<Badge tone={statusTone(s.status)}>{s.status}</Badge>} />
        <Stat label="GWA" value={data.gwa === null ? '—' : data.gwa.toFixed(2)} tone="accent" />
        <Stat label="Units earned" value={data.unitsEarned} />
      </div>
      <section className="card">
        <h2>Profile</h2>
        <dl className="facts">
          <div><dt>Sex</dt><dd>{s.sex || '—'}</dd></div>
          <div><dt>Birthdate</dt><dd>{s.birthdate || '—'}</dd></div>
          <div><dt>Email</dt><dd>{s.email || '—'}</dd></div>
          <div><dt>Mobile</dt><dd>{s.contactNo || '—'}</dd></div>
          <div className="wide"><dt>Address</dt><dd>{s.address || '—'}</dd></div>
          <div><dt>Guardian</dt><dd>{s.guardianName || '—'}</dd></div>
          <div><dt>Guardian mobile</dt><dd>{s.guardianContact || '—'}</dd></div>
        </dl>
      </section>
      <section className="card">
        <h2>Enrollments and grades</h2>
        {terms.length === 0 && <p className="muted">Not enrolled in anything yet.</p>}
        {terms.map(t => <div key={t} className="termBlock">
            <h3>{t}</h3>
            <Table rows={data.enrollments.filter(e => e.term === t)} cols={[{
          key: 'code',
          label: 'Code'
        }, {
          key: 'title',
          label: 'Subject'
        }, {
          key: 'units',
          label: 'Units',
          cls: 'num'
        }, {
          key: 'remark',
          label: 'Remarks',
          render: e => <span className={remarkClass(e.remark)}>{e.remark}</span>
        }, {
          key: 'grade',
          label: 'Grade',
          render: e => <GradeCell e={e} onSave={g => doit(() => api('PUT', `/admin/enrollments/${e.id}/grade`, {
            grade: g
          }), 'Grade saved and logged.')} />
        }, {
          key: 'x',
          label: '',
          cls: 'right',
          render: e => <button className="ghost small" onClick={() => confirm(`Remove ${e.code} from ${t}?`) && doit(() => api('DELETE', `/admin/enrollments/${e.id}`), 'Removed.')}>Remove</button>
        }]} />
          </div>)}
      </section>
      <section className="card">
        <h2>Enroll in a subject</h2>
        <div className="formGrid">
          <Field label="Subject"><select value={sel} onChange={e => setSel(e.target.value)}><option value="">Choose…</option>{subjects.map(x => <option key={x.id} value={x.id}>{x.code} — {x.title}</option>)}</select></Field>
          <Field label="Term" hint='Format: 2026-2027 1st (or 2nd, Summer)'><input list="terms" value={term} onChange={e => setTerm(e.target.value)} /><datalist id="terms">{meta.terms.map(t => <option key={t} value={t} />)}</datalist></Field>
        </div>
        <button className="primary" disabled={!sel} onClick={() => doit(() => api('POST', '/admin/enrollments', {
        studentId: s.id,
        subjectId: Number(sel),
        term
      }), 'Enrolled.')}>Enroll</button>
      </section>
      <section className="card">
        <h2>Account</h2>
        <p className="muted small">Username <b>{s.username || ''}</b>. Unlock if the student is locked out after too many wrong passwords.</p>
        <div className="formGrid">
          {isAdmin && <Field label="Reset password" hint="Give the student this temporary password"><input type="text" value={pw} onChange={e => setPw(e.target.value)} autoComplete="off" /></Field>}
        </div>
        <div className="actions">
          {isAdmin && <button className="ghost" disabled={!pw} onClick={() => doit(() => api('POST', `/admin/students/${s.id}/reset-password`, {
          password: pw
        }), 'Password reset.').then(() => setPw(''))}>Reset password</button>}
          <button className="ghost" onClick={() => doit(() => api('POST', `/admin/students/${s.id}/unlock`), 'Account unlocked.')}>Unlock account</button>
          {isAdmin && <button className="danger" onClick={() => confirm(`Delete ${s.firstName} ${s.lastName} and all their records? This cannot be undone.`) && act.run(async () => {
          await api('DELETE', `/admin/students/${s.id}`);
          go('students');
        })}>Delete student</button>}
        </div>
      </section>
    </>;
}
export function Classes() {
  const meta = useMeta();
  const [term, setTerm] = useState('');
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!term && meta.terms[0]) setTerm(meta.terms[0]);
  }, [meta, term]);
  useEffect(() => {
    if (term) api('GET', `/admin/classes?term=${encodeURIComponent(term)}`).then(setRows);
  }, [term]);
  return <>
      <PageHead title="Classes & grades" sub="Pick a class to see its list and encode grades for all students at once.">
        <select aria-label="Term" value={term} onChange={e => setTerm(e.target.value)}>{meta.terms.map(t => <option key={t}>{t}</option>)}</select>
      </PageHead>
      {!rows ? <Loading /> : <Table rows={rows} rowKey={r => `${r.subjectId}-${r.term}`} empty="No classes for this term." onRow={r => go(`classes/${r.subjectId}/${encodeURIComponent(r.term)}`)} cols={[{
      key: 'code',
      label: 'Code',
      render: r => <b>{r.code}</b>
    }, {
      key: 'title',
      label: 'Subject'
    }, {
      key: 'units',
      label: 'Units',
      cls: 'num'
    }, {
      key: 'enrolled',
      label: 'Students',
      cls: 'num'
    }, {
      key: 'graded',
      label: 'Graded',
      render: r => <span className="progress"><span className="progressTrack"><span style={{
            width: `${r.graded / r.enrolled * 100}%`
          }} /></span>{r.graded}/{r.enrolled}</span>
    }]} />}
    </>;
}
export function ClassList({
  subjectId,
  term
}) {
  const [data, setData] = useState(null);
  const [vals, setVals] = useState({});
  const [error, setError] = useState('');
  const act = useAction();
  const load = useCallback(async () => {
    const d = await api('GET', `/admin/classes/${subjectId}?term=${encodeURIComponent(term || '')}`);
    setData(d);
    setVals(Object.fromEntries(d.students.map(s => [s.enrollmentId, s.grade ?? ''])));
  }, [subjectId, term]);
  useEffect(() => {
    load().catch(e => setError(e.message));
  }, [load]);
  if (!data) return <Loading error={error} />;
  const changed = data.students.filter(s => String(vals[s.enrollmentId]) !== String(s.grade ?? ''));
  const save = () => act.run(async () => {
    await api('PUT', `/admin/classes/${subjectId}/grades`, {
      term: data.term,
      grades: changed.map(s => ({
        enrollmentId: s.enrollmentId,
        grade: vals[s.enrollmentId]
      }))
    });
    await load();
  }, `${changed.length} grade${changed.length === 1 ? '' : 's'} saved and logged.`);
  return <>
      <div className="printOnly printHead"><strong>{SCHOOL}</strong><span>Class list · {data.subject.code} {data.subject.title}</span><span>{data.term} · printed {fmtDate(Date.now())}</span></div>
      <PageHead title={`${data.subject.code} · ${data.subject.title}`} sub={`${data.term} · ${data.subject.units} units · ${data.students.length} students`}>
        <a className="button ghost" href="#/classes">← Classes</a>
        <button className="ghost" onClick={() => window.print()}>Print class list</button>
        <button className="primary" disabled={!changed.length || act.busy} onClick={save}>Save {changed.length || ''} change{changed.length === 1 ? '' : 's'}</button>
      </PageHead>
      <Notice act={act} />
      <Table rows={data.students} rowKey={s => s.enrollmentId} cols={[{
      key: 'n',
      label: '#',
      cls: 'num idx',
      render: s => data.students.indexOf(s) + 1
    }, {
      key: 'studentNo',
      label: 'Student no.',
      cls: 'hideSm'
    }, {
      key: 'name',
      label: 'Name',
      render: s => <a href={`#/students/${s.studentId}`}><b>{fullName(s)}</b></a>
    }, {
      key: 'course',
      label: 'Course',
      cls: 'hideSm',
      render: s => `${s.course} ${s.yearLevel}`
    }, {
      key: 'grade',
      label: 'Grade',
      render: s => <span className="gradeCell">
            <select aria-label={`Grade for ${s.lastName}`} value={vals[s.enrollmentId]} onChange={e => setVals({
          ...vals,
          [s.enrollmentId]: e.target.value
        })}>
              <option value="">No grade</option>{GRADES.map(g => <option key={g} value={g}>{g.toFixed(2)}</option>)}
            </select>
            <span className="printOnly">{fmtGrade(s.grade)}</span>
          </span>
    }, {
      key: 'remark',
      label: 'Remarks',
      render: s => <span className={remarkClass(s.remark)}>{s.remark}</span>
    }]} />
    </>;
}
export function Subjects() {
  const [list, setList] = useState(null);
  const [f, setF] = useState({
    code: '',
    title: '',
    units: 3
  });
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/subjects').then(setList), []);
  useEffect(() => {
    load();
  }, [load]);
  const add = async e => {
    e.preventDefault();
    if (await act.run(() => api('POST', '/admin/subjects', {
      ...f,
      units: Number(f.units)
    }), 'Subject added.')) {
      setF({
        code: '',
        title: '',
        units: 3
      });
      load();
    }
  };
  return <>
      <PageHead title="Subjects" sub="The catalog students are enrolled in." />
      <form onSubmit={add} className="card">
        <h2>Add subject</h2>
        <div className="formGrid">
          <Field label="Code"><input value={f.code} onChange={e => setF({
            ...f,
            code: e.target.value
          })} maxLength={20} /></Field>
          <Field label="Title" wide><input value={f.title} onChange={e => setF({
            ...f,
            title: e.target.value
          })} maxLength={100} /></Field>
          <Field label="Units"><select value={f.units} onChange={e => setF({
            ...f,
            units: e.target.value
          })}>{[1, 2, 3, 4, 5, 6].map(u => <option key={u}>{u}</option>)}</select></Field>
        </div>
        <Notice act={act} />
        <button className="primary" disabled={!f.code || !f.title}>Add subject</button>
      </form>
      {!list ? <Loading /> : <Table rows={list} cols={[{
      key: 'code',
      label: 'Code',
      render: s => <b>{s.code}</b>
    }, {
      key: 'title',
      label: 'Title'
    }, {
      key: 'units',
      label: 'Units',
      cls: 'num'
    }, {
      key: 'x',
      label: '',
      cls: 'right',
      render: s => <button className="ghost small" onClick={() => confirm(`Delete ${s.code}?`) && act.run(async () => {
        await api('DELETE', `/admin/subjects/${s.id}`);
        await load();
      }, 'Deleted.')}>Delete</button>
    }]} />}
    </>;
}
export function Announcements({
  isAdmin
}) {
  const [list, setList] = useState(null);
  const [f, setF] = useState({
    title: '',
    body: ''
  });
  const act = useAction();
  const load = useCallback(() => api('GET', '/announcements').then(setList), []);
  useEffect(() => {
    load();
  }, [load]);
  const post = async e => {
    e.preventDefault();
    if (await act.run(() => api('POST', '/admin/announcements', f), 'Posted.')) {
      setF({
        title: '',
        body: ''
      });
      load();
    }
  };
  return <>
      <PageHead title="Announcements" sub="Everyone who signs in can read these." />
      {isAdmin && <form className="card" onSubmit={post}>
          <h2>New announcement</h2>
          <Field label="Title"><input value={f.title} onChange={e => setF({
          ...f,
          title: e.target.value
        })} maxLength={120} /></Field>
          <Field label="Message"><textarea rows={4} value={f.body} onChange={e => setF({
          ...f,
          body: e.target.value
        })} maxLength={2000} /></Field>
          <Notice act={act} />
          <button className="primary" disabled={!f.title || !f.body}>Post</button>
        </form>}
      {!list ? <Loading /> : <section className="card">
          {list.length === 0 && <p className="muted">No announcements yet.</p>}
          {list.map(a => <article key={a.id} className="announce">
              <div className="cardHead"><h3>{a.title}</h3>{isAdmin && <button className="ghost small" onClick={() => confirm('Delete this announcement?') && act.run(async () => {
            await api('DELETE', `/admin/announcements/${a.id}`);
            await load();
          })}>Delete</button>}</div>
              <p className="muted small">{fmtDate(a.createdAt)} · {a.author}</p>
              <p className="preline">{a.body}</p>
            </article>)}
        </section>}
    </>;
}
export function Staff() {
  const [list, setList] = useState(null);
  const [f, setF] = useState({
    username: '',
    password: ''
  });
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/staff').then(setList), []);
  useEffect(() => {
    load();
  }, [load]);
  const add = async e => {
    e.preventDefault();
    if (await act.run(() => api('POST', '/admin/staff', f), 'Staff account created.')) {
      setF({
        username: '',
        password: ''
      });
      load();
    }
  };
  return <>
      <PageHead title="Staff accounts" sub="Registrar staff can view students, enroll them and encode grades. Only administrators manage everything else." />
      <form onSubmit={add} className="card">
        <h2>Add staff</h2>
        <div className="formGrid">
          <Field label="Username"><input value={f.username} onChange={e => setF({
            ...f,
            username: e.target.value
          })} maxLength={20} /></Field>
          <Field label="Temporary password"><input type="text" value={f.password} onChange={e => setF({
            ...f,
            password: e.target.value
          })} autoComplete="off" /></Field>
        </div>
        <Notice act={act} />
        <button className="primary" disabled={!f.username || !f.password}>Add staff</button>
      </form>
      {!list ? <Loading /> : <Table rows={list} empty="No staff accounts yet." cols={[{
      key: 'username',
      label: 'Username',
      render: u => <>{u.username} {u.locked && <Badge tone="bad">Locked</Badge>}</>
    }, {
      key: 'createdAt',
      label: 'Created',
      render: u => fmtDate(u.createdAt)
    }, {
      key: 'x',
      label: '',
      cls: 'right',
      render: u => <>
          {u.locked && <button className="ghost small" onClick={() => act.run(async () => {
          await api('POST', `/admin/staff/${u.id}/unlock`);
          await load();
        }, 'Unlocked.')}>Unlock</button>}{' '}
          <button className="ghost small" onClick={() => confirm(`Delete staff account ${u.username}?`) && act.run(async () => {
          await api('DELETE', `/admin/staff/${u.id}`);
          await load();
        })}>Delete</button></>
    }]} />}
    </>;
}
export function Audit({
  alertsOnly
}) {
  const [rows, setRows] = useState(null);
  const [chain, setChain] = useState(null);
  useEffect(() => {
    api('GET', `/admin/audit?limit=300${alertsOnly ? '&alerts=1' : ''}`).then(setRows);
  }, [alertsOnly]);
  return <>
      <PageHead title="Audit log" sub="Every sign-in, change and security event. Entries are chained so edits can be detected.">
        <button className={alertsOnly ? 'primary' : 'ghost'} onClick={() => go(alertsOnly ? 'audit' : 'audit/alerts')}>{alertsOnly ? 'Showing alerts only' : 'Alerts only'}</button>
        <button className="ghost" onClick={async () => setChain(await api('GET', '/admin/audit/verify'))}>Verify integrity</button>
      </PageHead>
      {chain && <p className={chain.ok ? 'notice ok' : 'notice error'} role="status">{chain.ok ? `Log intact (${chain.count} entries checked).` : `Tampering detected at entry ${chain.badId}.`}</p>}
      {!rows ? <Loading /> : <Table rows={rows} rowClass={r => `sev-${r.severity}`} empty="No entries." cols={[{
      key: 'ts',
      label: 'Time',
      render: r => fmtTime(r.ts)
    }, {
      key: 'actor',
      label: 'Who'
    }, {
      key: 'action',
      label: 'Action',
      render: r => <b>{r.action}</b>
    }, {
      key: 'details',
      label: 'Details'
    }]} />}
    </>;
}
export function Backup() {
  const [list, setList] = useState(null);
  const act = useAction();
  const load = useCallback(() => api('GET', '/admin/backups').then(setList), []);
  useEffect(() => {
    load();
  }, [load]);
  const restore = name => confirm(`Restore ${name}?\n\nStudents, subjects, grades and accounts go back to that moment. The audit log is kept.`) && act.run(async () => {
    await api('POST', `/admin/backups/${name}/restore`);
    await load();
  }, 'Restored. If your account changed, log out and sign in again.');
  return <>
      <PageHead title="Backup & restore" sub="Backups are full copies of the database, encrypted with AES-256-GCM, saved in api/backups on the server.">
        <button className="primary" disabled={act.busy} onClick={() => act.run(async () => {
        await api('POST', '/admin/backups');
        await load();
      }, 'Backup created.')}>Back up now</button>
      </PageHead>
      <Notice act={act} />
      {!list ? <Loading /> : <Table rows={list} rowKey={b => b.name} empty="No backups yet. Click “Back up now”." cols={[{
      key: 'name',
      label: 'Backup file'
    }, {
      key: 'createdAt',
      label: 'Created',
      render: b => fmtTime(b.createdAt)
    }, {
      key: 'size',
      label: 'Size',
      cls: 'num',
      render: b => `${(b.size / 1024).toFixed(1)} KB`
    }, {
      key: 'x',
      label: '',
      cls: 'right',
      render: b => <button className="ghost small" onClick={() => restore(b.name)}>Restore</button>
    }]} />}
    </>;
}
