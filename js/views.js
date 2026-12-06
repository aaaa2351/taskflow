'use strict';
/* Tally · page views. Each view returns a DOM node; render() in app.js mounts it. */

const greet = () => { const hr = new Date().getHours(); return hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; };
const STATUS = [['open', 'Open'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['done', 'Done'], ['all', 'All']];
const newTaskPreset = () => {
  if (ui.route === 'tasks') return { project: ui.f.proj, cat: ui.f.cat, due: ui.f.status === 'today' ? today() : '' };
  if (ui.route === 'today') return { due: today() };
  if (ui.route === 'calendar') return { due: ui.cal.sel };
  return {};
};
const projStats = p => { const ts = live().filter(t => t.project === p.id), d = ts.filter(t => t.done).length; return { ts, d, p: pct(d, ts.length) }; };
const progress = (v, color) => h('div', { class: 'prog', role: 'progressbar', 'aria-valuenow': String(v), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `width:${v}%` + (color ? `;background:${color}` : '') }));
function ring(p, done, tot) {                       // numbers only, so innerHTML is safe here
  const C = 2 * Math.PI * 54, w = h('div', { class: 'ringw', role: 'img', 'aria-label': `${p}% complete, ${done} of ${tot} tasks done` });
  w.innerHTML = `<svg class="rsvg" viewBox="0 0 120 120" aria-hidden="true"><circle class="rb" cx="60" cy="60" r="54"/><circle class="rf" cx="60" cy="60" r="54" style="stroke-dasharray:${(C * p / 100).toFixed(1)} ${C.toFixed(1)}"/></svg><div class="rt"><b>${p}%</b><span>${done} of ${tot} done</span></div>`;
  return w;
}
const quickForm = (placeholder, onAdd, withColor) => {
  const input = h('input', { placeholder, maxlength: 60, required: true, 'aria-label': placeholder, autocomplete: 'off', 'data-fid': 'qf' });
  const color = withColor ? h('input', { type: 'color', value: withColor, 'aria-label': 'Colour' }) : null;
  return h('form', { class: 'card pf', onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (v) onAdd(v, color && color.value); } },
    input, color, h('button', { class: 'btn solid' }, icon('plus'), 'Add'));
};
const linkTasks = q => { location.hash = '#/tasks?' + q; };

const V = {
  /* ---------- Overview ---------- */
  overview() {
    const L = live(), open = L.filter(t => !t.done), T = today();
    const od = open.filter(t => t.due && t.due < T).length, dt = open.filter(t => t.due === T).length;
    const wk = L.filter(t => t.done && t.completedAt && Date.now() - t.completedAt < 7 * DAY).length, tot = L.length, done = tot - open.length;
    const n = S.settings.name.trim();
    if (!tot && !S.projects.length) return h('div', {}, empty('check', 'Your workspace is empty', 'Create your first task to start tracking progress.',
      h('button', { class: 'btn solid', onclick: () => openTask(null) }, icon('plus'), 'Create a task'), h('button', { class: 'btn', onclick: () => openProject() }, 'Create a project')));
    const days = [...Array(7)].map((_, i) => { const d = addDays(i - 6); return [d, L.filter(t => t.completedAt && iso(t.completedAt) === d).length]; });
    const mx = Math.max(1, ...days.map(d => d[1]));
    const stat = (v, l, hot) => h('div', { class: 'stat' + (hot ? ' hot' : '') }, h('b', {}, String(v)), h('span', {}, l));
    const rev = [...PRIS].reverse();
    return h('div', {},
      h('div', { class: 'greet' }, h('h2', {}, `${greet()}${n ? ', ' + n : ''}`), h('p', { class: 'sub' }, `${dt ? dt + ' due today' : 'Nothing due today'}${od ? `, ${od} overdue` : ''}.`)),
      h('section', { class: 'hero', 'aria-label': 'Progress' }, ring(pct(done, tot), done, tot),
        h('div', { class: 'stats' }, stat(open.length, 'Open tasks'), stat(dt, 'Due today'), stat(od, 'Overdue', od > 0), stat(wk, 'Done this week'))),
      h('div', { class: 'cols' },
        h('section', { class: 'card' }, h('h3', {}, 'Up next'), taskList(sortTasks(open).slice(0, 5), { noGrid: true, empty: h('p', { class: 'sub' }, 'All clear. Add a task to plan your next move.') })),
        h('section', { class: 'card' }, h('h3', {}, 'Projects'), S.projects.length
          ? h('ul', { class: 'pl' }, S.projects.map(p => { const s = projStats(p); return h('li', {}, h('a', { href: '#/tasks?p=' + encodeURIComponent(p.id) },
              h('span', { class: 'r' }, h('span', { class: 'pj', style: `--pc:${p.color}` }, h('i'), p.name), h('small', {}, `${s.d}/${s.ts.length}`)), progress(s.p, p.color))); }))
          : h('p', { class: 'sub' }, 'No projects yet. Group related tasks together.'))),
      h('div', { class: 'cols even' },
        h('section', { class: 'card' }, h('h3', {}, 'Completed this week'), h('div', { class: 'week' }, days.map(([d, c]) =>
          h('div', {}, h('span', {}, String(c)), h('i', { style: `height:${c / mx * 80}px`, title: `${d}: ${c}` }), h('span', {}, new Date(d + 'T00:00').toLocaleDateString(undefined, { weekday: 'short' })))))),
        h('section', { class: 'card' }, h('h3', {}, 'Open tasks by priority'), rev.map(p => {
          const c = open.filter(t => t.priority === p).length;
          return h('div', { class: 'row2' }, h('span', { class: 'lab' }, cap(p)), progress(pct(c, open.length), 'var(--pc-' + p + ')'), h('b', {}, String(c)));
        }))));
  },

  /* ---------- Today (focus view) ---------- */
  today() {
    const L = live(), T = today();
    const dueT = sortTasks(L.filter(t => !t.done && t.due === T)), ov = sortTasks(L.filter(isOver)), nod = sortTasks(L.filter(t => !t.done && !t.due));
    const dn = L.filter(t => t.done && t.completedAt && iso(t.completedAt) === T), tot = dueT.length + dn.length;
    return h('div', {},
      h('div', { class: 'card' }, h('div', { class: 'row2' }, h('b', {}, 'Daily progress'), progress(pct(dn.length, tot)), h('span', {}, `${dn.length}/${tot}`))),
      h('form', { class: 'qa', onsubmit: e => { e.preventDefault(); const i = e.target.q; if (i.value.trim()) quickAdd(i.value.trim(), { due: T }); } },
        h('input', { name: 'q', placeholder: 'Quick add a task for today', 'aria-label': 'Quick add for today', maxlength: 200, autocomplete: 'off', 'data-fid': 'qa' }),
        h('button', { class: 'btn solid' }, icon('plus'), 'Add')),
      section('Overdue', ov), section('Today', dueT), section('No deadline', nod), section('Completed today', dn),
      (ov.length || dueT.length || nod.length || dn.length) ? null : empty('sun', 'A clear day', 'Add a task above to get started.'));
  },

  /* ---------- Tasks ---------- */
  tasks() {
    const f = ui.f, set = (k, v) => { f[k] = v; render(); };
    const list = sortTasks(live().filter(t => passes(t)));
    const active = f.pri || f.cat || f.proj || f.q || f.status !== 'open';
    return h('div', {},
      h('form', { class: 'qa', onsubmit: e => { e.preventDefault(); const i = e.target.q; if (i.value.trim()) quickAdd(i.value.trim(), { project: f.proj, cat: f.cat, due: f.status === 'today' ? today() : '' }); } },
        h('input', { name: 'q', placeholder: 'Quick add a task and press Enter', 'aria-label': 'Quick add task', maxlength: 200, autocomplete: 'off', 'data-fid': 'qa' }),
        h('button', { class: 'btn solid' }, icon('plus'), 'Add')),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Status' }, STATUS.map(([k, l]) =>
        h('button', { type: 'button', class: 'chip' + (f.status === k ? ' on' : ''), 'aria-pressed': String(f.status === k), 'data-fid': 'chip:' + k, onclick: () => set('status', k) },
          l, h('small', {}, String(live().filter(t => passes(t, k)).length))))),
      h('div', { class: 'tools' },
        sel([['', 'All priorities'], ...PRIS.filter(p => p !== 'none').map(p => [p, cap(p)])], f.pri, v => set('pri', v), 'Filter by priority'),
        sel([['', 'All categories'], ...S.cats.map(c => [c.id, c.name])], f.cat, v => set('cat', v), 'Filter by category'),
        sel([['', 'All projects'], ...S.projects.map(p => [p.id, p.name])], f.proj, v => set('proj', v), 'Filter by project'),
        sel(SORTS.map(([v, l]) => [v, 'Sort: ' + l]), S.settings.sort, v => { S.settings.sort = v; save(); render(); }, 'Sort by'),
        h('button', { type: 'button', class: 'btn', 'aria-label': S.settings.view === 'list' ? 'Switch to grid layout' : 'Switch to list layout', 'data-fid': 'layout',
          onclick: () => { S.settings.view = S.settings.view === 'list' ? 'grid' : 'list'; save(); render(); } },
          icon(S.settings.view === 'list' ? 'grid' : 'rows'), S.settings.view === 'list' ? 'Grid' : 'List'),
        active ? h('button', { type: 'button', class: 'btn ghost', onclick: () => { Object.assign(f, { status: 'open', pri: '', cat: '', proj: '', q: '' }); $('#search').value = ''; render(); } }, 'Clear filters') : null),
      taskList(list, { empty: empty('list', f.q ? 'No matches' : f.status === 'done' ? 'Nothing completed yet' : 'No matching tasks', 'Try clearing the filters, or add a task in the box above.') }));
  },

  /* ---------- Upcoming ---------- */
  upcoming() {
    const L = live().filter(t => !t.done && t.due), t0 = today();
    const groups = [['Overdue', t => t.due < t0], ['Today', t => t.due === t0], ['Tomorrow', t => t.due === addDays(1)],
      ['This week', t => t.due > addDays(1) && t.due <= addDays(7)], ['Next week', t => t.due > addDays(7) && t.due <= addDays(14)], ['Later', t => t.due > addDays(14)]];
    const out = groups.map(([n, fn]) => section(n, sortTasks(L.filter(fn)))).filter(Boolean);
    return out.length ? h('div', {}, out) : empty('clock', 'No upcoming deadlines', 'Tasks with due dates will be grouped here.');
  },

  /* ---------- Calendar ---------- */
  calendar() {
    const { y, m } = ui.cal, first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay()), T = today();
    const nav = d => { if (d === 0) ui.cal = { y: new Date().getFullYear(), m: new Date().getMonth(), sel: T }; else { const x = new Date(y, m + d, 1); ui.cal = { ...ui.cal, y: x.getFullYear(), m: x.getMonth() }; } render(); };
    const pick = ds => { ui.cal.sel = ds; render(); };
    const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => h('div', { class: 'dh' }, d));
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i); const ds = iso(d), ts = sortTasks(live().filter(t => t.due === ds));
      cells.push(h('div', { class: 'day' + (d.getMonth() !== m ? ' off' : '') + (ds === T ? ' today' : '') + (ds === ui.cal.sel ? ' sel' : ''), role: 'button', tabindex: '0',
        'aria-pressed': String(ds === ui.cal.sel), 'aria-label': `${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${ts.length} task${ts.length === 1 ? '' : 's'}`,
        'data-fid': 'day:' + ds, onclick: () => pick(ds), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(ds); } } },
        h('span', { class: 'n' }, String(d.getDate())),
        h('div', { class: 'evs' }, ts.slice(0, 3).map(t => h('span', { class: 'ev', title: t.title, style: `background:${taskColor(t)}` + (t.done ? ';opacity:.5' : ''),
          onclick: e => { e.stopPropagation(); openTask(t); } }, t.title))),
        ts.length > 3 ? h('span', { class: 'more' }, `+${ts.length - 3} more`) : null));
    }
    const selDay = ui.cal.sel, day = sortTasks(live().filter(t => t.due === selDay));
    return h('div', {},
      h('div', { class: 'tools calnav' },
        h('button', { type: 'button', class: 'btn', onclick: () => nav(-1), 'aria-label': 'Previous month' }, icon('left')),
        h('b', { class: 'month', 'aria-live': 'polite' }, first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
        h('button', { type: 'button', class: 'btn', onclick: () => nav(1), 'aria-label': 'Next month' }, icon('right')),
        h('button', { type: 'button', class: 'btn', onclick: () => nav(0) }, 'Today')),
      h('div', { class: 'cal' }, cells),
      h('section', { class: 'card dayp' },
        h('div', { class: 'row' }, h('h3', {}, new Date(selDay + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
          h('button', { type: 'button', class: 'btn solid', onclick: () => openTask(null, { due: selDay }) }, icon('plus'), 'Add task')),
        day.length ? taskList(day, { noGrid: true }) : h('p', { class: 'sub' }, 'Nothing scheduled for this day.')));
  },

  /* ---------- Projects ---------- */
  projects() {
    return h('div', {},
      quickForm('New project name', (name, color) => { S.projects.push({ id: uid(), name, desc: '', color, start: '', deadline: '', status: 'active' }); commit(`Project "${name}" added`); }, COLORS[S.projects.length % COLORS.length]),
      S.projects.length ? h('div', { class: 'grid' }, S.projects.map(p => {
        const s = projStats(p), lateP = p.deadline && p.status !== 'done' && p.deadline < today();
        return h('article', { class: 'card pc', style: `--pc:${p.color}` },
          h('div', { class: 'pcs' }, h('i'), h('h3', {}, p.name), p.status !== 'active' ? h('span', { class: 'pill' }, p.status === 'hold' ? 'On hold' : 'Done') : null),
          p.desc ? h('p', { class: 'sub' }, p.desc) : null,
          progress(s.p, p.color),
          h('p', { class: 'sub sm' }, `${s.ts.length - s.d} open, ${s.d} done`, p.deadline ? [' · ', h('span', { class: lateP ? 'late' : '' }, 'due ' + dueText(p.deadline))] : null),
          h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn sm', onclick: () => linkTasks('p=' + encodeURIComponent(p.id)) }, 'View tasks'),
            h('button', { type: 'button', class: 'btn sm', onclick: () => openProject(p) }, 'Edit'),
            h('button', { type: 'button', class: 'btn sm danger', onclick: () => deleteProject(p.id) }, 'Delete')));
      })) : empty('folder', 'No projects yet', 'Name one above to start grouping tasks.'));
  },

  /* ---------- Categories ---------- */
  categories() {
    return h('div', {},
      quickForm('New category name', (name, color) => { S.cats.push({ id: 'c_' + uid(), name, color }); commit(`Category "${name}" added`); }, COLORS[S.cats.length % COLORS.length]),
      S.cats.length ? h('div', { class: 'grid' }, S.cats.map(c => {
        const n = live().filter(t => t.cat === c.id), o = n.filter(t => !t.done).length;
        return h('article', { class: 'card pc', style: `--pc:${c.color}` },
          h('div', { class: 'pcs' }, h('i'), h('h3', {}, c.name)), h('p', { class: 'sub sm' }, `${o} open, ${n.length - o} done`),
          h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn sm', onclick: () => linkTasks('c=' + encodeURIComponent(c.id)) }, 'View tasks'),
            h('button', { type: 'button', class: 'btn sm', onclick: () => openCat(c) }, 'Edit'),
            h('button', { type: 'button', class: 'btn sm danger', onclick: () => deleteCat(c.id) }, 'Delete')));
      })) : empty('tag', 'No categories', 'Create one above to colour-code your tasks.'));
  },

  /* ---------- Completed ---------- */
  completed() {
    const l = live().filter(t => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    return h('div', {}, l.length ? h('div', { class: 'tools' }, h('button', { type: 'button', class: 'btn', onclick: clearCompleted }, icon('trash'), 'Move all to Trash')) : null,
      taskList(l, { empty: empty('check', 'No completed tasks yet', 'Tick a task and it will appear here. Untick to reopen it.') }));
  },

  /* ---------- Trash ---------- */
  trash() {
    const l = S.tasks.filter(t => t.deleted).sort((a, b) => b.updated - a.updated);
    return h('div', {}, l.length ? h('div', { class: 'tools' }, h('button', { type: 'button', class: 'btn danger', onclick: emptyTrash }, 'Empty Trash')) : null,
      taskList(l, { trash: true, noGrid: true, empty: empty('trash', 'Trash is empty', 'Deleted tasks wait here until you restore or remove them.') }));
  },

  /* ---------- Settings ---------- */
  settings() {
    const s = S.settings;
    const set = (k, v) => { s[k] = v; applySettings(); save(); render(); };
    const row = (title, small, ctl) => h('div', { class: 'row' }, h('p', {}, title, small ? h('small', {}, small) : null), ctl);
    const tog = (k, label) => h('input', { type: 'checkbox', class: 'tg', role: 'switch', checked: !!s[k], 'aria-label': label, 'data-fid': 'set:' + k, onchange: e => set(k, e.target.checked) });
    const seg = (k, o) => h('div', { class: 'seg', role: 'group' }, o.map(([v, l]) => h('button', { type: 'button', class: s[k] === v ? 'on' : '', 'aria-pressed': String(s[k] === v), 'data-fid': `set:${k}:${v}`, onclick: () => set(k, v) }, l)));
    return h('div', {},
      h('section', { class: 'card grp' }, h('h2', {}, 'Profile'),
        row('Your name', 'Used in the greeting and sidebar.', h('input', { type: 'text', value: s.name, maxlength: 40, placeholder: 'Optional', 'aria-label': 'Your name',
          oninput: e => { s.name = e.target.value; save(); updateShell(); } })),
        row('Default priority', 'Applied to new tasks.', sel(PRIS.map(p => [p, cap(p)]), s.defPri, v => set('defPri', v), 'Default priority')),
        row('Landing page', 'Where Tally opens.', sel(ROUTES.map(r => [r.id, r.label]), s.landing, v => set('landing', v), 'Landing page'))),
      h('section', { class: 'card grp' }, h('h2', {}, 'Appearance'),
        h('div', { class: 'themes', role: 'group', 'aria-label': 'Theme' }, THEMES.map(([k, l, c]) =>
          h('button', { type: 'button', class: 'th' + (s.theme === k ? ' on' : ''), 'aria-pressed': String(s.theme === k), 'data-fid': 'theme:' + k, onclick: () => set('theme', k) }, h('i', { style: `background:${c}` }), l))),
        row('Accent colour', null, h('div', { class: 'sw', role: 'group', 'aria-label': 'Accent colour' },
          COLORS.map(c => h('button', { type: 'button', style: `background:${c}`, class: s.accent.toLowerCase() === c ? 'on' : '', 'aria-label': 'Accent ' + c, 'aria-pressed': String(s.accent.toLowerCase() === c), 'data-fid': 'acc:' + c, onclick: () => set('accent', c) })),
          h('input', { type: 'color', value: s.accent, 'aria-label': 'Custom accent colour', class: 'cpick', onchange: e => set('accent', e.target.value) }))),
        row('Density', 'Compact fits more tasks on screen.', seg('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']])),
        row('Sharper corners', 'Square off cards, buttons and fields.', tog('sharp', 'Sharper corners')),
        row('Reduce motion', 'Turn off animations and transitions.', tog('reduce', 'Reduce motion'))),
      h('section', { class: 'card grp' }, h('h2', {}, 'Tasks'),
        row('Default sort', null, sel(SORTS, s.sort, v => set('sort', v), 'Default sort')),
        row('Task layout', null, seg('view', [['list', 'List'], ['grid', 'Grid']])),
        row('Show subtasks by default', 'Expand every task that has subtasks.', tog('expand', 'Show subtasks by default'))),
      h('section', { class: 'card grp' }, h('h2', {}, 'Your data'),
        h('p', { class: 'sub' }, 'Everything stays in this browser. Clearing site data or switching browsers removes it, so export a backup regularly.'),
        h('div', { class: 'btns' },
          h('button', { type: 'button', class: 'btn', onclick: exportJSON }, 'Export backup'),
          h('button', { type: 'button', class: 'btn', onclick: () => $('#imp').click() }, 'Import backup'),
          h('button', { type: 'button', class: 'btn', onclick: exportCSV }, 'Download CSV'),
          h('button', { type: 'button', class: 'btn', onclick: clearCompleted }, 'Clear completed tasks')),
        h('div', { class: 'btns' },
          h('button', { type: 'button', class: 'btn danger', onclick: clearAllData }, 'Clear all data'),
          h('button', { type: 'button', class: 'btn danger', onclick: resetApp }, 'Reset app'))));
  },
};

/* ---------- Route table (drives sidebar, tabs, titles, palette) ---------- */
const ROUTES = [
  { id: 'overview', label: 'Overview', ic: 'dash', tab: true, sub: () => new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) },
  { id: 'today', label: 'Today', ic: 'sun', tab: true, sub: () => 'Focus on what matters today' },
  { id: 'tasks', label: 'Tasks', ic: 'list', tab: true, sub: () => { const p = S.projects.find(x => x.id === ui.f.proj); return p ? `Project: ${p.name}` : 'Search, filter and sort every task'; } },
  { id: 'upcoming', label: 'Upcoming', ic: 'clock', sub: () => 'Tasks grouped by deadline' },
  { id: 'calendar', label: 'Calendar', ic: 'cal', tab: true, sub: () => 'Pick a day to see or add its tasks' },
  { id: 'projects', label: 'Projects', ic: 'folder', sub: () => 'Progress is calculated from completed tasks' },
  { id: 'categories', label: 'Categories', ic: 'tag', sub: () => 'Organise tasks with colour-coded categories' },
  { id: 'completed', label: 'Completed', ic: 'check', sub: () => 'Finished tasks' },
  { id: 'trash', label: 'Trash', ic: 'trash', sub: () => 'Deleted tasks stay here until you remove them' },
  { id: 'settings', label: 'Settings', ic: 'gear', sub: () => 'Personalise Tally and manage your data' },
];
