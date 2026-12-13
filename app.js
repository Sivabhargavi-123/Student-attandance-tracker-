let db = Store.empty(), month = today().slice(0, 7), date = today(), individual = false, editSlot = null, editSub = null, draft = null, photoUrl = '', names = null, eff = '', ocrMsg = '';
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const BRANCHES = ['CSE','CSE (AI & ML)','CSE (Data Science)','ECE','EEE','Mechanical','Civil','Other'];
const app = document.getElementById('app'), nav = document.getElementById('nav');

function today(d = new Date()) {
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const opts = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}" ${v == sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const field = (label, name, type, val = '', extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(val)}" required ${extra}></label>`;
const begin = () => [db.settings.join, db.settings.start].sort()[1];
const overlap = (a, b) => a.from < b.to && b.from < a.to;
const subject = id => db.subjects.find(s => s.id === id);

// Saved marks keep a snapshot, so timetable edits never rewrite past attendance.
function classesOn(d) {
  const saved = Object.values(db.records).filter(r => r.date === d);
  const wd = new Date(d + 'T12:00').getDay();
  const planned = db.slots.filter(s => s.day == wd && !(s.eff && d < s.eff) && !(s.until && d >= s.until) && !saved.some(r => r.slot === s.id || overlap(r, s)))
    .map(s => ({ date: d, slot: s.id, sub: s.sub, name: subject(s.sub).name, type: subject(s.sub).type,
      from: s.from, to: s.to, period: s.period, units: s.units, s: null }));
  return [...saved, ...planned].sort((a, b) => a.from.localeCompare(b.from));
}

function mark(c, status) {
  const key = c.date + '|' + c.slot; // one entry per class per date: no duplicates
  const old = db.records[key]?.s || null;
  if (old === status) return;
  if (status) db.records[key] = { ...c, s: status }; else delete db.records[key];
  db.history.splice(500); db.history.unshift({ at: new Date().toLocaleString(), date: c.date, name: `${c.name} (${c.from})`, from: old, to: status, prior: c.date < today() });
}

function stats() {
  const subs = {}, total = { a: 0, c: 0 };
  db.subjects.forEach(s => subs[s.id] = { name: s.name, type: s.type, a: 0, c: 0 });
  Object.values(db.records).forEach(r => {
    if (r.date < begin() || r.date > today() || db.holidays[r.date] || r.s === 'C') return;
    const x = subs[r.sub] ||= { name: r.name, type: r.type, a: 0, c: 0 };
    for (const t of [x, total]) { t.c += r.units; if (r.s === 'P') t.a += r.units; }
  });
  return { subs: Object.values(subs), total };
}

function pending() {
  let n = 0;
  if (!db.settings.start) return n;
  for (let d = new Date(begin() + 'T12:00'); today(d) <= today(); d.setDate(d.getDate() + 1))
    if (!db.holidays[today(d)]) n += classesOn(today(d)).filter(c => !c.s).length;
  return n;
}

function card(title, { a, c }, min = 40) {
  const pct = c ? 100 * a / c : 0, low = c && 100 * a < min * c;
  let state = 'No classes yet', note = '';
  if (c) {
    state = low ? 'Requirement not satisfied' : 'Requirement satisfied';
    note = low ? `Attend the next ${Math.ceil((min * c - 100 * a) / (100 - min))} classes to reach ${min}%.` : `You can miss ${Math.floor((100 * a - min * c) / min)} more and stay at ${min}%.`;
  }
  if (c && min === 75) state = !low ? 'Meets the overall attendance requirement' : 100 * a >= 65 * c ? 'Eligible for condonation consideration. Principal approval required.' : 'Shortage: not eligible for condonation';
  return `<div class="card ${low ? 'warn' : ''}"><b>${title}</b><p class="big">${c ? pct.toFixed(2) + '%' : '--'}</p>
    <div class="bar ${low ? 'low' : ''}"><i style="width:${pct}%"></i><b style="left:${min}%"></b></div>
    <div>Conducted ${c}, attended ${a}, missed ${c - a}. Minimum ${min}%.</div><b>${state}</b><br><small>${note}</small></div>`;
}
function report() {
  const { subs, total } = stats(), short = subs.filter(x => x.c && 100 * x.a < 40 * x.c);
  return `${card('Overall aggregate', total, 75)}${short.length ? `<p class="card warn">Below 40% in: ${short.map(x => esc(x.name)).join(', ')}</p>` : ''}
    <small>Attendance alone does not guarantee examination eligibility.</small>
    ${['Theory','Practical'].map(t => `<h2>${t === 'Theory' ? 'Theory subjects' : 'Laboratories'}</h2>` + (subs.filter(x => x.type === t).map(x => card(esc(x.name), x)).join('') || '<p>None added.</p>')).join('')}`;
}
function grid() {
  const live = db.slots.filter(x => !x.until), times = [...new Set(live.map(x => x.from + '–' + x.to))].sort();
  return !live.length ? '' : `<div class="scroll"><table><tr><th>Day</th>${times.map((t, i) => `<th>P${i + 1}<br>${t}</th>`).join('')}</tr>
    ${DAYS.map((d, n) => `<tr><th>${d.slice(0, 3)}</th>${times.map(t => `<td>${live.filter(x => x.day == n && x.from + '–' + x.to === t).map(x => esc(subject(x.sub).name)).join('')}</td>`).join('')}</tr>`).slice(1).join('')}</table></div>`;
}

const views = {
  welcome: () => `<h1>Welcome to GPREC Smart Attendance Tracker</h1><p>Track theory and lab attendance, period by period.</p>
    ${Store.cloud ? `<form id="login" class="card">${field('Email','email','email')}${field('Password','password','password')}<button>Log in</button></form><a class="btn alt" href="#signup">New Student Registration</a>`
    : '<p class="card warn">Firebase is not configured, so login is off.</p><a class="btn" href="#signup">Try demo mode (this tab only)</a>'}`,
  signup: () => `<h2>New student account</h2><form id="signup" class="card">${Store.cloud ? field('Email','email','email') + field('Password','password','password','','minlength="6" autocomplete="new-password"') : '<p>Demo mode: no account is created.</p>'}<button>Continue</button></form>`,
  profile: () => { const p = db.profile || {}; return `<form id="profile">
    <div class="card"><h2>Student Information</h2>${field('Student Name','name','text',p.name)}${field('Roll Number','roll','text',p.roll,'pattern="[A-Za-z0-9]{6,15}" title="6 to 15 letters and digits"')}
    <label>Branch<select name="branch">${opts(BRANCHES.map(b => [b, b]), p.branch)}</select></label>
    <label>Year<select name="year">${opts([1,2,3,4].map(n => [n, n]), p.year)}</select></label><label>Semester<select name="sem">${opts([1,2].map(n => [n, n]), p.sem)}</select></label></div>
    <div class="card"><h2>College Details</h2>${field('College Joining Date','join','date',db.settings.join)}${field('Semester Starting Date','start','date',db.settings.start)}</div>
    <div class="card"><h2>Attendance Information</h2><p>Each subject: minimum 40%.<br>Overall aggregate: minimum 75%.<br>65% to below 75%: condonation consideration, Principal approval required.<br>Below 65%: never condoned.</p></div>
    <button>Save profile</button></form>${db.profile ? '<button class="A" data-act="logout">Log out</button>' : ''}`; },
  dashboard: () => `<h2>${esc(db.profile.name)} (${esc(db.profile.roll)})</h2><p>${DAYS[new Date().getDay()]}, ${today()}</p>
    <div class="card"><b>Today's classes</b>${classesOn(today()).map(c => `<div>${c.from} ${esc(c.name)}: ${db.holidays[today()] ? 'Holiday' : { P: 'Present', A: 'Absent', C: 'Cancelled' }[c.s] || 'Pending'}</div>`).join('') || '<div>None scheduled.</div>'}
    <button data-open="${today()}">Mark attendance</button></div><p>Pending classes so far: ${pending()}</p>${report()}`,
  summary: () => `<h2>Attendance summary</h2>${report()}`,
  mark: () => {
    if (!db.settings.start) return '<p class="card"><a href="#settings">Set your college dates first.</a></p>';
    const list = classesOn(date), off = db.holidays[date], log = db.history.filter(h => h.date === date);
    const word = s => ({ P: 'Present', A: 'Absent', C: 'Cancelled' }[s] || 'Pending');
    const btn = (i, s) => `<button data-i="${i}" data-s="${s}" class="${list[i].s === s ? s : 'alt'}">${word(s)}</button>`;
    return `<h2>Daily attendance</h2><p>For an earlier day, pick its date, or <a href="#previous">add many previous days</a>.</p><label>Date<input type="date" id="date" value="${date}" min="${begin()}" max="${today()}"></label>
    <label><input type="checkbox" id="holiday" ${off ? 'checked' : ''}>Holiday (not counted)</label>
    ${off ? '<p class="card">Holiday: nothing on this date is counted.</p>' : !list.length ? '<p class="card">No classes on this day. Check your <a href="#timetable">timetable</a>.</p>' : `
    <button data-all="P" class="P">Full Day Present</button><button data-all="A" class="A">Full Day Absent</button>
    <button data-act="ind" class="alt">Mark Individual Classes</button>
    ${list.map((c, i) => `<div class="card"><b>${esc(c.name)}</b> (${c.type})<br>Period ${c.period}, ${c.from}–${c.to}, counts as ${c.units}<br>Status: <b>${word(c.s)}</b>
      ${individual ? `<div>${btn(i,'P')}${btn(i,'A')}${btn(i,'C')}</div>` : ''}</div>`).join('')}
    <small>Full-day buttons leave cancelled classes excluded. Tap a selected status again to return it to Pending.</small>`}
    <h2>Change history</h2>${log.map(h => `<div class="card">${esc(h.name)}: ${h.from || h.to ? word(h.from) + ' to ' + word(h.to) : ''}<br><small>${esc(h.at)}</small></div>`).join('') || '<p>No changes for this date.</p>'}`;
  },
  previous: () => !db.settings.start ? views.mark() : `<h2>Add previous attendance</h2><form id="range" class="card">
    ${field('From','a','date','',`min="${begin()}" max="${today()}"`)}${field('To','b','date','',`min="${begin()}" max="${today()}"`)}
    <label>Apply<select name="s">${opts([['P','Full Day Present'],['A','Full Day Absent'],['H','Holiday / No Classes']])}</select></label><button>Apply to these dates</button></form>
    <p>Present and Absent fill only pending classes. To edit one day or mark classes individually, use <a href="#mark">Attendance</a>.</p>`,
  history: () => {
    const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
    const cells = Array.from({ length: days }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, '0')}`, r = Object.values(db.records).filter(x => x.date === d);
      const cls = db.holidays[d] ? 'C' : r.some(x => x.s === 'A') ? 'A' : r.some(x => x.s === 'P') ? 'P' : 'alt';
      return `<button class="${cls} ${d === date ? 'on' : ''}" data-day="${d}">${i + 1}</button>`;
    }).join('');
    const sel = classesOn(date), inRange = date >= begin() && date <= today();
    return `<h2>${new Date(y, m - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</h2>
    <button class="alt" data-move="-1">Previous</button><button class="alt" data-move="1">Next</button>
    <div class="cal">${['S','M','T','W','T','F','S'].map(d => `<b>${d}</b>`).join('')}${'<span></span>'.repeat(first)}${cells}</div>
    <p>Green: present. Red: at least one absence. Grey: holiday.</p><div class="card"><b>${date}</b>
    ${!inRange ? '<p>Outside your attendance period.</p>' : db.holidays[date] ? '<p>Holiday</p>' : sel.map(c => `<div>P${c.period} ${c.from} ${esc(c.name)}: ${{ P: 'Attended', A: 'Missed', C: 'Cancelled' }[c.s] || 'Pending'}</div>`).join('') || '<p>No classes.</p>'}
    ${inRange ? `<button data-open="${date}">Edit this day</button>` : ''}</div><h2>Recent changes</h2>${db.history.slice(0, 20).map(h => `<div class="card">${h.date}: ${esc(h.name)} (${h.from || 'Pending'} to ${h.to || 'Pending'})</div>`).join('')}`;
  },
  timetable: () => {
    const s = subject(editSub) || {}, t = db.slots.find(x => x.id === editSlot) || {};
    const row = (kind, id, text) => `<div class="card">${text}<br><button class="alt" data-edit="${kind}" data-id="${id}">Edit</button><button class="alt" data-del="${kind}" data-id="${id}">Delete</button></div>`;
    const photo = `<div class="card"><label>Upload Your College Timetable<input type="file" id="photo" accept="image/*"></label><p>${esc(ocrMsg)}</p>
    <small>Use a straight, sharp photo with days on the left and times on top. Reading can be wrong, so check every entry. Needs internet.</small></div>`;
    if (draft) return `${photo}<h2>Is this timetable right?</h2>${photoUrl ? `<img src="${photoUrl}" alt="Your timetable photo" style="max-width:100%">` : ''}
    <p>Compare each entry with the photo. Tick it if right; open Edit if wrong.</p><form id="confirm">
    ${field('Use this timetable from','eff','date',eff)}
    ${draft.map((r, i) => `<div class="card row"><b>${DAYS[r.day]}: ${esc(r.name) || 'New class'}</b><br>${r.from || '?'} to ${r.to || '?'}, ${r.type === 'Practical' ? 'Lab' : 'Theory'}
      <label><input type="checkbox" data-k="ok" required ${r.ok ? 'checked' : ''}>This is right</label>
      <details ${r.name && r.from ? '' : 'open'}><summary>Wrong? Edit</summary><label>Day<select data-k="day">${opts(DAYS.map((d, n) => [n, d]), r.day)}</select></label>
      <label>Subject<input data-k="name" required value="${esc(r.name)}"></label><label>Code<input data-k="code" value="${esc(r.code)}"></label>
      <label>Type<select data-k="type">${opts([['Theory','Theory'],['Practical','Practical']], r.type)}</select></label>
      <label>Start<input type="time" data-k="from" required value="${r.from}"></label><label>End<input type="time" data-k="to" required value="${r.to}"></label>
      <label>Counts as<input type="number" data-k="units" min="1" max="6" required value="${r.units}"></label>
      <button type="button" class="alt" data-drop="${i}">Remove</button></details></div>`).join('')}
    <button type="button" class="alt" data-act="addrow">Add missing class</button><button>Confirm and save timetable</button>
    <button type="button" class="alt" data-act="discard">Discard</button></form>`;
    return photo + grid() + `<h2>Manual setup</h2><form id="count" class="card">${field('Number of theory subjects','t','number',0,'min="0" max="12"')}${field('Number of lab subjects','l','number',0,'min="0" max="8"')}<button>Enter names</button></form>
    ${names ? `<form id="names" class="card">${names.map((t, i) => field(`${t === 'Theory' ? 'Theory' : 'Lab'} subject name`, 'n' + i, 'text')).join('')}<button>Add subjects</button></form>` : ''}<h2>${editSub ? 'Edit' : 'Add'} subject</h2><form id="subject" class="card">${field('Subject name','name','text',s.name)}
    <label>Type<select name="type">${opts([['Theory','Theory'],['Practical','Practical']], s.type)}</select></label><button>Save subject</button></form>
    ${db.subjects.map(x => row('sub', x.id, `<b>${esc(x.name)}</b> (${x.type})`)).join('')}
    <h2>${editSlot ? 'Edit' : 'Add'} weekly class</h2>${db.subjects.length ? `<form id="slot" class="card">
    <label>Subject<select name="sub">${opts(db.subjects.map(x => [x.id, `${x.name} (${x.type})`]), t.sub)}</select></label>
    <label>Day<select name="day">${opts(DAYS.map((d, i) => [i, d]), t.day ?? 1)}</select></label>
    ${field('Period number','period','number',t.period || 1,'min="1" max="12"')}
    ${field('Start time','from','time',t.from)}${field('End time','to','time',t.to)}
    ${field('Counts as how many classes (e.g. a lab may be 3)','units','number',t.units || 1,'min="1" max="6"')}
    <button>Save class</button></form>` : '<p>Add a subject first.</p>'}
    ${DAYS.map((d, i) => { const l = db.slots.filter(x => x.day == i && !x.until).sort((a, b) => a.from.localeCompare(b.from));
      return l.length ? `<h2>${d}</h2>` + l.map(x => row('slot', x.id, `Period ${x.period}: <b>${esc(subject(x.sub).name)}</b>, ${x.from}–${x.to}`)).join('') : ''; }).join('')}`;
  },

};

let ready = false;
function render() {
  if (!ready) return;
  let page = location.hash.slice(1);
  if (!views[page]) page = Store.user ? 'dashboard' : 'welcome';
  if (!Store.user && !['welcome','signup'].includes(page)) page = 'welcome';
  if (Store.user && !db.profile) page = 'profile';
  else if (Store.user && ['welcome','signup'].includes(page)) page = 'dashboard';
  app.innerHTML = views[page]();
  nav.hidden = !db.profile;
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.hash === '#' + page));
}
const update = () => { Store.save(db); render(); };

app.addEventListener('submit', e => {
  e.preventDefault();
  const id = e.target.getAttribute('id'), f = Object.fromEntries(new FormData(e.target));
  if (id === 'login') return firebase.auth().signInWithEmailAndPassword(f.email, f.password).catch(x => alert(x.message));
  if (id === 'signup') {
    if (Store.cloud) return firebase.auth().createUserWithEmailAndPassword(f.email, f.password).catch(x => alert(x.message));
    Store.user = { uid: 'demo' }; location.hash = 'profile'; return render();
  }
  if (id === 'profile') {
    const { join, start, ...p } = f;
    if (!p.name.trim() || join > today() || start > today()) return alert('Enter your name, and dates that are not in the future.');
    p.roll = p.roll.toUpperCase();
    const isNew = !db.profile;
    db.profile = p; db.settings = { join, start }; Store.save(db);
    location.hash = isNew ? 'timetable' : 'dashboard'; return render();
  }
  if (id === 'count') { names = [...Array(+f.t).fill('Theory'), ...Array(+f.l).fill('Practical')]; return render(); }
  if (id === 'names') {
    names.forEach((type, i) => { const name = f['n' + i].trim();
      if (name && !db.subjects.some(x => x.type === type && x.name.toLowerCase() === name.toLowerCase())) db.subjects.push({ id: uid(), name, type }); });
    names = null;
  }
  if (id === 'subject') {
    f.name = f.name.trim();
    if (!f.name || db.subjects.some(s => s.id !== editSub && s.type === f.type && s.name.toLowerCase() === f.name.toLowerCase()))
      return alert('Enter a new subject name.');
    if (editSub) Object.assign(subject(editSub), f); else db.subjects.push({ id: uid(), ...f });
    if (editSub) Object.values(db.records).filter(r => r.sub === editSub).forEach(r => Object.assign(r, f));
    editSub = null;
  }
  if (id === 'range') {
    if (f.a > f.b || f.a < begin() || f.b > today()) return alert('Check the date range.');
    if (!confirm(`Apply to ${f.a} through ${f.b}?`)) return;
    for (let d = new Date(f.a + 'T12:00'); today(d) <= f.b; d.setDate(d.getDate() + 1)) {
      const day = today(d);
      if (f.s === 'H') setHoliday(day, true);
      else if (!db.holidays[day]) classesOn(day).filter(c => !c.s).forEach(c => mark(c, f.s));
    }
    alert('Saved for this tab.');
  }
  if (id === 'confirm') {
    readDraft(); eff = f.eff;
    if (!draft.length || draft.some(r => !r.name.trim() || r.from >= r.to)) return alert('Each class needs a subject and valid times.');
    if (draft.some((r, i) => draft.some((q, j) => i < j && r.day == q.day && overlap(r, q)))) return alert('Two classes overlap.');
    if (!confirm('Save this timetable?')) return;
    db.slots = db.slots.filter(x => !(x.eff && x.eff >= eff));
    db.slots.forEach(x => { if (!x.until || x.until > eff) x.until = eff; });
    [...draft].sort((a, b) => a.from.localeCompare(b.from)).forEach(r => {
      const name = r.name.trim();
      let sub = db.subjects.find(x => x.type === r.type && x.name.toLowerCase() === name.toLowerCase());
      if (!sub) db.subjects.push(sub = { id: uid(), name, type: r.type, code: r.code });
      db.slots.push({ id: uid(), sub: sub.id, day: Number(r.day), from: r.from, to: r.to, units: Number(r.units), eff,
        period: db.slots.filter(x => x.eff === eff && x.day == r.day).length + 1 });
    });
    draft = null; ocrMsg = 'Timetable saved.';
  }
  if (id === 'slot') {
    f.units = Number(f.units);
    if (f.from >= f.to) return alert('End time must be after start time.');
    if (db.slots.some(s => s.id !== editSlot && !s.until && s.day == f.day && overlap(s, f))) return alert('This overlaps another class.');
    if (editSlot) Object.assign(db.slots.find(s => s.id === editSlot), f); else db.slots.push({ id: uid(), ...f });
    editSlot = null;
  }
  update();
});

function readDraft() {
  app.querySelectorAll('.row').forEach((el, i) => el.querySelectorAll('[data-k]').forEach(x => draft[i][x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value));
  eff = app.querySelector('[name=eff]').value;
}
async function enhance(file) {
  const img = await createImageBitmap(file), k = Math.min(3, 2400 / img.width);
  const cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k;
  const g = cv.getContext('2d'); g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}
async function readPhoto(file) {
  photoUrl = URL.createObjectURL(file);
  ocrMsg = 'Reading the photo. This can take a minute...'; render();
  try {
    const { data } = await Tesseract.recognize(await enhance(file), 'eng');
    draft = parseTimetable(data.words);
    ocrMsg = draft.length ? `Found ${draft.length} entries. Check them below.` : 'Could not read the grid. Add classes below or try a clearer photo.';
    eff = db.slots.length ? today() : begin() || today();
  } catch { ocrMsg = 'OCR could not run. Check your internet connection and try again.'; }
  render();
}
function setHoliday(d, on) {
  if (!!db.holidays[d] === on) return;
  if (on) db.holidays[d] = true; else delete db.holidays[d];
  db.history.splice(500); db.history.unshift({ at: new Date().toLocaleString(), date: d, name: on ? 'Holiday added' : 'Holiday removed', from: null, to: null, prior: d < today() });
}
app.addEventListener('change', e => {
  const k = e.target.dataset.k;
  if (draft && k && k !== 'ok') {
    const row = e.target.closest('.row'), i = [...app.querySelectorAll('.row')].indexOf(row);
    readDraft(); draft[i].ok = false; render();
    app.querySelectorAll('.row details')[i].open = true; return;
  }
  if (e.target.id === 'photo' && e.target.files[0]) readPhoto(e.target.files[0]);
  if (e.target.id === 'date') {
    const v = e.target.value;
    if (v >= begin() && v <= today()) date = v; else alert('Pick a date from your start date to today.');
    individual = false; render();
  }
  if (e.target.id === 'holiday') {
    setHoliday(date, e.target.checked);
    update();
  }
});

app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const { all, i, s, act, edit, del, id } = b.dataset;
  const { drop, open, day, move } = b.dataset;
  if (day) { date = day; return render(); }
  if (move) { const [y, m] = month.split('-').map(Number); month = today(new Date(y, m - 1 + Number(move), 1)).slice(0, 7); return render(); }
  if (act === 'logout') { date = today(); draft = names = null; location.hash = 'welcome';
    if (Store.cloud) firebase.auth().signOut(); else { sessionStorage.removeItem(Store.key); Store.user = null; db = Store.empty(); render(); } return; }
  if (open) { date = open; location.hash = 'mark'; }
  else if (drop) { readDraft(); draft.splice(Number(drop), 1); render(); }
  else if (act === 'addrow') { readDraft(); draft.push({ day: 1, name: '', code: '', type: 'Theory', from: '', to: '', units: 1 }); render(); }
  else if (act === 'discard') { draft = null; ocrMsg = ''; render(); }
  else if (all) { if (!confirm(`Mark all classes on ${date} as ${all === 'P' ? 'Present' : 'Absent'}?`)) return; classesOn(date).filter(c => c.s !== 'C').forEach(c => mark(c, all)); individual = false; update(); }
  else if (s) { const c = classesOn(date)[i]; if (c.s && !confirm('Change this saved attendance?')) return; mark(c, c.s === s ? null : s); update(); }
  else if (act === 'ind') { individual = true; render(); }
  else if (edit) { if (edit === 'sub') editSub = id; else editSlot = id; render(); scrollTo(0, 0); }
  else if (del && confirm('Delete from timetable? Past attendance is kept.')) {
    if (del === 'sub') { db.subjects = db.subjects.filter(x => x.id !== id); db.slots = db.slots.filter(x => x.sub !== id); }
    else db.slots = db.slots.filter(x => x.id !== id);
    editSub = editSlot = null; update();
  }
});
addEventListener('hashchange', () => { editSub = editSlot = null; individual = false; render(); scrollTo(0, 0); });
Store.init(data => { db = data; ready = true; render(); });
