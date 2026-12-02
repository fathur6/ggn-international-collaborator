#!/usr/bin/env node
/**
 * tools/ui-smoke.mjs — headless Chrome smoke test + screenshots.
 *
 * Optional developer tool (not required to run the dashboard).
 *   node tools/ui-smoke.mjs
 *
 * Uses the local Chrome install, loads index.html over file://, captures console
 * errors and writes screenshots to .artifacts/.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.artifacts');
const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9301 + Math.floor(Math.random() * 200);
const PROFILE = path.join(OUT, 'chrome-profile');

fs.mkdirSync(OUT, { recursive: true });

const url = 'file://' + path.join(ROOT, 'index.html');
const chrome = spawn(CHROME, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  '--allow-file-access-from-files',
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + PROFILE,
  '--window-size=1600,1100',
  'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const list = await res.json();
      const page = list.find(t => t.type === 'page');
      if (page) return page;
    } catch (err) { /* not ready */ }
    await sleep(150);
  }
  throw new Error('Chrome DevTools endpoint did not become available');
}

const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

let nextId = 1;
const pending = new Map();
const consoleErrors = [];
const pageErrors = [];

ws.onmessage = event => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
    consoleErrors.push(msg.params.args.map(a => a.value || a.description || a.type).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    pageErrors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
  }
};

function send(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
}

const evaluate = async expression => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception && res.exceptionDetails.exception.description || ''));
  return res.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');

const routes = process.argv.slice(2).filter(a => a.startsWith('#'));
const sampleCollaboration = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/seed.json'), 'utf8')).collaborations[0].CollaborationID;
const targets = routes.length ? routes : ['#/executive', '#/register', '#/agencies', '#/activities', '#/timeline', '#/reports', '#/notifications', '#/users', '#/settings', '#/collaboration/' + sampleCollaboration + '?tab=overview'];

for (const route of targets) {
  await send('Page.navigate', { url: url + route });
  await sleep(1400);
  const name = route.replace(/[#/?=&]+/g, '_').replace(/^_+/, '') || 'executive';
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(shot.data, 'base64'));
  const summary = await evaluate(`(function(){
    var view = document.getElementById('view');
    return {
      title: document.title,
      chars: view ? view.innerText.length : 0,
      cards: document.querySelectorAll('.card').length,
      kpis: document.querySelectorAll('.kpi-card').length,
      navActive: (document.querySelector('.nav-item.is-active') || {}).textContent || ''
    };
  })()`);
  if (summary.chars < 150) pageErrors.push(route + ': view missing or unexpectedly empty');
  console.log(route.padEnd(52), JSON.stringify(summary));
}

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send('Page.navigate', { url: url + '#/executive' });
await sleep(1400);
const mobile = await evaluate(`({ width: innerWidth, content: document.documentElement.scrollWidth })`);
if (mobile.content > mobile.width) pageErrors.push('Mobile page overflows horizontally');
const mobileShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
fs.writeFileSync(path.join(OUT, 'mobile-executive.png'), Buffer.from(mobileShot.data, 'base64'));
console.log('mobile 390 × 844', JSON.stringify(mobile));

console.log('\nconsole warnings/errors:', consoleErrors.length ? '\n  ' + consoleErrors.join('\n  ') : 'none');
console.log('uncaught exceptions:', pageErrors.length ? '\n  ' + pageErrors.join('\n  ') : 'none');
console.log('screenshots →', OUT);

ws.close();
chrome.kill();
process.exit(pageErrors.length ? 1 : 0);
