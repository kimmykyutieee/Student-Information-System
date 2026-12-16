import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, FlatList, StyleSheet, Alert,
  ActivityIndicator, Platform, StatusBar as RNStatusBar, useColorScheme,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { api, setToken } from './src/api';

const palette = (dark) => dark
  ? { bg: '#0f1b15', card: '#17261e', ink: '#edf4ef', muted: '#b8c9bc', line: '#3a5041', accent: '#73bd8e', onAccent: '#102119', danger: '#ffaaa0', ok: '#8ddd9e', warn: '#f2cb7e', warnBg: '#3b3d23' }
  : { bg: '#dde8df', card: '#fbfaf3', ink: '#16241c', muted: '#4d6254', line: '#c8d8cb', accent: '#1f6b47', onAccent: '#ffffff', danger: '#e5675b', ok: '#28633e', warn: '#795313', warnBg: '#fff3b0' };
const ROLE_LABEL = { admin: 'Administrator', staff: 'Staff', student: 'Student' };
const grade = (g) => (g === null || g === undefined ? '—' : Number(g).toFixed(2));

export default function App() {
  const systemScheme = useColorScheme();
  const [theme, setTheme] = useState(systemScheme === 'dark' ? 'dark' : 'light');
  useEffect(() => { SecureStore.getItemAsync('sis_theme').then((saved) => { if (saved === 'light' || saved === 'dark') setTheme(saved); }).catch(() => {}); }, []);
  const toggleTheme = () => setTheme((current) => { const next = current === 'dark' ? 'light' : 'dark'; SecureStore.setItemAsync('sis_theme', next).catch(() => {}); return next; });
  const dark = theme === 'dark';
  const c = palette(dark);
  const st = makeStyles(c);
  const [me, setMe] = useState(null);
  const [mobileTab, setMobileTab] = useState('home');

  const logout = () => { setToken(null); setMe(null); };
  return (
    <View style={st.root}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {!me ? <Login c={c} st={st} onDone={setMe} theme={theme} onToggleTheme={toggleTheme} /> : (
        <>
          <View style={st.top}>
            <View style={{ flex: 1 }}>
              <Text style={st.brand}>Student Portal</Text>
              <Text style={[st.muted, { color: '#e0ebe5' }]}>{me.student ? `${me.student.firstName} ${me.student.lastName}` : me.user.username} · {ROLE_LABEL[me.user.role] || me.user.role}</Text>
            </View>
            <TouchableOpacity style={st.themeToggle} onPress={toggleTheme} accessibilityRole="button" accessibilityLabel={`Switch to ${dark ? 'light' : 'dark'} mode`}><Text style={st.themeToggleText}>{dark ? '☀' : '◐'}</Text></TouchableOpacity>
            <TouchableOpacity style={[st.ghost, { borderColor: '#86a89a' }]} onPress={logout} accessibilityLabel="Log out"><Text style={[st.ghostText, { color: '#fffefa' }]}>Log out</Text></TouchableOpacity>
          </View>
          {me.user.role === 'student' ? <><StudentHome c={c} st={st} tab={mobileTab} /><View style={st.bottomNav}>{[['home','Home','⌂'],['grades','Grades','▤'],['profile','Profile','○']].map(([key,label,icon]) => <TouchableOpacity key={key} style={[st.bottomItem, mobileTab === key && st.bottomItemOn]} onPress={() => setMobileTab(key)} accessibilityRole="tab" accessibilityState={{ selected: mobileTab === key }}><Text style={[st.bottomIcon, mobileTab === key && st.bottomTextOn]}>{icon}</Text><Text style={[st.bottomText, mobileTab === key && st.bottomTextOn]}>{label}</Text></TouchableOpacity>)}</View></> : <Admin c={c} st={st} role={me.user.role} />}
        </>
      )}
    </View>
  );
}

// Sign-in screen: dark card on a themed background, like the web portal.
function Login({ c, st, onDone, theme, onToggleTheme }) {
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError(''); setBusy(true);
    try {
      const r = await api('POST', '/login', { username, password });
      setToken(r.token);
      onDone(await api('GET', '/me'));
    } catch (e) { setError(e.message); setP(''); }
    finally { setBusy(false); }
  };
  const off = busy || !username || !password;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={ls.wrap} keyboardShouldPersistTaps="handled">
      <TouchableOpacity style={ls.themeToggle} onPress={onToggleTheme} accessibilityRole="button" accessibilityLabel={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}><Text style={ls.themeToggleText}>{theme === 'dark' ? '☀' : '◐'}</Text></TouchableOpacity>
      <View style={[ls.shell, { backgroundColor: c.card, borderColor: c.line, borderTopColor: c.accent }]}>
        <View style={[ls.brandRow, { borderBottomColor: c.line }]}>
          <View style={ls.logo}><Text style={[ls.logoText, { color: c.accent }]}>SIS</Text></View>
          <Text style={[ls.brandText, { color: c.ink }]}>Student Information System</Text>
        </View>
        <View style={ls.card}>
        <Text style={[ls.eyebrow, { color: c.accent }]}>STUDENT PORTAL</Text>
        <Text style={[ls.title, { color: c.ink }]}>Sign in</Text>
        <Text style={[ls.body, { color: c.muted, marginBottom: 14 }]}>Use your school account to continue.</Text>
        <View style={[ls.field, { backgroundColor: c.bg, borderColor: c.line }]}>
          <Text style={ls.icon}>👤</Text>
          <TextInput style={[ls.input, { color: c.ink }]} value={username} onChangeText={setU} placeholder="Username" placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false} maxLength={20} accessibilityLabel="Username" />
        </View>
        <View style={[ls.field, { backgroundColor: c.bg, borderColor: c.line }]}>
          <Text style={ls.icon}>🔒</Text>
          <TextInput style={[ls.input, { color: c.ink }]} value={password} onChangeText={setP} placeholder="Password" placeholderTextColor={c.muted} secureTextEntry={!show} autoCapitalize="none" maxLength={64} accessibilityLabel="Password" onSubmitEditing={submit} />
          <TouchableOpacity onPress={() => setShow(!show)} accessibilityLabel={show ? 'Hide password' : 'Show password'} style={ls.eye}><Text style={ls.eyeText}>{show ? 'Hide' : 'Show'}</Text></TouchableOpacity>
        </View>
        {!!error && <Text style={ls.error}>{error}</Text>}
        <TouchableOpacity style={[ls.btn, { backgroundColor: c.accent }, off && { opacity: 0.5 }]} disabled={off} onPress={submit} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.onAccent} /> : <Text style={[ls.btnText, { color: c.onAccent }]}>Login  ➜</Text>}
        </TouchableOpacity>
        <Text style={[ls.h2, { color: c.ink }]}>Forgot your password?</Text>
        <Text style={[ls.body, { color: c.ink }]}>Visit the registrar’s office or <Text style={[ls.link, { color: c.accent }]} onPress={() => setHelp(!help)}>get reset help</Text>.</Text>
        {help && <Text style={[ls.help, { color: c.ink, backgroundColor: c.bg }]} >Passwords are reset by the registrar. Visit the registrar’s office or ask your administrator, and bring your student ID.</Text>}
        </View>
      </View>
    </ScrollView>
  );
}

const ls = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20, gap: 0 },
  shell: { width: '100%', maxWidth: 440, borderWidth: 1, borderTopWidth: 4, borderRadius: 8, overflow: 'hidden' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderBottomWidth: 1 },
  logo: { width: 52, height: 52, borderRadius: 6, backgroundColor: '#fffefa', borderWidth: 1, borderColor: '#d8e2d5', alignItems: 'center', justifyContent: 'center' },
  logoText: { fontWeight: '800', fontSize: 19 },
  brandText: { flex: 1, fontWeight: '700', fontSize: 15 },
  card: { width: '100%', padding: 24 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 5 },
  title: { fontSize: 28, marginBottom: 5, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif' },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e8ecfb', borderRadius: 2, marginBottom: 14 },
  icon: { paddingLeft: 12, fontSize: 16, opacity: 0.55 },
  input: { flex: 1, color: '#222', fontSize: 16, paddingVertical: 13, paddingHorizontal: 10 },
  eye: { paddingHorizontal: 12, paddingVertical: 12 }, eyeText: { color: '#4b5563', fontWeight: '600' },
  error: { color: '#ffb4b4', backgroundColor: 'rgba(255,90,90,0.15)', padding: 10, marginBottom: 12 },
  btn: { backgroundColor: '#2b9be0', borderRadius: 2, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  h2: { color: '#20332d', fontSize: 17, marginTop: 26, marginBottom: 6 },
  body: { color: '#34483f', fontSize: 15, lineHeight: 22 }, link: { color: '#176858' },
  help: { color: '#34483f', backgroundColor: '#edf2e9', padding: 10, marginTop: 12, fontSize: 14, lineHeight: 20 },
  themeToggle: { alignSelf: 'flex-end', width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#86a89a', borderRadius: 21 },
  themeToggleText: { color: '#fffefa', fontWeight: '700', fontSize: 20 },
});

function StudentHome({ c, st, tab }) {
  const [data, setData] = useState(null);
  const [ann, setAnn] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => {
    api('GET', '/student/enrollments').then((d) => { setData(d); setForm({ email: d.student.email, contactNo: d.student.contactNo, address: d.student.address, guardianName: d.student.guardianName, guardianContact: d.student.guardianContact }); }).catch((e) => setError(e.message));
    api('GET', '/announcements').then(setAnn).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  if (error) return <Text style={[st.error, st.pad]}>{error}</Text>;
  if (!data) return <ActivityIndicator style={{ marginTop: 40 }} color={c.accent} />;
  const s = data.student;
  const terms = [...new Set(data.enrollments.map((e) => e.term))];
  const save = async () => {
    setMsg('');
    try { await api('PUT', '/student/profile', form); setMsg('Saved.'); } catch (e) { setMsg(e.message); }
  };
  const field = (label, key, kb) => (
    <View style={{ marginTop: 8 }}>
      <Text style={st.muted}>{label}</Text>
      <TextInput style={st.input} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} keyboardType={kb} autoCapitalize="none" />
    </View>
  );
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={st.pad}>
      <Text style={st.eyebrow}>{tab === 'home' ? 'MY CAMPUS' : tab === 'grades' ? 'ACADEMIC RECORD' : 'ACCOUNT'}</Text>
      <Text style={st.h1}>{tab === 'home' ? `Hi, ${s.firstName}` : tab === 'grades' ? 'My grades' : 'My profile'}</Text>
      <Text style={st.muted}>{s.studentNo} · {s.course}, year {s.yearLevel} · {s.status}</Text>
      {tab === 'home' && <>
      <View style={st.gwaBox}>
        <Text style={st.label}>GENERAL WEIGHTED AVERAGE</Text>
        <Text style={st.gwaNum}>{data.gwa === null ? '—' : data.gwa.toFixed(2)}</Text>
        <Text style={st.muted}>General weighted average · {data.unitsEarned} units earned</Text>
      </View>
      {ann.length > 0 && (
        <View style={[st.card, st.noteCard]}>
          <Text style={st.h2}>Announcements</Text>
          {ann.slice(0, 3).map((a) => (
            <View key={a.id} style={{ marginTop: 8 }}>
              <Text style={st.strong}>{a.title}</Text>
              <Text style={st.muted}>{new Date(a.createdAt).toLocaleDateString()}</Text>
              <Text style={{ color: c.ink }}>{a.body}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={st.sectionHeading}><Text style={st.h2}>Latest subjects</Text><Text style={st.muted}>See all in Grades</Text></View>
      {data.enrollments.slice(0, 3).map((r) => <View key={r.id} style={st.row}><View style={{ flex: 1 }}><Text style={st.strong}>{r.code}</Text><Text style={st.muted}>{r.title} · {r.units} units</Text></View><Text style={st.gradeText}>{grade(r.grade)}</Text></View>)}
      {data.enrollments.length === 0 && <Text style={st.muted}>You are not enrolled in any subjects yet.</Text>}
      </>}
      {tab === 'grades' && <>
      {terms.length === 0 && <Text style={st.muted}>You are not enrolled in any subjects yet.</Text>}
      {terms.map((t) => (
        <View key={t} style={st.card}>
          <Text style={st.h2}>{t} term</Text>
          {data.enrollments.filter((e) => e.term === t).map((r) => (
            <View key={r.id} style={st.row}>
              <View style={{ flex: 1 }}>
                <Text style={st.strong}>{r.code}</Text>
                <Text style={st.muted}>{r.title} · {r.units} units</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[st.gradeText, r.grade >= 3.01 && { color: c.danger }]}>{grade(r.grade)}</Text>
                <Text style={[st.muted, { fontSize: 12 }]}>{r.remark}</Text>
              </View>
            </View>
          ))}
        </View>
      ))}
      </>}
      {tab === 'profile' && <>
      <View style={st.card}>
        <Text style={st.h2}>Contact details</Text>
        <Text style={st.muted}>Keep your contact information up to date with the registrar.</Text>
        {field('Email', 'email', 'email-address')}
        {field('Mobile number', 'contactNo', 'phone-pad')}
        {field('Home address', 'address')}
        {field('Parent / guardian', 'guardianName')}
        {field('Guardian mobile', 'guardianContact', 'phone-pad')}
        {!!msg && <Text style={msg === 'Saved.' ? { color: c.ok, marginTop: 8 } : st.error}>{msg}</Text>}
        <TouchableOpacity style={[st.primary, { marginTop: 12 }]} onPress={save}><Text style={st.primaryText}>Save changes</Text></TouchableOpacity>
      </View>
      </>}
      {tab === 'home' && <TouchableOpacity style={st.ghost} onPress={load}><Text style={st.ghostText}>Refresh</Text></TouchableOpacity>}
    </ScrollView>
  );
}

function Admin({ c, st, role }) {
  const [tab, setTab] = useState('students');
  const [open, setOpen] = useState(null);
  const isAdmin = role === 'admin';
  const tabs = isAdmin ? [['students', 'Students'], ['audit', 'Audit log']] : [['students', 'Students']];
  return (
    <View style={{ flex: 1 }}>
      {isAdmin && <AlertBanner st={st} c={c} onReview={() => { setTab('audit'); setOpen(null); }} />}
      <View style={st.tabs}>
        {tabs.map(([k, l]) => (
          <TouchableOpacity key={k} style={[st.tab, tab === k && st.tabOn]} onPress={() => { setTab(k); setOpen(null); }} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}>
            <Text style={[st.tabText, tab === k && st.tabTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {isAdmin && tab === 'audit' ? <Audit c={c} st={st} /> : open ? <StudentDetail c={c} st={st} id={open} onBack={() => setOpen(null)} /> : <Students c={c} st={st} onOpen={setOpen} />}
    </View>
  );
}

// Intrusion alert: checks every 20 seconds for new security alerts.
function AlertBanner({ c, st, onReview }) {
  const [since, setSince] = useState(0);
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let live = true;
    const poll = () => api('GET', `/admin/alerts?since=${since}`).then((r) => live && setInfo(r)).catch(() => {});
    poll();
    const t = setInterval(poll, 20000);
    return () => { live = false; clearInterval(t); };
  }, [since]);
  if (!info || info.count === 0) return null;
  return (
    <View style={st.alert} accessibilityRole="alert">
      <Text style={st.alertText}>⚠ {info.count} security alert{info.count > 1 ? 's' : ''}: {info.latest[0]?.action}</Text>
      <View style={st.rowPlain}>
        <TouchableOpacity style={st.ghost} onPress={() => { setSince(Date.now()); onReview(); }}><Text style={st.ghostText}>Review</Text></TouchableOpacity>
        <TouchableOpacity style={st.ghost} onPress={() => setSince(Date.now())}><Text style={st.ghostText}>Dismiss</Text></TouchableOpacity>
      </View>
    </View>
  );
}

function Students({ c, st, onOpen }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const t = setTimeout(() => api('GET', '/admin/students?q=' + encodeURIComponent(q)).then((r) => { setList(r); setError(''); }).catch((e) => setError(e.message)), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <View style={{ flex: 1 }}>
      <TextInput style={[st.input, st.pad2]} placeholder="Search name or student no." placeholderTextColor={c.muted} value={q} onChangeText={setQ} autoCapitalize="none" accessibilityLabel="Search students" />
      {!!error && <Text style={[st.error, st.pad2]}>{error}</Text>}
      <FlatList data={list} keyExtractor={(s) => String(s.id)} contentContainerStyle={st.pad2}
        ListEmptyComponent={<Text style={st.muted}>No students found.</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={st.card} onPress={() => onOpen(item.id)}>
            <Text style={st.strong}>{item.lastName}, {item.firstName}{item.locked ? '  🔒' : ''}</Text>
            <Text style={st.muted}>{item.studentNo} · {item.course}, year {item.yearLevel}</Text>
          </TouchableOpacity>
        )} />
    </View>
  );
}

function StudentDetail({ c, st, id, onBack }) {
  const [data, setData] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [term, setTerm] = useState('2026-2027 1st');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    setData(await api('GET', `/admin/students/${id}/enrollments`));
    setSubjects(await api('GET', '/admin/subjects'));
  }, [id]);
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load]);
  const doit = async (fn, ok) => { setErr(''); setMsg(''); try { await fn(); setMsg(ok); await load(); } catch (e) { setErr(e.message); } };
  const ask = (title, text, fn) => Alert.alert(title, text, [{ text: 'Cancel', style: 'cancel' }, { text: 'Yes', style: 'destructive', onPress: fn }]);
  if (!data) return <ActivityIndicator style={{ marginTop: 40 }} color={c.accent} />;
  const s = data.student;
  return (
    <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onBack}><Text style={[st.link]}>← All students</Text></TouchableOpacity>
      <Text style={st.h1}>{s.firstName} {s.lastName}</Text>
      <Text style={st.muted}>{s.studentNo} · {s.course}, year {s.yearLevel}</Text>
      {!!err && <Text style={st.error}>{err}</Text>}{!!msg && <Text style={st.okText}>{msg}</Text>}
      <View style={st.card}>
        <Text style={st.h2}>Enrollments and grades</Text>
        {data.enrollments.length === 0 && <Text style={st.muted}>Not enrolled in anything yet.</Text>}
        {data.enrollments.map((e) => (
          <GradeRow key={e.id} st={st} c={c} e={e}
            onSave={(g) => doit(() => api('PUT', `/admin/enrollments/${e.id}/grade`, { grade: g }), 'Grade saved and logged.')}
            onRemove={() => ask('Remove subject', `Remove ${e.code}?`, () => doit(() => api('DELETE', `/admin/enrollments/${e.id}`), 'Removed.'))} />
        ))}
      </View>
      <View style={st.card}>
        <Text style={st.h2}>Enroll in a subject</Text>
        <Text style={st.label}>Term</Text>
        <TextInput style={st.input} value={term} onChangeText={setTerm} />
        {subjects.map((x) => (
          <TouchableOpacity key={x.id} style={st.row} onPress={() => doit(() => api('POST', '/admin/enrollments', { studentId: s.id, subjectId: x.id, term }), `Enrolled in ${x.code}.`)}>
            <Text style={[st.strong, { flex: 1 }]}>{x.code} <Text style={st.muted}>{x.title}</Text></Text>
            <Text style={st.link}>Enroll</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={st.card}>
        <TouchableOpacity style={st.ghost} onPress={() => doit(() => api('POST', `/admin/students/${s.id}/unlock`), 'Account unlocked.')}><Text style={st.ghostText}>Unlock account</Text></TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function GradeRow({ st, c, e, onSave, onRemove }) {
  const [v, setV] = useState(e.grade === null ? '' : String(e.grade));
  useEffect(() => setV(e.grade === null ? '' : String(e.grade)), [e.grade]);
  const changed = v !== (e.grade === null ? '' : String(e.grade));
  return (
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <Text style={st.strong}>{e.code}</Text>
        <Text style={st.muted}>{e.term}</Text>
      </View>
      <TextInput style={[st.input, st.gradeIn]} value={v} onChangeText={setV} keyboardType="decimal-pad" accessibilityLabel={`Grade for ${e.code}`} />
      <TouchableOpacity style={[st.small, !changed && st.disabled]} disabled={!changed} onPress={() => onSave(v.trim() === '' ? null : Number(v))}><Text style={st.primaryText}>Save</Text></TouchableOpacity>
      <TouchableOpacity onPress={onRemove} accessibilityLabel={`Remove ${e.code}`}><Text style={[st.link, { color: c.danger, paddingLeft: 8 }]}>✕</Text></TouchableOpacity>
    </View>
  );
}

function Audit({ c, st }) {
  const [rows, setRows] = useState([]);
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [chain, setChain] = useState('');
  useEffect(() => { api('GET', `/admin/audit?limit=100${alertsOnly ? '&alerts=1' : ''}`).then(setRows).catch(() => {}); }, [alertsOnly]);
  return (
    <FlatList data={rows} keyExtractor={(r) => String(r.id)} contentContainerStyle={st.pad2}
      ListHeaderComponent={
        <View style={{ marginBottom: 8 }}>
          <View style={st.rowPlain}>
            <TouchableOpacity style={st.ghost} onPress={() => setAlertsOnly(!alertsOnly)}><Text style={st.ghostText}>{alertsOnly ? 'Showing alerts' : 'Show alerts only'}</Text></TouchableOpacity>
            <TouchableOpacity style={st.ghost} onPress={async () => { const r = await api('GET', '/admin/audit/verify'); setChain(r.ok ? `Log intact (${r.count} entries)` : `Tampering at entry ${r.badId}`); }}><Text style={st.ghostText}>Verify integrity</Text></TouchableOpacity>
          </View>
          {!!chain && <Text style={chain.startsWith('Log') ? st.okText : st.error}>{chain}</Text>}
        </View>}
      renderItem={({ item }) => (
        <View style={[st.card, item.severity === 'alert' && { borderColor: c.danger }]}>
          <Text style={st.strong}>{item.action} <Text style={st.muted}>· {item.actor}</Text></Text>
          <Text style={st.muted}>{item.details}</Text>
          <Text style={st.hint}>{new Date(item.ts).toLocaleString()}</Text>
        </View>
      )} />
  );
}

const makeStyles = (c) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 24 : 44 },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, backgroundColor: '#1f513e', gap: 8 },
  brand: { fontSize: 18, fontWeight: '700', color: '#fffefa', fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif' },
  h1: { fontSize: 26, fontWeight: '700', color: c.ink, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif' },
  h2: { fontSize: 18, fontWeight: '700', color: c.ink, marginBottom: 8, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif' },
  muted: { color: c.muted, fontSize: 14 }, hint: { color: c.muted, fontSize: 12, marginBottom: 6 },
  strong: { color: c.ink, fontWeight: '600', fontSize: 16 },
  label: { color: c.ink, fontWeight: '600', marginTop: 12, marginBottom: 4 },
  input: { backgroundColor: c.card, color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: 8, padding: 12, fontSize: 16 },
  error: { color: c.danger, fontWeight: '600', marginVertical: 8 }, okText: { color: c.ok, fontWeight: '600', marginVertical: 8 },
  loginWrap: { padding: 24, paddingTop: 48 },
  primary: { backgroundColor: c.accent, borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 20 },
  primaryText: { color: c.onAccent, fontWeight: '700', fontSize: 15 },
  small: { backgroundColor: c.accent, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12, marginLeft: 8 },
  disabled: { opacity: 0.4 },
  ghost: { borderWidth: 1, borderColor: c.line, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, alignSelf: 'flex-start', marginRight: 8, marginTop: 4 },
  ghostText: { color: c.ink, fontWeight: '600' }, link: { color: c.accent, fontWeight: '700', paddingVertical: 8 },
  pad: { padding: 20, paddingBottom: 28 }, pad2: { paddingHorizontal: 16, paddingTop: 12 },
  card: { backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderTopWidth: 3, borderTopColor: c.accent, borderRadius: 7, padding: 16, marginTop: 14 },
  noteCard: { backgroundColor: c.warnBg, borderColor: c.warnBg, borderTopColor: '#d6b64f' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.line },
  rowPlain: { flexDirection: 'row', flexWrap: 'wrap' },
  gradeText: { fontSize: 20, fontWeight: '700', color: c.ink, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif' },
  gradeIn: { width: 76, padding: 8, textAlign: 'right' },
  gwaBox: { backgroundColor: c.accent, borderRadius: 7, padding: 20, marginTop: 18, alignItems: 'flex-start' },
  gwaNum: { fontSize: 52, fontWeight: '700', color: c.onAccent, fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif' },
  eyebrow: { color: c.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 6 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  bottomNav: { flexDirection: 'row', backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 20 : 8 },
  bottomItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 5, gap: 2 },
  bottomItemOn: { borderTopWidth: 3, borderTopColor: c.accent, backgroundColor: c.card, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  bottomIcon: { color: c.muted, fontSize: 20, lineHeight: 23 },
  bottomText: { color: c.muted, fontSize: 11, fontWeight: '600' },
  bottomTextOn: { color: c.accent },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  alert: { backgroundColor: c.warnBg, borderBottomWidth: 1, borderBottomColor: c.warn, padding: 12 },
  alertText: { color: c.warn, fontWeight: '700' },
  tabOn: { borderBottomColor: c.accent }, tabText: { color: c.muted, fontWeight: '600' }, tabTextOn: { color: c.ink },
});
