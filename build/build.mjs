#!/usr/bin/env node
/**
 * build.mjs — produces both deliverables from one source of truth.
 *
 *   1. index.html                  standalone demo (works from file://)
 *   2. _preview_mobile.html        phone-frame preview of the demo
 *   3. apps-script/Index.html      Apps Script HTML shell
 *      apps-script/Styles.html     inline CSS partial
 *      apps-script/Components.html inline body partial
 *      apps-script/Scripts.html    app bundle (live adapter only)
 *      apps-script/SeedData.gs     idempotent seed generated from data/seed.json
 *
 * No package manager, no bundler dependency — plain Node (used only at author
 * time, never at runtime).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJson = rel => JSON.parse(read(rel));

const seed = readJson('data/seed.json');
const demoExtra = readJson('data/demo-extra.json');
const css = read('src/styles.css');
const shell = read('src/shell.html');
const appDir = path.join(ROOT, 'src/app');
const appFiles = fs.readdirSync(appDir).filter(f => f.endsWith('.js')).sort();

const DEMO_ONLY = new Set(['40-adapter-demo.js']);

function bundle({ includeDemo }) {
  return appFiles
    .filter(f => includeDemo || !DEMO_ONLY.has(f))
    .map(f => `/* ---- ${f} ---- */\n${fs.readFileSync(path.join(appDir, f), 'utf8')}`)
    .join('\n');
}

const jsonLiteral = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');

const HEAD_COMMON = `  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#f4f6f9">
  <meta name="description" content="UniSZA Strategic Collaboration Command Centre — MoU and LoI management, implementation tracking and reporting.">`;

const BOOTSTRAP_THEME = `  <script>
    (function () {
      try {
        var prefs = JSON.parse(localStorage.getItem('sccc.prefs.v2') || '{}');
        document.documentElement.setAttribute('data-theme', prefs.theme === 'dark' ? 'dark' : 'light');
      } catch (err) { /* default light */ }
    })();
  </script>`;

/* ------------------------------------------------------------------ demo */
const demoScripts = `  <script>
window.SCCC_SEED = ${jsonLiteral(seed)};
window.SCCC_DEMO_EXTRA = ${jsonLiteral(demoExtra)};
  </script>
  <script>
${bundle({ includeDemo: true })}
  </script>`;

const demoHtml = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
${HEAD_COMMON}
  <title>UniSZA SCCC · Collaboration Command Centre (demo)</title>
${BOOTSTRAP_THEME}
  <style>
${css}
  </style>
</head>
<body>
${shell}
<noscript><p style="padding:24px;font-family:sans-serif">This dashboard requires JavaScript. Enable it and reload the page.</p></noscript>
${demoScripts}
</body>
</html>
`;

fs.writeFileSync(path.join(ROOT, 'index.html'), demoHtml);

/* --------------------------------------------------- mobile frame preview */
const mobile = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>UniSZA SCCC · Mobile preview</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center; gap: 18px;
      background: radial-gradient(circle at 30% 10%, #17342e, #070d14 60%);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #cfe0dc; padding: 32px 16px; box-sizing: border-box;
    }
    .frame {
      width: 402px; height: 844px; max-height: calc(100vh - 96px);
      background: #0b1220; border-radius: 46px; padding: 12px;
      box-shadow: 0 40px 120px -30px rgba(0,0,0,.9), inset 0 0 0 2px #22303f;
      position: relative;
    }
    .notch {
      position: absolute; top: 22px; left: 50%; transform: translateX(-50%);
      width: 116px; height: 26px; background: #05090f; border-radius: 16px; z-index: 2;
    }
    iframe { width: 100%; height: 100%; border: 0; border-radius: 36px; background: #fff; }
    .caption { text-align: center; font-size: 12px; color: #6f8a86; letter-spacing: .04em; }
    .caption strong { color: #d7e8e4; font-weight: 600; }
    a { color: #4ecfae; }
  </style>
</head>
<body>
  <div class="frame"><div class="notch"></div><iframe src="index.html" title="Mobile preview of the SCCC dashboard"></iframe></div>
  <p class="caption"><strong>UniSZA SCCC</strong> · 390 × 844 · same demo build as <a href="index.html">index.html</a></p>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, '_preview_mobile.html'), mobile);

/* ------------------------------------------------------------- apps script */
const GAS_DIR = path.join(ROOT, 'apps-script');
const gasScripts = `  <script>
${bundle({ includeDemo: false })}
  </script>`;

const gasIndex = `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
${HEAD_COMMON}
  <base target="_top">
  <title><?= CONFIG.SYSTEM_SHORT ?> · <?= CONFIG.SYSTEM_NAME ?></title>
${BOOTSTRAP_THEME}
  <?!= include('Styles'); ?>
</head>
<body>
<?!= include('Components'); ?>
<?!= include('Scripts'); ?>
</body>
</html>
`;

const gasComponents = `${shell}
<noscript><div style="padding:32px;font-family:sans-serif">This dashboard requires JavaScript. Enable it and reload the page.</div></noscript>`;

const gasStyles = `<style>
${css}
</style>`;

fs.writeFileSync(path.join(GAS_DIR, 'Index.html'), gasIndex);
fs.writeFileSync(path.join(GAS_DIR, 'Styles.html'), gasStyles);
fs.writeFileSync(path.join(GAS_DIR, 'Components.html'), gasComponents);
fs.writeFileSync(path.join(GAS_DIR, 'Scripts.html'), gasScripts);

/* ------------------------------------------------------- server seed data */
const USER_REF_FIELDS = ['CreatedBy', 'AssignedBy', 'ReportedBy', 'UserID'];

function stripDemoUsers(rows) {
  return (rows || []).map(row => {
    const copy = { ...row };
    USER_REF_FIELDS.forEach(field => {
      if (Object.prototype.hasOwnProperty.call(copy, field)) copy[field] = null;
    });
    delete copy.IsDemo;
    return copy;
  });
}

const serverSeed = {
  meta: seed.meta,
  agencies: seed.agencies.map(({ IsDemo, ...rest }) => rest),
  collaborations: stripDemoUsers(seed.collaborations),
  faculties: seed.faculties,
  activities: stripDemoUsers(seed.activities),
  activityAssignments: stripDemoUsers(seed.activityAssignments),
  collabAssignments: stripDemoUsers(seed.collabAssignments),
  milestones: seed.milestones,
  reports: stripDemoUsers(seed.reports),
  documents: seed.documents || []
};

const seedGs = `/**
 * SeedData.gs — GENERATED FILE. Do not edit by hand.
 * Source: data/seed.json · regenerate with \`node build/build.mjs\`.
 *
 * Only source-supported records are seeded. Demo users, fictional overlay rows
 * and audit fixtures are excluded. Person references are intentionally null
 * until real accounts are registered in the Users worksheet.
 *
 * seedInitialData_() is idempotent: existing IDs are never duplicated or
 * overwritten, so manual edits survive repeated setup runs.
 */

var SEED_DATA = ${JSON.stringify(serverSeed, null, 2)};

function seedInitialData_() {
  var report = {};
  var collections = ['agencies', 'faculties', 'collaborations', 'collabAssignments', 'activities', 'activityAssignments', 'milestones', 'reports', 'documents'];

  collections.forEach(function (key) {
    var rows = SEED_DATA[key] || [];
    if (!rows.length) { report[key] = { inserted: 0, skipped: 0 }; return; }
    var existing = readObjects_(key);
    var existingIds = {};
    existing.forEach(function (row) { existingIds[String(row[CONFIG.ID_COLUMNS[key]])] = true; });

    var inserted = 0;
    var skipped = 0;
    rows.forEach(function (row) {
      var id = String(row[CONFIG.ID_COLUMNS[key]]);
      if (existingIds[id]) { skipped++; return; }
      var record = {};
      CONFIG.SCHEMAS[key].forEach(function (header) {
        record[header] = Object.prototype.hasOwnProperty.call(row, header) ? row[header] : null;
      });
      appendObject_(key, record);
      existingIds[id] = true;
      inserted++;
    });
    report[key] = { inserted: inserted, skipped: skipped };
  });

  return report;
}
`;

fs.writeFileSync(path.join(GAS_DIR, 'SeedData.gs'), seedGs);

/* ----------------------------------------------------------------- report */
const kb = n => Math.round((n / 1024) * 10) / 10 + ' KB';
console.log('Build complete');
console.log('  index.html               ' + kb(Buffer.byteLength(demoHtml)));
console.log('  _preview_mobile.html     ' + kb(Buffer.byteLength(mobile)));
console.log('  apps-script/Index.html   ' + kb(Buffer.byteLength(gasIndex)));
console.log('  apps-script/Scripts.html ' + kb(Buffer.byteLength(gasScripts)));
console.log('  apps-script/Styles.html  ' + kb(Buffer.byteLength(gasStyles)));
console.log('  apps-script/SeedData.gs  ' + kb(Buffer.byteLength(seedGs)));
console.log('  app sources              ' + appFiles.length + ' files');
