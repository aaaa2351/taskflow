'use strict';
/* Tally · data layer: state, persistence, migration and task/project/category actions.
   Classic scripts share one global scope, so store.js, ui.js, views.js and app.js
   are loaded in that order from index.html (works from file:// as well as a server). */

const KEY = 'tally.v2';
const OLD_TALLY = 'tally.v1';
const OLD_FLOW = 'taskmanager_';
const DAY = 864e5;

/* ---------- Helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const pad = n => String(n).padStart(2, '0');
const iso = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const today = () => iso(new Date());
const addDays = n => { const x = new Date(); x.setDate(x.getDate() + n); return iso(x); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const HEX = /^#[0-9a-f]{6}$/i;

/* ---------- Constants ---------- */
const PRIS = ['none', 'low', 'medium', 'high', 'urgent'];
const COLORS = ['#5b5bf0', '#0ea5a4', '#e8590c', '#d6336c', '#2f9e44', '#7048e8'];

const ROUTE_IDS = ['overview', 'today', 'tasks', 'upcoming', 'calendar', 'projects', 'categories', 'completed', 'trash', 'settings'];

const SORTS = [
  ['due', 'Due date'],
  ['priority', 'Priority'],
  ['created', 'Newest first'],
  ['updated', 'Recently updated'],
  ['alpha', 'A to Z']
];

const THEMES = [
  ['auto', 'Match system', 'linear-gradient(135deg,#eef1f7 50%,#0c0e1b 50%)'],
  ['daylight', 'Daylight', '#eef1f7'],
  ['midnight', 'Midnight', '#0c0e1b'],
  ['graphite', 'Graphite', '#151618'],
  ['forest', 'Forest', '#0d1713'],
  ['rose', 'Rose', '#f8edf0'],
  ['slate', 'Slate', '#e9edf2'],
  ['ocean', 'Ocean', '#e9f3f7'],
  ['lavender', 'Lavender', '#f1eefa'],
  ['sand', 'Warm Sand', '#f3ebdd']
];

const DEF_CATS = [['Work', '#4f6bed'], ['Personal', '#e0718a'], ['Education', '#8b5cf6'], ['Health', '#16a34a'], ['Finance', '#d99a0b'], ['Shopping', '#0ea5e9'], ['Other', '#7a8294']]
  .map(([name, color]) => ({ id: 'c_' + name.toLowerCase(), name, color }));

const DEF_SET = {
  name: '',
  theme: 'auto',
  accent: COLORS[0],
  density: 'comfortable',
  sharp: false,
  reduce: false,
  collapsed: false,
  defPri: 'none',
  landing: 'overview',
  sort: 'due',
  expand: false,
  view: 'list'
};

/* ---------- Normalisers (also migrate both legacy formats) ---------- */
function normTask(t) {
  if (!t || typeof t !== 'object' || typeof t.title !== 'string' || !t.title.trim()) return null;

  const pn = t.priority !== undefined ? t.priority : t.pri;
  const priority = typeof pn === 'number'
    ? (PRIS[pn] || 'none')
    : (PRIS.includes(pn) ? pn : 'none');

  const done = !!t.done;

  return {
    id: typeof t.id === 'string' && t.id ? t.id : uid(),
    title: t.title.trim().slice(0, 200),
    desc: String(t.desc ?? t.notes ?? '').slice(0, 2000),
    done,
    priority,
    cat: typeof t.cat === 'string' ? t.cat : '',
    project: typeof t.project === 'string' ? t.project : '',
    due: /^\d{4}-\d\d-\d\d$/.test(t.due) ? t.due : '',
    repeat: ['daily', 'weekly', 'monthly', 'yearly'].includes(t.repeat) ? t.repeat : '',
    subs: (Array.isArray(t.subs) ? t.subs : [])
      .filter(x => x && typeof x.t === 'string' && x.t.trim())
      .slice(0, 50)
      .map(x => ({
        id: typeof x.id === 'string' && x.id ? x.id : uid(),
        t: x.t.trim(),
        d: !!x.d
      })),
    tags: Array.isArray(t.tags)
      ? t.tags.map(s => String(s).trim()).filter(Boolean).slice(0, 20)
      : [],
    created: +t.created || Date.now(),
    updated: +t.updated || +t.created || Date.now(),
    completedAt: done ? (+(t.completedAt ?? t.doneAt) || Date.now()) : null,
    deleted: !!t.deleted
  };
}

const normProject = p => (
  !p || typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name.trim()
) ? null : ({
  id: p.id,
  name: p.name.trim().slice(0, 60),
  desc: String(p.desc ?? '').slice(0, 400),
  color: HEX.test(p.color) ? p.color : COLORS[0],
  start: /^\d{4}-\d\d-\d\d$/.test(p.start) ? p.start : '',
  deadline: /^\d{4}-\d\d-\d\d$/.test(p.deadline) ? p.deadline : '',
  status: ['active', 'hold', 'done'].includes(p.status) ? p.status : 'active'
});

const normCat = c => (
  !c || typeof c.id !== 'string' || typeof c.name !== 'string' || !c.name.trim()
) ? null : ({
  id: c.id,
  name: c.name.trim().slice(0, 40),
  color: HEX.test(c.color) ? c.color : '#7a8294'
});

function normSettings(s) {
  s = s && typeof s === 'object' ? s : {};

  const o = { ...DEF_SET, ...s };

  o.theme = { light: 'daylight', dark: 'graphite' }[o.theme] || o.theme;

  if (!THEMES.some(t => t[0] === o.theme)) o.theme = 'auto';

  o.density = (s.density === 'compact' || s.dense === true)
    ? 'compact'
    : 'comfortable';

  o.sort = { new: 'created' }[o.sort] || o.sort;

  if (!SORTS.some(x => x[0] === o.sort)) o.sort = 'due';

  o.landing = { dashboard: 'overview' }[o.landing] || o.landing;

  if (!ROUTE_IDS.includes(o.landing)) o.landing = 'overview';

  if (!PRIS.includes(o.defPri)) o.defPri = 'none';

  if (!HEX.test(o.accent)) o.accent = COLORS[0];

  o.name = String(o.name || '').slice(0, 40);
  o.view = o.view === 'grid' ? 'grid' : 'list';

  ['sharp', 'reduce', 'collapsed', 'expand'].forEach(k => o[k] = !!o[k]);

  delete o.dense;

  return o;
}

function fromRaw(d) {
  const cats = Array.isArray(d.categories)
    ? d.categories
    : Array.isArray(d.cats)
      ? d.cats
      : null;

  return {
    tasks: (Array.isArray(d.tasks) ? d.tasks : [])
      .map(normTask)
      .filter(Boolean),

    projects: (Array.isArray(d.projects) ? d.projects : [])
      .map(normProject)
      .filter(Boolean),

    cats: (cats || DEF_CATS)
      .map(normCat)
      .filter(Boolean),

    settings: normSettings(d.settings)
  };
}

/* ---------- State ---------- */
let S = {
  tasks: [],
  projects: [],
  cats: [],
  settings: { ...DEF_SET }
};

const ui = {
  f: {
    status: 'open',
    pri: '',
    cat: '',
    proj: '',
    q: ''
  },
  open: new Map(),
  cal: {
    y: new Date().getFullYear(),
    m: new Date().getMonth(),
    sel: today()
  },
  route: 'overview'
};

let bootNotice = '';

const blankTask = o => ({
  id: uid(),
  title: '',
  desc: '',
  done: false,
  priority: 'none',
  cat: '',
  project: '',
  due: '',
  repeat: '',
  subs: [],
  tags: [],
  created: Date.now(),
  updated: Date.now(),
  completedAt: null,
  deleted: false,
  ...o
});

const mkTask = o => blankTask({
  priority: S.settings.defPri,
  ...o
});

/* ---------- Persistence ---------- */
const readJSON = k => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};

function load() {
  const cur = readJSON(KEY);

  if (cur && Array.isArray(cur.tasks)) {
    return fromRaw(cur);
  }

  const a = readJSON(OLD_TALLY);
  const bTasks = readJSON(OLD_FLOW + 'tasks');

  const hasA = a && Array.isArray(a.tasks);
  const hasB = Array.isArray(bTasks);

  if (hasA || hasB) {
    const b = hasB
      ? {
          tasks: bTasks,
          projects: readJSON(OLD_FLOW + 'projects'),
          categories: readJSON(OLD_FLOW + 'categories'),
          settings: readJSON(OLD_FLOW + 'settings')
        }
      : {};

    const ap = hasA && Array.isArray(a.projects) ? a.projects : [];
    const bp = Array.isArray(b.projects) ? b.projects : [];

    bootNotice = 'Your existing task data was carried over.';

    return fromRaw({
      tasks: [...(hasA ? a.tasks : []), ...(b.tasks || [])],

      projects: [
        ...ap,
        ...bp.filter(p => p && !ap.some(x => x.id === p.id))
      ],

      categories: b.categories,

      settings: {
        ...(b.settings || {}),
        ...(hasA ? a.settings : {})
      }
    });
  }

  bootNotice = 'Welcome to Tally. Press N for a new task, Ctrl+K for commands.';

  // Start with a completely empty workspace.
  return {
    tasks: [],
    projects: [],
    cats: [],
    settings: { ...DEF_SET }
  };
}

const payload = () => ({
  v: 2,
  tasks: S.tasks,
  projects: S.projects,
  categories: S.cats,
  settings: S.settings
});

let saveTimer, warned = false;

function flush() {
  clearTimeout(saveTimer);

  try {
    localStorage.setItem(KEY, JSON.stringify(payload()));
  } catch {
    if (!warned) {
      warned = true;
      toast('Storage is full or blocked. Export a backup to avoid losing changes.');
    }
  }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 120);
}

addEventListener('beforeunload', flush);
addEventListener('pagehide', flush);

/* ---------- Queries ---------- */
const live = () => S.tasks.filter(t => !t.deleted);
const find = id => S.tasks.find(t => t.id === id);
const isOver = t => !t.done && !t.deleted && !!t.due && t.due < today();
const catOf = t => S.cats.find(c => c.id === t.cat);
const projOf = t => S.projects.find(p => p.id === t.project);
const taskColor = t => (catOf(t) || projOf(t) || {}).color || 'var(--accent)';

function inStatus(t, k) {
  const T = today();

  return k === 'all' ||
    (k === 'open' ? !t.done :
    k === 'done' ? t.done :
    k === 'today' ? !t.done && t.due === T :
    k === 'upcoming' ? !t.done && t.due > T :
    !t.done && !!t.due && t.due < T);
}

function passes(t, status = ui.f.status) {
  const f = ui.f;

  if (!inStatus(t, status)) return false;
  if (f.pri && t.priority !== f.pri) return false;
  if (f.cat && t.cat !== f.cat) return false;
  if (f.proj && t.project !== f.proj) return false;
  if (!f.q) return true;

  const q = f.q.toLowerCase();
  const c = catOf(t);
  const p = projOf(t);

  return [
    t.title,
    t.desc,
    c && c.name,
    p && p.name,
    ...t.tags,
    ...t.subs.map(s => s.t)
  ].some(s => (s || '').toLowerCase().includes(q));
}

function sortTasks(list, keepDone) {
  const cmp = {
    due: (a, b) =>
      (a.due || '9999').localeCompare(b.due || '9999') ||
      PRIS.indexOf(b.priority) - PRIS.indexOf(a.priority),

    priority: (a, b) =>
      PRIS.indexOf(b.priority) - PRIS.indexOf(a.priority) ||
      (a.due || '9999').localeCompare(b.due || '9999'),

    created: (a, b) => b.created - a.created,
    updated: (a, b) => b.updated - a.updated,
    alpha: (a, b) => a.title.localeCompare(b.title)
  }[S.settings.sort];

  return [...list].sort((a, b) =>
    (keepDone ? 0 : (a.done - b.done)) || cmp(a, b)
  );
}

/* ---------- Undo + commit ---------- */
const snap = () => JSON.stringify({
  tasks: S.tasks,
  projects: S.projects,
  cats: S.cats
});

const undoTo = j => () => {
  const d = JSON.parse(j);
  S.tasks = d.tasks;
  S.projects = d.projects;
  S.cats = d.cats;
  commit('Undone');
};

function commit(msg, undoJson) {
  save();
  render();

  if (msg) {
    toast(msg, undoJson ? undoTo(undoJson) : null);
  }
}

/* ---------- Task actions ---------- */
function nextDue(due, rule) {
  const d = new Date(due + 'T00:00');
  const day = d.getDate();
  const dim = (y, m) => new Date(y, m + 1, 0).getDate();

  if (rule === 'daily') {
    d.setDate(day + 1);
  } else if (rule === 'weekly') {
    d.setDate(day + 7);
  } else if (rule === 'monthly') {
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, dim(d.getFullYear(), d.getMonth())));
  } else {
    d.setDate(1);
    d.setFullYear(d.getFullYear() + 1);
    d.setDate(Math.min(day, dim(d.getFullYear(), d.getMonth())));
  }

  return iso(d);
}

function setDone(t, done) {
  t.done = done;
  t.completedAt = done ? Date.now() : null;
  t.updated = Date.now();

  let msg = done ? 'Task completed' : 'Task reopened';

  if (done) {
    t.subs.forEach(s => s.d = true);

    if (t.repeat && t.due) {
      const nd = nextDue(t.due, t.repeat);

      if (!S.tasks.some(x =>
        !x.deleted &&
        !x.done &&
        x !== t &&
        x.title === t.title &&
        x.repeat === t.repeat &&
        x.due === nd
      )) {
        S.tasks.unshift(blankTask({
          ...t,
          id: uid(),
          done: false,
          completedAt: null,
          due: nd,
          created: Date.now(),
          updated: Date.now(),
          subs: t.subs.map(s => ({
            id: uid(),
            t: s.t,
            d: false
          }))
        }));

        msg = 'Completed. Next one is due ' + nd;
      }
    }
  }

  return msg;
}

function toggleTask(id) {
  const j = snap();
  const t = find(id);
  commit(setDone(t, !t.done), j);
}

function removeTask(id) {
  const j = snap();
  const t = find(id);
  t.deleted = true;
  t.updated = Date.now();
  commit('Moved to Trash', j);
}

function restoreTask(id) {
  const t = find(id);
  t.deleted = false;
  t.updated = Date.now();
  commit('Task restored');
}

function purgeTask(id) {
  confirmBox('Delete this task permanently? This cannot be undone.', () => {
    S.tasks = S.tasks.filter(t => t.id !== id);
    commit('Task deleted permanently');
  });
}

function duplicateTask(id) {
  const t = find(id);

  S.tasks.unshift(blankTask({
    ...t,
    id: uid(),
    title: (t.title + ' (copy)').slice(0, 200),
    done: false,
    completedAt: null,
    created: Date.now(),
    updated: Date.now(),
    subs: t.subs.map(s => ({
      id: uid(),
      t: s.t,
      d: false
    }))
  }));

  commit('Task duplicated');
}

function emptyTrash() {
  const n = S.tasks.filter(t => t.deleted).length;

  confirmBox(
    `Permanently delete all ${n} task${n === 1 ? '' : 's'} in Trash?`,
    () => {
      S.tasks = S.tasks.filter(t => !t.deleted);
      commit('Trash emptied');
    },
    'Empty trash'
  );
}

function clearCompleted() {
  const done = live().filter(t => t.done);

  if (!done.length) return toast('No completed tasks to clear');

  const j = snap();

  done.forEach(t => {
    t.deleted = true;
    t.updated = Date.now();
  });

  commit(`Moved ${done.length} completed to Trash`, j);
}

function isOpen(t) {
  return ui.open.has(t.id)
    ? ui.open.get(t.id)
    : (S.settings.expand && t.subs.length > 0);
}

function toggleOpen(id) {
  ui.open.set(id, !isOpen(find(id)));
  render();
}

function addSub(tid, text) {
  const t = find(tid);

  t.subs.push({
    id: uid(),
    t: text.slice(0, 120),
    d: false
  });

  t.updated = Date.now();
  ui.open.set(tid, true);

  if (t.done) {
    t.done = false;
    t.completedAt = null;
  }

  commit();
}

function delSub(tid, sid) {
  const t = find(tid);

  t.subs = t.subs.filter(s => s.id !== sid);
  t.updated = Date.now();

  commit();
}

function toggleSub(tid, sid) {
  const t = find(tid);
  const s = t.subs.find(x => x.id === sid);

  s.d = !s.d;
  t.updated = Date.now();

  let msg;

  if (t.subs.every(x => x.d) && !t.done) {
    msg = setDone(t, true);
  } else if (!s.d && t.done) {
    t.done = false;
    t.completedAt = null;
  }

  commit(msg);
}

function quickAdd(title, extra = {}) {
  S.tasks.unshift(mkTask({
    title: title.slice(0, 200),
    ...extra
  }));

  commit('Task added');
}

/* ---------- Project / category actions ---------- */
function deleteProject(id) {
  const j = snap();

  S.projects = S.projects.filter(p => p.id !== id);

  S.tasks.forEach(t => {
    if (t.project === id) t.project = '';
  });

  if (ui.f.proj === id) ui.f.proj = '';

  commit('Project deleted', j);
}

function deleteCat(id) {
  const j = snap();

  S.cats = S.cats.filter(c => c.id !== id);

  S.tasks.forEach(t => {
    if (t.cat === id) t.cat = '';
  });

  if (ui.f.cat === id) ui.f.cat = '';

  commit('Category deleted', j);
}

/* ---------- Import / export ---------- */
function download(name, text, type) {
  const a = document.createElement('a');

  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;

  document.body.append(a);
  a.click();
  a.remove();

  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportJSON() {
  download(
    `tally-backup-${today()}.json`,
    JSON.stringify(payload(), null, 2),
    'application/json'
  );

  toast('Backup downloaded');
}

function exportCSV() {
  const q = v => {
    let s = String(v ?? '');

    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;

    return '"' + s.replace(/"/g, '""') + '"';
  };

  const head = [
    'Title',
    'Description',
    'Status',
    'Priority',
    'Category',
    'Project',
    'Due',
    'Repeats',
    'Tags',
    'Subtasks',
    'Completed'
  ];

  const rows = live().map(t => [
    t.title,
    t.desc,
    t.done ? 'done' : 'open',
    t.priority,
    (catOf(t) || {}).name,
    (projOf(t) || {}).name,
    t.due,
    t.repeat,
    t.tags.join(';'),
    t.subs.map(s => (s.d ? '[x] ' : '[ ] ') + s.t).join(' | '),
    t.completedAt ? iso(t.completedAt) : ''
  ]);

  download(
    `tally-tasks-${today()}.csv`,
    [head, ...rows].map(r => r.map(q).join(',')).join('\n'),
    'text/csv'
  );

  toast('CSV downloaded');
}

function importFile(file) {
  if (!file) return;

  file.text().then(txt => {
    let d;

    try {
      d = JSON.parse(txt);
    } catch {
      return toast('That file is not valid JSON');
    }

    if (!d || !Array.isArray(d.tasks)) {
      return toast('That file is not a Tally or Taskflow backup');
    }

    const next = fromRaw(d);

    confirmBox(
      `Replace your tasks, projects and categories with this backup (${next.tasks.length} tasks, ${next.projects.length} projects)? Your settings stay as they are.`,
      () => {
        S.tasks = next.tasks;
        S.projects = next.projects;
        S.cats = next.cats;
        ui.f.proj = ui.f.cat = '';

        commit('Backup restored');
      },
      'Restore'
    );
  }).catch(() => toast('Could not read that file'));
}

function clearAllData() {
  confirmBox(
    'Delete all tasks and projects? Categories and settings are kept.',
    () => {
      S.tasks = [];
      S.projects = [];
      ui.f.proj = '';

      commit('Data cleared');
    },
    'Delete everything'
  );
}

function resetApp() {
  confirmBox(
    'Reset Tally to an empty workspace? All tasks, projects, categories and settings will be cleared.',
    () => {
      S = {
        tasks: [],
        projects: [],
        cats: [],
        settings: { ...DEF_SET }
      };

      ui.f = {
        status: 'open',
        pri: '',
        cat: '',
        proj: '',
        q: ''
      };

      $('#search').value = '';

      applySettings();
      commit('Tally was reset');
    },
    'Reset'
  );
}