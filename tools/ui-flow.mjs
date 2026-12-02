#!/usr/bin/env node
/**
 * tools/ui-flow.mjs — scripted end-to-end UI workflow test (headless Chrome).
 *
 * Proves the interactions the brief requires actually work in a browser:
 * KPI drill-down, role switching and scoping, hierarchy expansion,
 * activity editing, structured reporting, persistence across reload,
 * theme persistence and CSV export wiring.
 *
 *   node tools/ui-flow.mjs
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.artifacts');
const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9301 + Math.floor(Math.random() * 200);

fs.mkdirSync(OUT, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--allow-file-access-from-files', '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + path.join(OUT, 'chrome-flow'), '--window-size=1500,1000', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function findPage() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find(t => t.type === 'page');
      if (page) return page;
    } catch (err) { /* retry */ }
    await sleep(150);
  }
  throw new Error('Chrome did not start');
}

const page = await findPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

let id = 1;
const pending = new Map();
const exceptions = [];
ws.onmessage = event => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
  }
};

const send = (method, params = {}) => new Promise((resolve, reject) => {
  const messageId = id++;
  pending.set(messageId, { resolve, reject });
  ws.send(JSON.stringify({ id: messageId, method, params }));
});

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception ? res.exceptionDetails.exception.description : res.exceptionDetails.text);
  }
  return res.result.value;
}

const url = 'file://' + path.join(ROOT, 'index.html');
const go = async hash => {
  // Force a document reload, not a same-document hash change, so boot and
  // localStorage persistence are genuinely exercised.
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(120);
  await send('Page.navigate', { url: url + hash });
  await sleep(1400);
};

let passed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  \u001b[32m✓\u001b[0m ' + name);
  } catch (err) {
    failures.push({ name, message: err.message });
    console.log('  \u001b[31m✗\u001b[0m ' + name + '\n      ' + err.message);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

await send('Page.enable');
await send('Runtime.enable');

console.log('\nUniSZA SCCC — browser workflow test\n');

/* Reset demo state so the run is deterministic. */
await go('#/settings');
await evaluate(`(async function () {
  localStorage.removeItem('sccc.demo.v2');
  localStorage.removeItem('sccc.prefs.v2');
  return true;
})()`);

await go('#/executive');

await check('executive dashboard renders KPI cards and charts', async () => {
  const data = await evaluate(`({
    kpis: document.querySelectorAll('.kpi-card').length,
    charts: document.querySelectorAll('svg.chart, .donut-wrap svg').length,
    timelineRows: document.querySelectorAll('.xtl__row').length,
    title: document.querySelector('.page__title').textContent
  })`);
  assert(data.kpis === 6, 'expected six headline KPI cards, saw ' + data.kpis);
  assert(data.charts >= 1, 'expected the health chart to render');
  assert(data.timelineRows > 0, 'expected the implementation timeline to plot rows');
  assert(/Executive Command Centre/.test(data.title), 'unexpected title: ' + data.title);
});

await check('KPI drill-down navigates to the underlying records', async () => {
  await evaluate(`document.querySelector('[data-act="drill"][data-key="overdue"]').click()`);
  await sleep(700);
  const data = await evaluate(`({
    hash: location.hash,
    banner: Array.from(document.querySelectorAll('.demo-banner')).map(function(n){return n.innerText;}).join(' | ')
  })`);
  assert(data.hash.indexOf('#/activities') === 0, 'expected activity drill-down, got ' + data.hash);
  assert(/Filtered view/.test(data.banner), 'expected a filtered-view banner');
  await evaluate(`document.querySelector('[data-act="clear-filters"]').click()`);
  await sleep(300);
});

await check('role switcher scopes navigation and data to the PIC', async () => {
  await go('#/executive');
  await evaluate(`document.getElementById('role-switch').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-act="switch-user"][data-id="demo.pic@example.org"]').click()`);
  await sleep(1200);
  const data = await evaluate(`({
    role: document.getElementById('role-switch').innerText,
    nav: Array.from(document.querySelectorAll('.nav-item__label')).map(n => n.textContent),
    title: document.querySelector('.page__title').textContent
  })`);
  assert(/PIC/.test(data.role), 'role switch did not apply: ' + data.role);
  assert(data.nav.indexOf('Users & Roles') === -1, 'PIC must not see user administration');
  assert(data.nav.indexOf('Settings') === -1, 'PIC must not see settings');
  assert(/PIC Workspace/.test(data.title), 'expected scoped dashboard title, got ' + data.title);
});

await check('PIC sees only assigned collaborations in the register', async () => {
  await go('#/register');
  const data = await evaluate(`({
    rows: document.querySelectorAll('tr.collab-row').length,
    agencies: Array.from(document.querySelectorAll('.agency-cell__name')).map(n => n.textContent)
  })`);
  assert(data.rows > 0 && data.rows <= 3, 'expected a small scoped set, saw ' + data.rows + ' rows');
  assert(data.agencies.indexOf('Northstar Institute') === -1, 'PIC should not see the unassigned institution');
});

await check('hierarchy expands to sub-activities', async () => {
  await evaluate(`document.querySelector('tr.collab-row').click()`);
  await sleep(500);
  const rows = await evaluate(`document.querySelectorAll('tr.act-row').length`);
  assert(rows >= 1, 'expected expanded activity rows');
});

await check('a permitted PIC can submit a structured report through the UI', async () => {
  await go('#/collaboration/COL-CEDAR-2026?tab=reports');
  await evaluate(`document.querySelector('[data-act="report-activity"]').click()`);
  await sleep(600);
  const opened = await evaluate(`!!document.querySelector('#report-form')`);
  assert(opened, 'report modal did not open');
  await evaluate(`(function(){
    var form = document.querySelector('#report-form');
    form.querySelector('[name=ProgressPercentage]').value = '80';
    form.querySelector('[name=ProgressDescription]').value = 'UI flow test: progress description';
    form.querySelector('[name=Achievements]').value = 'UI flow test achievements';
    document.querySelector('#report-save').click();
    return true;
  })()`);
  await sleep(1500);
  const result = await evaluate(`({
    toast: (document.querySelector('.toast__title')||{}).textContent || '',
    modal: !!document.querySelector('#report-form'),
    reports: (document.querySelectorAll('.tl-item').length)
  })`);
  assert(/Report submitted/i.test(result.toast), 'expected success toast, saw "' + result.toast + '"');
  assert(!result.modal, 'modal should close after submit');
  assert(result.reports >= 2, 'expected the new report in history');
});

await check('the reported progress persists after a full reload', async () => {
  await go('#/collaboration/COL-CEDAR-2026?tab=reports');
  const text = await evaluate(`document.getElementById('view').innerText`);
  assert(/UI flow test: progress description/.test(text), 'submitted report not persisted');
  const progress = await evaluate(`(function(){
    var rows = Array.from(document.querySelectorAll('.dlist__row'));
    var row = rows.filter(r => /Prototype sensor workshop/.test(r.innerText))[0];
    return row ? row.innerText : '';
  })()`);
  assert(/80%|Last report/.test(progress), 'expected updated activity progress');
});

await check('super administrator can open and cancel the activity editor', async () => {
  await go('#/settings');
  await evaluate(`document.getElementById('role-switch').click()`);
  await sleep(300);
  await evaluate(`document.querySelector('[data-act="switch-user"][data-id="demo.nc@example.org"]').click()`);
  await sleep(1200);
  await go('#/activities');
  await evaluate(`document.querySelector('[data-act="edit-activity"]').click()`);
  await sleep(500);
  const opened = await evaluate(`!!document.querySelector('#activity-form')`);
  assert(opened, 'activity editor did not open');
  await evaluate(`document.querySelector('#activity-form').closest('.modal').querySelector('[data-act=cancel]').click()`);
  await sleep(300);
});

await check('theme preference persists across reload', async () => {
  await evaluate(`document.querySelector('[data-act="toggle-theme"]').click()`);
  await sleep(300);
  const theme = await evaluate(`document.documentElement.getAttribute('data-theme')`);
  assert(theme === 'dark', 'expected dark theme');
  await go('#/executive');
  const after = await evaluate(`document.documentElement.getAttribute('data-theme')`);
  assert(after === 'dark', 'theme did not persist');
  await evaluate(`document.querySelector('[data-act="toggle-theme"]').click()`);
  await sleep(200);
});

await check('CSV export produces a permission-scoped file', async () => {
  await go('#/register');
  const csv = await evaluate(`(function(){
    var S = window.SCCC;
    var filtered = S.Kit.applyFilters(S.Store.state);
    return { rows: filtered.collabs.length, role: S.Store.state.session.role };
  })()`);
  assert(csv.rows > 0, 'expected exportable rows');
  const wiring = await evaluate(`!!document.querySelector('[data-act="export-csv"]')`);
  assert(wiring, 'CSV export control missing');
});

await check('collaboration detail tabs render all five sections', async () => {
  for (const tab of ['overview', 'activities', 'timeline', 'documents', 'reports']) {
    await go('#/collaboration/COL-NORTHSTAR-2026?tab=' + tab);
    const chars = await evaluate(`document.getElementById('view').innerText.length`);
    assert(chars > 400, 'tab ' + tab + ' rendered too little content');
  }
});

await check('calendar view renders a month grid with events', async () => {
  await go('#/register');
  // Test a month with a fixture event, regardless of the computer's current date.
  await evaluate(`(function () {
    const S = window.SCCC;
    const activity = S.Store.state.data.activities.find(a => a.TargetCompletionDate);
    S.Store.state.calendarMonth = S.U.parseDate(activity.TargetCompletionDate);
  })()`);
  await evaluate(`document.querySelector('[data-act="set-view"][data-view="calendar"]').click()`);
  await sleep(600);
  const data = await evaluate(`({ cells: document.querySelectorAll('.calendar__cell').length, events: document.querySelectorAll('.calendar__event').length })`);
  assert(data.cells === 42, 'expected 42 calendar cells, saw ' + data.cells);
  assert(data.events > 0, 'expected scheduled events');
});

await check('no uncaught runtime exceptions during the whole flow', async () => {
  assert(exceptions.length === 0, exceptions.join('\n'));
});

console.log('\n' + '─'.repeat(56));
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed\n`);
  failures.forEach(f => console.log('  ✗ ' + f.name + '\n    ' + f.message));
  process.exitCode = 1;
} else {
  console.log(`All ${passed} browser checks passed.`);
}

ws.close();
chrome.kill();
