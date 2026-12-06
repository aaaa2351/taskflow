'use strict';
/* Tally · UI primitives: DOM builder, icons, toasts, dialogs, forms and task components. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* Safe DOM builder: text always goes through text nodes, never innerHTML. */
function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in a) {
    const v = a[k];
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

/* ---------- Icons ---------- */
const ICONS = {
  dash: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2', cal: 'M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 10h16M8 3v4M16 3v4',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  tag: 'M3 4a1 1 0 0 1 1-1h7l9.3 9.3a1 1 0 0 1 0 1.4l-6.6 6.6a1 1 0 0 1-1.4 0L3 11zM8 8h.01',
  check: 'm5 12.5 4.5 4.5L19 7.5', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  gear: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4', menu: 'M4 6h16M4 12h16M4 18h16', plus: 'M12 5v14M5 12h14',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M20 20l-4-4', x: 'M6 6l12 12M18 6 6 18', chev: 'm9 6 6 6-6 6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', rows: 'M4 5h16v6H4zM4 13h16v6H4z',
  restore: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  more: 'M5 12h.01M12 12h.01M19 12h.01', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6',
};
function icon(n, cls = 'ic') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[n]); s.append(p); return s;
}

/* ---------- Toasts (optionally with Undo) ---------- */
function toast(msg, undo) {
  const t = h('div', { class: 'toast' }, h('span', {}, msg));
  if (undo) t.append(h('button', { type: 'button', onclick: () => { undo(); t.remove(); } }, 'Undo'));
  const box = $('#toasts'); box.append(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), undo ? 6000 : 3600);
}

/* ---------- Dialog (native <dialog>: focus trap, Esc and backdrop for free) ---------- */
const dlg = () => $('#dlg');
function openDialog(title, body, cls = '') {
  const d = dlg();
  d.className = cls;
  d.setAttribute('aria-labelledby', 'dt');
  d.replaceChildren(h('div', { class: 'dlg-in' },
    h('header', {}, h('h2', { id: 'dt' }, title), h('button', { type: 'button', class: 'ib', 'aria-label': 'Close', onclick: closeDialog }, icon('x'))), body));
  if (!d.open) d.showModal();
  (d.querySelector('input:not([type=radio]):not([type=hidden]),select,textarea') || d.querySelector('footer .solid,footer .btn'))?.focus();
}
function closeDialog() { const d = dlg(); if (d.open) d.close(); }
function confirmBox(msg, fn, label = 'Confirm') {
  openDialog('Please confirm', h('div', { class: 'stack' }, h('p', {}, msg),
    h('footer', {}, h('span', { class: 'sp' }),
      h('button', { type: 'button', class: 'btn ghost', onclick: closeDialog }, 'Cancel'),
      h('button', { type: 'button', class: 'btn solid danger-solid', onclick: () => { closeDialog(); fn(); } }, label))));
  $('footer .danger-solid', dlg())?.focus();
}

/* ---------- Form helpers ---------- */
const fld = (label, el) => h('label', { class: 'fld' }, label, el);
const opt = (v, l, cur) => h('option', { value: v, selected: v === cur }, l);
const sel = (opts, val, fn, label, extra = {}) => h('select', { 'aria-label': label, onchange: e => fn(e.target.value), ...extra }, opts.map(([v, l]) => opt(v, l, val)));
function colorField(value, label) {
  const input = h('input', { type: 'color', value, 'aria-label': label });
  const sw = COLORS.map(c => h('button', { type: 'button', class: 'swatch', style: `background:${c}`, 'aria-label': 'Use colour ' + c, onclick: () => { input.value = c; } }));
  return { el: h('div', { class: 'fld' }, label, h('div', { class: 'colorf' }, sw, input)), get: () => input.value };
}

/* ---------- Task form ---------- */
function openTask(t, pre) {
  const isNew = !t, cur = t || mkTask(pre || {});
  const f = {
    title: h('input', { required: true, maxlength: 200, autocomplete: 'off', placeholder: 'What needs doing?', value: cur.title }),
    desc: h('textarea', { rows: 3, maxlength: 2000, placeholder: 'Details, links, context' }, cur.desc),
    due: h('input', { type: 'date', value: cur.due }),
    project: h('select', {}, opt('', 'No project', cur.project), S.projects.map(p => opt(p.id, p.name, cur.project))),
    cat: h('select', {}, opt('', 'No category', cur.cat), S.cats.map(c => opt(c.id, c.name, cur.cat))),
    repeat: h('select', {}, [['', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']].map(([v, l]) => opt(v, l, cur.repeat))),
    tags: h('input', { maxlength: 200, placeholder: 'home, urgent', value: cur.tags.join(', ') }),
    subs: h('textarea', { rows: 3, placeholder: 'Buy milk\n[x] Already done' }, cur.subs.map(s => (s.d ? '[x] ' : '') + s.t).join('\n')),
  };
  const pri = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Priority' },
    PRIS.map(p => h('label', {}, h('input', { type: 'radio', name: 'pri', value: p, checked: cur.priority === p }), h('span', {}, cap(p)))));
  const form = h('form', { class: 'stack', onsubmit: e => {
    e.preventDefault();
    const title = f.title.value.trim();
    if (!title) { toast('Add a title for the task'); f.title.focus(); return; }
    if (f.repeat.value && !f.due.value) { toast('Choose a due date for a repeating task'); f.due.focus(); return; }
    const old = new Map(cur.subs.map(s => [s.t, s]));
    const subs = f.subs.value.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 50).map(l => {
      const d = /^\[x\]\s*/i.test(l), tx = l.replace(/^\[x\]\s*/i, '').slice(0, 120); return { id: (old.get(tx) || {}).id || uid(), t: tx, d };
    }).filter(s => s.t);
    Object.assign(cur, { title, desc: f.desc.value.trim(), due: f.due.value, project: f.project.value, cat: f.cat.value, repeat: f.repeat.value,
      priority: form.elements.pri.value || 'none', subs, updated: Date.now(),
      tags: f.tags.value.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean).slice(0, 20) });
    if (isNew) S.tasks.unshift(cur);
    closeDialog(); commit(isNew ? 'Task added' : 'Task saved');
  } },
    fld('Title', f.title), fld('Notes', f.desc),
    h('div', { class: 'two' }, fld('Due date', f.due), fld('Repeats', f.repeat)),
    h('div', { class: 'two' }, fld('Project', f.project), fld('Category', f.cat)),
    h('fieldset', {}, h('legend', {}, 'Priority'), pri),
    fld('Tags (comma separated)', f.tags), fld('Subtasks (one per line, start with [x] when done)', f.subs),
    h('footer', {},
      isNew ? null : [h('button', { type: 'button', class: 'btn ghost danger', onclick: () => { closeDialog(); removeTask(cur.id); } }, 'Delete'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { closeDialog(); duplicateTask(cur.id); } }, 'Duplicate')],
      h('span', { class: 'sp' }),
      h('button', { type: 'button', class: 'btn ghost', onclick: closeDialog }, 'Cancel'),
      h('button', { class: 'btn solid' }, 'Save task')));
  openDialog(isNew ? 'New task' : 'Edit task', form);
}

/* ---------- Project and category forms ---------- */
function openProject(p) {
  const cur = p || { id: uid(), name: '', desc: '', color: COLORS[S.projects.length % COLORS.length], start: '', deadline: '', status: 'active' };
  const f = {
    name: h('input', { required: true, maxlength: 60, value: cur.name, autocomplete: 'off' }), desc: h('textarea', { rows: 3, maxlength: 400 }, cur.desc),
    start: h('input', { type: 'date', value: cur.start }), deadline: h('input', { type: 'date', value: cur.deadline }),
    status: h('select', {}, [['active', 'Active'], ['hold', 'On hold'], ['done', 'Done']].map(([v, l]) => opt(v, l, cur.status))),
  }, color = colorField(cur.color, 'Colour');
  openDialog(p ? 'Edit project' : 'New project', h('form', { class: 'stack', onsubmit: e => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { toast('Add a project name'); return; }
    if (f.start.value && f.deadline.value && f.deadline.value < f.start.value) { toast('The deadline must be after the start date'); return; }
    Object.assign(cur, { name, desc: f.desc.value.trim(), color: color.get(), start: f.start.value, deadline: f.deadline.value, status: f.status.value });
    if (!p) S.projects.push(cur); closeDialog(); commit('Project saved');
  } }, fld('Name', f.name), fld('Description', f.desc), color.el,
    h('div', { class: 'two' }, fld('Start date', f.start), fld('Deadline', f.deadline)), fld('Status', f.status),
    h('footer', {}, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn ghost', onclick: closeDialog }, 'Cancel'), h('button', { class: 'btn solid' }, 'Save project'))));
}
function openCat(c) {
  const cur = c || { id: 'c_' + uid(), name: '', color: COLORS[S.cats.length % COLORS.length] };
  const name = h('input', { required: true, maxlength: 40, value: cur.name, autocomplete: 'off' }), color = colorField(cur.color, 'Colour');
  openDialog(c ? 'Edit category' : 'New category', h('form', { class: 'stack', onsubmit: e => {
    e.preventDefault();
    const n = name.value.trim(); if (!n) { toast('Add a category name'); return; }
    Object.assign(cur, { name: n, color: color.get() }); if (!c) S.cats.push(cur); closeDialog(); commit('Category saved');
  } }, fld('Name', name), color.el,
    h('footer', {}, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn ghost', onclick: closeDialog }, 'Cancel'), h('button', { class: 'btn solid' }, 'Save category'))));
}

/* ---------- Task components ---------- */
function dueText(due) {
  if (due === today()) return 'Today'; if (due === addDays(1)) return 'Tomorrow'; if (due === addDays(-1)) return 'Yesterday';
  const d = new Date(due + 'T00:00');
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
const empty = (ic, title, text, ...extra) => h('div', { class: 'empty' }, icon(ic, 'ic big'), h('h3', {}, title), h('p', {}, text), extra.length ? h('div', { class: 'btns center' }, extra) : null);

function taskRow(t, trash) {
  const cat = catOf(t), pj = projOf(t), n = t.subs.length, dn = t.subs.filter(s => s.d).length, late = isOver(t), now = !t.done && t.due === today();
  const open = !trash && isOpen(t);
  const meta = h('div', { class: 'meta' },
    pj ? h('span', { class: 'pj', style: `--pc:${pj.color}` }, h('i'), pj.name) : null,
    cat ? h('span', { class: 'cat', style: `--pc:${cat.color}` }, cat.name) : null,
    t.due ? h('span', { class: 'due' + (late ? ' late' : now ? ' now' : '') }, icon('cal'), (late ? 'Overdue, ' : '') + dueText(t.due)) : null,
    t.priority !== 'none' ? h('span', { class: 'pr pr-' + t.priority }, cap(t.priority)) : null,
    t.repeat ? h('span', {}, icon('repeat'), 'Repeats ' + t.repeat) : null,
    t.tags.map(x => h('span', { class: 'hash' }, '#' + x)),
    t.done && t.completedAt ? h('span', {}, 'Done ' + dueText(iso(t.completedAt))) : null,
    trash ? null : h('button', { type: 'button', class: 'sc' + (open ? ' on' : ''), 'aria-expanded': String(!!open), 'data-fid': 'x:' + t.id, onclick: () => toggleOpen(t.id) },
      icon('chev'), n ? `${dn}/${n} subtasks` : 'Add subtask'));
  const actions = trash
    ? h('div', { class: 'ra' }, h('button', { type: 'button', class: 'btn sm', onclick: () => restoreTask(t.id) }, icon('restore'), 'Restore'),
        h('button', { type: 'button', class: 'btn sm danger', onclick: () => purgeTask(t.id) }, 'Delete forever'))
    : h('div', { class: 'ra' }, h('button', { type: 'button', class: 'ib', 'aria-label': 'Duplicate ' + t.title, title: 'Duplicate', onclick: () => duplicateTask(t.id) }, icon('copy')),
        h('button', { type: 'button', class: 'ib', 'aria-label': 'Delete ' + t.title, title: 'Delete', onclick: () => removeTask(t.id) }, icon('trash')));
  return h('li', { class: `task p-${t.priority}` + (t.done ? ' done' : '') + (late ? ' over' : '') },
    h('div', { class: 'tr' },
      trash ? null : h('button', { type: 'button', class: 'chk', 'aria-pressed': String(t.done), 'aria-label': (t.done ? 'Mark as open: ' : 'Mark as done: ') + t.title, 'data-fid': 'chk:' + t.id, onclick: () => toggleTask(t.id) }, icon('check')),
      h('div', { class: 'tb' }, h('button', { type: 'button', class: 'tt', onclick: () => trash ? null : openTask(t), disabled: !!trash }, t.title), meta),
      actions),
    n ? h('div', { class: 'bar', 'aria-hidden': 'true' }, h('b', { style: `width:${pct(dn, n)}%` })) : null,
    open ? h('div', { class: 'subs' },
      t.subs.map(s => h('div', { class: 'sub' + (s.d ? ' done' : '') },
        h('button', { type: 'button', class: 'chk sm', 'aria-pressed': String(s.d), 'aria-label': 'Toggle subtask: ' + s.t, 'data-fid': 's:' + s.id, onclick: () => toggleSub(t.id, s.id) }, icon('check')),
        h('span', {}, s.t),
        h('button', { type: 'button', class: 'ib sm', 'aria-label': 'Remove subtask: ' + s.t, onclick: () => delSub(t.id, s.id) }, icon('x')))),
      h('input', { class: 'add', placeholder: 'Add a subtask and press Enter', maxlength: 120, 'aria-label': 'New subtask', 'data-fid': 'as:' + t.id,
        onkeydown: e => { if (e.key === 'Enter' && !e.isComposing && e.target.value.trim()) { e.preventDefault(); addSub(t.id, e.target.value.trim()); } } })) : null);
}
function taskList(list, o = {}) {
  if (!list.length) return o.empty || empty('check', 'Nothing here', 'Add a task and it will show up in this view.');
  return h('ul', { class: 'tl' + (S.settings.view === 'grid' && !o.noGrid ? ' grid' : '') }, list.map(t => taskRow(t, o.trash)));
}
const section = (title, list) => list.length ? [h('h2', { class: 'grp' }, `${title} (${list.length})`), taskList(list)] : null;
