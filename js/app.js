'use strict';
/* Tally · app shell: settings, router, rendering, command palette, shortcuts, boot. */

const isMobile = () => matchMedia('(max-width:860px)').matches;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

/* ---------- Settings → DOM ---------- */
function onAccent(hex) {                                   // readable text colour on top of the accent
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b > .5 ? '#14182b' : '#fff';
}
function applySettings() {
  const s = S.settings, r = document.documentElement;
  r.dataset.theme = s.theme === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'midnight' : 'daylight') : s.theme;
  r.dataset.density = s.density;
  r.style.setProperty('--accent', s.accent); r.style.setProperty('--on-accent', onAccent(s.accent));
  r.classList.toggle('sharp', s.sharp); r.classList.toggle('reduce', s.reduce);
  $('#app').classList.toggle('collapsed', s.collapsed && !isMobile());
  $('#menu').setAttribute('aria-expanded', String(isMobile() ? document.body.classList.contains('drawer') : !s.collapsed));
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => S.settings.theme === 'auto' && applySettings());

/* ---------- Shell ---------- */
function badgeFor(id) {
  const L = live(), T = today();
  return id === 'tasks' ? L.filter(t => !t.done).length : id === 'today' ? L.filter(t => !t.done && t.due <= T && t.due).length
    : id === 'trash' ? S.tasks.filter(t => t.deleted).length : 0;
}
function buildNav() {
  $('#nav').replaceChildren(...ROUTES.map(r => { const n = badgeFor(r.id);
    return h('a', { class: 'nav-a', href: '#/' + r.id, title: r.label, 'aria-current': ui.route === r.id ? 'page' : null }, icon(r.ic), h('em', { class: 'nl' }, r.label), n ? h('b', { class: 'badge' }, String(n)) : null); }));
  const tabs = ROUTES.filter(r => r.tab).map(r => h('a', { href: '#/' + r.id, 'aria-current': ui.route === r.id ? 'page' : null }, icon(r.ic), h('span', {}, r.label)));
  tabs.push(h('button', { type: 'button', onclick: toggleSidebar }, icon('menu'), h('span', {}, 'More')));
  $('#tabs').replaceChildren(...tabs);
}
function updateShell() {
  const n = S.settings.name.trim();
  $('#avatar').textContent = (n || 'You').charAt(0).toUpperCase(); $('#pname').textContent = n || 'Your workspace';
}
function toggleSidebar() {
  if (isMobile()) document.body.classList.toggle('drawer');
  else { S.settings.collapsed = !S.settings.collapsed; save(); }
  applySettings();
}

/* ---------- Render + router ---------- */
function render(opts = {}) {
  const r = ROUTES.find(x => x.id === ui.route) || ROUTES[0], fid = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fid : null;
  $('#title').textContent = r.label; $('#sub').textContent = r.sub(); document.title = `${r.label} · Tally`;
  buildNav(); updateShell();
  const v = $('#view');
  try { v.replaceChildren(h('div', { class: 'view-in' + (opts.animate ? ' anim' : '') }, V[r.id]())); }
  catch (e) { console.error(e); v.replaceChildren(empty('gear', 'Something went wrong', 'Reload the page. Your data is still saved.')); }
  if (fid) { const el = $(`[data-fid="${CSS.escape(fid)}"]`, v); if (el) el.focus({ preventScroll: true }); }
}
function route() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const id = ROUTE_IDS.includes(path) ? path : S.settings.landing;
  if (id === 'tasks' && !qs && ui.route !== 'tasks') { ui.f.proj = ''; ui.f.cat = ''; }
  if (qs) {
    const q = new URLSearchParams(qs);
    if (id === 'tasks' && (q.has('p') || q.has('c'))) { ui.f.proj = q.get('p') || ''; ui.f.cat = q.get('c') || ''; ui.f.status = 'all'; }
    try { history.replaceState(null, '', '#/' + id); } catch { /* ignore */ }
  } else if (path !== id) { try { history.replaceState(null, '', '#/' + id); } catch { /* ignore */ } }
  ui.route = id; document.body.classList.remove('drawer'); applySettings();
  render({ animate: true }); scrollTo(0, 0); $('#view').focus({ preventScroll: true });
}
const go = r => { const t = '#/' + r; if (location.hash === t) route(); else location.hash = t; };

/* ---------- Command palette ---------- */
function palette() {
  const flip = (k, label) => [`${S.settings[k] ? 'Turn off' : 'Turn on'}: ${label}`, () => { S.settings[k] = !S.settings[k]; applySettings(); commit(); }];
  const cmds = [
    ...ROUTES.map(r => ['Go to ' + r.label, () => go(r.id)]),
    ['Create task', () => openTask(null, newTaskPreset())], ['Create project', () => openProject()], ['Create category', () => openCat()],
    ...THEMES.map(t => ['Theme: ' + t[1], () => { S.settings.theme = t[0]; applySettings(); commit(); }]),
    ['Density: ' + (S.settings.density === 'compact' ? 'Comfortable' : 'Compact'), () => { S.settings.density = S.settings.density === 'compact' ? 'comfortable' : 'compact'; applySettings(); commit(); }],
    flip('sharp', 'Sharper corners'), flip('reduce', 'Reduce motion'),
    ['Toggle sidebar', toggleSidebar], ['Export backup (JSON)', exportJSON], ['Export tasks (CSV)', exportCSV], ['Clear completed tasks', clearCompleted],
  ];
  let selIdx = 0, shown = cmds;
  const ul = h('ul', { role: 'listbox', id: 'pal-list' });
  const run = c => { closeDialog(); c[1](); };
  const draw = () => {
    ul.replaceChildren(...shown.map((c, i) => h('li', { role: 'option', id: 'pal-' + i, 'aria-selected': String(i === selIdx), onclick: () => run(c) }, c[0])));
    input.setAttribute('aria-activedescendant', shown.length ? 'pal-' + selIdx : ''); ul.children[selIdx]?.scrollIntoView({ block: 'nearest' });
    if (!shown.length) ul.append(h('li', { class: 'none' }, 'No matches'));
  };
  const input = h('input', { type: 'text', placeholder: 'Type a command, or search tasks…', 'aria-label': 'Command', role: 'combobox', 'aria-controls': 'pal-list', 'aria-expanded': 'true', autocomplete: 'off',
    onkeydown: e => {
      if (e.key === 'ArrowDown') { selIdx = Math.min(selIdx + 1, shown.length - 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { selIdx = Math.max(selIdx - 1, 0); draw(); e.preventDefault(); }
      else if (e.key === 'Enter' && shown[selIdx]) { e.preventDefault(); run(shown[selIdx]); }
    },
    oninput: () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean); selIdx = 0;
      shown = cmds.filter(c => words.every(w => c[0].toLowerCase().includes(w)));
      if (words.length) shown = shown.concat(live().filter(t => words.every(w => t.title.toLowerCase().includes(w))).slice(0, 6).map(t => ['Open task: ' + t.title, () => openTask(t)]));
      draw();
    } });
  openDialog('Command palette', h('div', { class: 'pal' }, input, ul), 'pal-dlg'); draw();
}

/* ---------- Boot ---------- */
function boot() {
  S = load(); applySettings();
  $$('[data-i]').forEach(n => n.replaceWith(icon(n.dataset.i)));
  $('#pal kbd').textContent = isMac ? '⌘K' : 'Ctrl K';
  $('#menu').onclick = toggleSidebar;
  $('#scrim').onclick = () => { document.body.classList.remove('drawer'); applySettings(); };
  $('#add').onclick = () => openTask(null, newTaskPreset()); $('#pal').onclick = palette;
  dlg().addEventListener('click', e => { if (e.target === e.currentTarget) closeDialog(); });
  dlg().addEventListener('close', () => { dlg().replaceChildren(); });
  $('#imp').addEventListener('change', e => { importFile(e.target.files[0]); e.target.value = ''; });
  let dt;
  $('#search').addEventListener('input', e => { clearTimeout(dt); dt = setTimeout(() => { ui.f.q = e.target.value.trim(); if (ui.route !== 'tasks') { ui.f.status = ui.f.q ? 'all' : ui.f.status; go('tasks'); } else render(); }, 150); });
  $('#search').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; ui.f.q = ''; e.target.blur(); if (ui.route === 'tasks') render(); } });
  addEventListener('hashchange', route);
  addEventListener('resize', applySettings);
  addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey, typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
    if (e.key === 'Escape' && document.body.classList.contains('drawer')) { document.body.classList.remove('drawer'); applySettings(); }
    else if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); if (dlg().open && dlg().classList.contains('pal-dlg')) closeDialog(); else palette(); }
    else if (mod && e.key === ',') { e.preventDefault(); go('settings'); }
    else if (!typing && !dlg().open && !mod && !e.altKey) {
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); openTask(null, newTaskPreset()); }
      else if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
    }
  });
  if (!location.hash) { try { history.replaceState(null, '', '#/' + S.settings.landing); } catch { /* ignore */ } }
  route();
  if (!readJSON(KEY)) flush();                                     // persist first-run data / migrated data
  if (bootNotice) toast(bootNotice);
}
boot();
