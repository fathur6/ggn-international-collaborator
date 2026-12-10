#!/usr/bin/env node
/**
 * tests/run.mjs — dependency-free test suite.
 *
 * Covers:
 *   1. Syntax of every application and Apps Script source file.
 *   2. Client/server permission parity across a scenario matrix.
 *   3. Synthetic fixture integrity and production data isolation.
 *   4. Derived status, KPI and health calculations.
 *   5. End-to-end demo workflows: create, report, scope, deny, version conflict.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    process.stdout.write(`  \u001b[32m✓\u001b[0m ${name}\n`);
  } catch (err) {
    failures.push({ name, message: err && err.stack ? err.stack.split('\n')[0] : String(err) });
    process.stdout.write(`  \u001b[31m✗\u001b[0m ${name}\n      ${err.message}\n`);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed++;
    process.stdout.write(`  \u001b[32m✓\u001b[0m ${name}\n`);
  } catch (err) {
    failures.push({ name, message: err && err.message ? err.message : String(err) });
    process.stdout.write(`  \u001b[31m✗\u001b[0m ${name}\n      ${err.message}\n`);
  }
}

function eq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error((label || 'value') + ' → expected ' + e + ', received ' + a);
}

function ok(value, label) {
  if (!value) throw new Error(label || 'expected truthy value');
}

function throws(fn, pattern, label) {
  try {
    const result = fn();
    if (result && typeof result.then === 'function') throw new Error('returned a promise; use rejects()');
  } catch (err) {
    if (pattern && !pattern.test(err.message)) throw new Error((label || 'error') + ': unexpected message "' + err.message + '"');
    return;
  }
  throw new Error((label || 'expected an error') + ' but nothing was thrown');
}

async function rejects(promise, pattern, label) {
  try {
    await promise;
  } catch (err) {
    if (pattern && !pattern.test(err.message)) throw new Error((label || 'rejection') + ': unexpected message "' + err.message + '"');
    return;
  }
  throw new Error((label || 'expected rejection') + ' but the promise resolved');
}

/* ---------------------------------------------------------------- sandbox */
function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    clear: () => map.clear(),
    key: i => Array.from(map.keys())[i] || null,
    get length() { return map.size; }
  };
}

function makeSandbox() {
  const sandbox = {
    console,
    JSON, Math, Date, Number, String, Boolean, Array, Object, Map, Set, Promise, RegExp,
    Error, TypeError, isNaN, parseInt, parseFloat, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout, crypto: globalThis.crypto,
    navigator: { clipboard: null },
    localStorage: memoryStorage()
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = {
    documentElement: { setAttribute() {} },
    querySelector() { return null; },
    createElement() { return { style: {}, appendChild() {}, click() {}, remove() {}, setAttribute() {} }; },
    body: { appendChild() {}, removeChild() {}, style: {} }
  };
  sandbox.Blob = class Blob { constructor(parts) { this.parts = parts; } };
  sandbox.URL = { createObjectURL: () => 'blob:test', revokeObjectURL() {} };
  vm.createContext(sandbox);
  return sandbox;
}

function load(sandbox, rel) {
  vm.runInContext(read(rel), sandbox, { filename: rel });
}

/* --------------------------------------------------------- client sandbox */
const client = makeSandbox();
load(client, 'src/app/00-util.js');
load(client, 'src/app/05-i18n.js');
load(client, 'src/app/10-config.js');
load(client, 'src/app/20-permissions.js');
load(client, 'src/app/30-derive.js');
load(client, 'src/app/40-adapter-demo.js');
load(client, 'src/app/50-charts.js');
load(client, 'src/app/60-ui.js');
load(client, 'src/app/65-view-kit.js');

client.SCCC_SEED = JSON.parse(read('data/seed.json'));
client.SCCC_DEMO_EXTRA = JSON.parse(read('data/demo-extra.json'));

const SCCC = client.SCCC;
const U = SCCC.U;
const D = SCCC.Derive;
const C = SCCC.C;
const ClientPerm = SCCC.Permissions;
const Demo = SCCC.demoAdapter;

/* --------------------------------------------------------- server sandbox */
const server = makeSandbox();
load(server, 'apps-script/Config.gs');
load(server, 'apps-script/Permissions.gs');
const ServerPerm = server.Perm;
const SERVER_CONFIG = server.CONFIG;

/* ------------------------------------------------------------------ suite */
console.log('\nUniSZA SCCC — test suite\n');

console.log('1. Source syntax');

function syntaxCheck(rel) {
  const source = read(rel);
  try {
    new vm.Script(source, { filename: rel });
  } catch (err) {
    throw new Error(rel + ': ' + err.message);
  }
}

const appFiles = fs.readdirSync(path.join(ROOT, 'src/app')).filter(f => f.endsWith('.js')).sort();
appFiles.forEach(file => {
  test(`src/app/${file} parses`, () => syntaxCheck('src/app/' + file));
});

const gsFiles = fs.readdirSync(path.join(ROOT, 'apps-script')).filter(f => f.endsWith('.gs')).sort();
gsFiles.forEach(file => {
  test(`apps-script/${file} parses`, () => syntaxCheck('apps-script/' + file));
});

test('generated apps-script/Scripts.html embeds a parseable bundle', () => {
  const html = read('apps-script/Scripts.html');
  const match = html.match(/<script>([\s\S]*)<\/script>/);
  ok(match, 'script block missing');
  new vm.Script(match[1], { filename: 'Scripts.html' });
});

test('index.html contains the demo seed and application shell', () => {
  const html = read('index.html');
  ok(html.includes('window.SCCC_SEED'), 'seed missing');
  ok(html.includes('id="app"'), 'shell missing');
  ok(!/<script[^>]+src=/.test(html), 'preview must not depend on external scripts');
  ok(!/https?:\/\/fonts\.googleapis/.test(html), 'preview must not depend on remote fonts');
});

console.log('\n2. Permission parity (client ↔ server)');

test('spreadsheet access requires the configured property and never falls back', () => {
  let property = null;
  const opened = [];
  server.PropertiesService = { getScriptProperties: () => ({ getProperty: () => property }) };
  server.SpreadsheetApp = { openById: id => { opened.push(id); return { id }; } };
  server.CONFIG.SPREADSHEET_ID = 'ignored-legacy-value';
  [null, '', '   '].forEach(value => {
    property = value;
    throws(() => server.getSpreadsheet_(), /SPREADSHEET_ID.*Script Properties/);
  });
  eq(opened.length, 0, 'must fail before spreadsheet access');
  property = ' configured-test-sheet ';
  eq(server.getSpreadsheet_().id, 'configured-test-sheet');
  eq(opened, ['configured-test-sheet']);
  delete server.CONFIG.SPREADSHEET_ID;
});

test('production seeding makes no reads or writes and preserves existing records', () => {
  const production = makeSandbox();
  const existing = [{ AgencyID: 'EXISTING-PRIVATE-ROW', AgencyName: 'Existing record' }];
  const before = JSON.stringify(existing);
  ['readObjects_', 'appendObject_', 'updateObject_', 'deleteObject_'].forEach(name => {
    production[name] = () => { throw new Error('Production seeding must not access spreadsheet rows'); };
  });
  load(production, 'apps-script/SeedData.gs');
  for (let run = 0; run < 2; run++) {
    eq(production.seedInitialData_(), { disabled: true, inserted: 0, skipped: 0 });
  }
  eq(JSON.stringify(existing), before);
  const deployed = read('apps-script/SeedData.gs') + read('apps-script/Scripts.html');
  ok(!/SCCC_SEED|SCCC_DEMO_EXTRA|var SEED_DATA|Northstar Institute|demo\.pic@example\.org/.test(deployed), 'demo fixtures leaked into production bundle');
});

test('role capability matrices are identical', () => {
  Object.keys(SERVER_CONFIG.ROLE_CAPABILITIES).forEach(role => {
    const serverCaps = ServerPerm.capabilitiesFor(role).slice().sort();
    const clientCaps = ClientPerm.capabilitiesFor(role).slice().sort();
    eq(clientCaps, serverCaps, 'capabilities for ' + role);
  });
});

const fixture = {
  collaborations: [
    { CollaborationID: 'COL-A', AgencyID: 'AGY-1', Visibility: 'EXTERNAL', AgreementStatus: 'VERIFIED_SIGNED' },
    { CollaborationID: 'COL-B', AgencyID: 'AGY-2', Visibility: 'EXTERNAL', AgreementStatus: 'REPORTED_SIGNED' },
    { CollaborationID: 'COL-C', AgencyID: 'AGY-1', Visibility: 'INTERNAL', AgreementStatus: 'DRAFTING' }
  ],
  activities: [
    { ActivityID: 'ACT-A1', CollaborationID: 'COL-A', FacultyID: 'FAC-1', Visibility: 'EXTERNAL' },
    { ActivityID: 'ACT-A2', CollaborationID: 'COL-A', FacultyID: 'FAC-2', Visibility: 'INTERNAL' },
    { ActivityID: 'ACT-A3', CollaborationID: 'COL-A', FacultyID: null, Visibility: 'EXTERNAL' },
    { ActivityID: 'ACT-B1', CollaborationID: 'COL-B', FacultyID: 'FAC-1', Visibility: 'EXTERNAL' },
    { ActivityID: 'ACT-C1', CollaborationID: 'COL-C', FacultyID: 'FAC-1', Visibility: 'INTERNAL' }
  ],
  collabAssignments: [
    { AssignmentID: 'X1', CollaborationID: 'COL-A', FacultyID: 'FAC-1', UserID: 'U-FA1', Status: 'ACTIVE' },
    { AssignmentID: 'X2', CollaborationID: 'COL-A', FacultyID: 'FAC-2', UserID: null, Status: 'ACTIVE' },
    { AssignmentID: 'X3', CollaborationID: 'COL-B', FacultyID: 'FAC-1', UserID: 'U-FA1', Status: 'ACTIVE' },
    { AssignmentID: 'X4', CollaborationID: 'COL-C', FacultyID: 'FAC-1', UserID: 'U-FA1', Status: 'ACTIVE' }
  ],
  activityAssignments: [
    { AssignmentID: 'Y1', ActivityID: 'ACT-A1', UserID: 'U-PIC1', Status: 'ACTIVE' },
    { AssignmentID: 'Y2', ActivityID: 'ACT-B1', UserID: 'U-PIC2', Status: 'ACTIVE' }
  ]
};

const ROLES = ['SUPER_ADMIN', 'FACULTY_ADMIN', 'PIC', 'AGENCY_VIEWER'];
const sessions = [
  { id: 'super', user: { UserID: 'U-SA', FullName: 'Super', Email: 'sa@x', Role: 'SUPER_ADMIN' } },
  { id: 'faculty-1', user: { UserID: 'U-FA1', FullName: 'Faculty 1', Email: 'fa1@x', Role: 'FACULTY_ADMIN', FacultyID: 'FAC-1' } },
  { id: 'faculty-2', user: { UserID: 'U-FA2', FullName: 'Faculty 2', Email: 'fa2@x', Role: 'FACULTY_ADMIN', FacultyID: 'FAC-2' } },
  { id: 'pic-assigned', user: { UserID: 'U-PIC1', FullName: 'PIC 1', Email: 'p1@x', Role: 'PIC', FacultyID: 'FAC-1' } },
  { id: 'pic-other', user: { UserID: 'U-PIC2', FullName: 'PIC 2', Email: 'p2@x', Role: 'PIC', FacultyID: 'FAC-2' } },
  { id: 'agency-1', user: { UserID: 'U-AG1', FullName: 'Agency 1', Email: 'a1@x', Role: 'AGENCY_VIEWER', AgencyID: 'AGY-1' } },
  { id: 'agency-2', user: { UserID: 'U-AG2', FullName: 'Agency 2', Email: 'a2@x', Role: 'AGENCY_VIEWER', AgencyID: 'AGY-2' } },
  { id: 'inactive', user: { UserID: 'U-OFF', FullName: 'Inactive', Email: 'off@x', Role: 'SUPER_ADMIN', Status: 'INACTIVE' } }
];

function buildSessions(P) {
  return sessions.map(s => ({ id: s.id, session: P.buildSession(s.user) }));
}

function sorted(setLike) {
  return Array.from(setLike).sort();
}

test('server and client resolve identical scopes for every role', () => {
  const clientSessions = buildSessions(ClientPerm);
  const serverSessions = buildSessions(ServerPerm);
  clientSessions.forEach((cs, index) => {
    const ss = serverSessions[index];
    eq(sorted(ClientPerm.visibleCollaborationIDs(cs.session, fixture)), sorted(ServerPerm.visibleCollaborationIDs(ss.session, fixture)), 'collaborations · ' + cs.id);
    eq(sorted(ClientPerm.visibleActivityIDs(cs.session, fixture)), sorted(ServerPerm.visibleActivityIDs(ss.session, fixture)), 'activities · ' + cs.id);
    fixture.activities.forEach(act => {
      eq(ClientPerm.canEditActivity(cs.session, act, fixture), ServerPerm.canEditActivity(ss.session, act, fixture), 'canEdit ' + act.ActivityID + ' · ' + cs.id);
    });
    fixture.activities.forEach(act => {
      eq(ClientPerm.canDeleteActivity(cs.session, act, fixture), ServerPerm.canDeleteActivity(ss.session, act, fixture), 'canDelete ' + act.ActivityID + ' · ' + cs.id);
    });
    fixture.collaborations.forEach(col => {
      eq(ClientPerm.canCreateActivity(cs.session, col, fixture), ServerPerm.canCreateActivity(ss.session, col, fixture), 'canCreate ' + col.CollaborationID + ' · ' + cs.id);
    });
  });
});

test('inactive accounts see nothing', () => {
  const inactive = ClientPerm.buildSession(sessions.find(s => s.id === 'inactive').user);
  eq(sorted(ClientPerm.visibleCollaborationIDs(inactive, fixture)), []);
  eq(ClientPerm.has(inactive, 'collab.view'), false);
});

test('agency viewers only receive externally shareable records', () => {
  const agency = ClientPerm.buildSession(sessions.find(s => s.id === 'agency-1').user);
  eq(sorted(ClientPerm.visibleCollaborationIDs(agency, fixture)), ['COL-A']);
  eq(sorted(ClientPerm.visibleActivityIDs(agency, fixture)), ['ACT-A1', 'ACT-A3']);
  eq(ClientPerm.canEditActivity(agency, fixture.activities[0], fixture), false);
});

test('faculty administrators are confined to their own faculty activities', () => {
  const faculty = ClientPerm.buildSession(sessions.find(s => s.id === 'faculty-1').user);
  const activity = fixture.activities.find(a => a.ActivityID === 'ACT-B1');
  ok(ClientPerm.canEditActivity(faculty, activity, fixture), 'should edit own faculty activity');
  const other = fixture.activities.find(a => a.ActivityID === 'ACT-A2');
  eq(ClientPerm.canEditActivity(faculty, other, fixture), false);
  const unassigned = fixture.activities.find(a => a.ActivityID === 'ACT-A3');
  eq(ClientPerm.canEditActivity(faculty, unassigned, fixture), false);
});

test('PICs only edit activities explicitly assigned to them', () => {
  const pic = ClientPerm.buildSession(sessions.find(s => s.id === 'pic-assigned').user);
  eq(ClientPerm.canEditActivity(pic, fixture.activities[0], fixture), true);
  eq(ClientPerm.canEditActivity(pic, fixture.activities[1], fixture), false);
  eq(ClientPerm.canEditActivity(pic, fixture.activities[3], fixture), false);
});

test('client treats user-supplied role strings as untrusted input', () => {
  const forged = { userID: 'x', role: 'SUPER_ADMIN', status: 'ACTIVE', capabilities: [] };
  eq(ClientPerm.has(forged, 'settings.manage'), false);
});

console.log('\n3. Seed data integrity');

const seed = client.SCCC_SEED;
const demo = client.SCCC_DEMO_EXTRA;

function assertUnique(rows, key, label) {
  const seen = new Set();
  rows.forEach(row => {
    const id = row[key];
    ok(id, label + ' row without ' + key);
    if (seen.has(id)) throw new Error(label + ' duplicate ' + key + ': ' + id);
    seen.add(id);
  });
}

test('public fixtures contain only explicitly synthetic records and reserved addresses', () => {
  for (const data of [seed, demo]) {
    eq(data.meta.synthetic, true);
    for (const [key, rows] of Object.entries(data)) {
      if (!Array.isArray(rows)) continue;
      rows.forEach(row => eq(row.IsDemo, true, key + ' must be labelled synthetic'));
    }
    const emails = JSON.stringify(data).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    emails.forEach(email => ok(email.endsWith('@example.org'), 'non-example account in fixture'));
    const urls = JSON.stringify(data).match(/https?:[^"\s]+/g) || [];
    urls.forEach(url => eq(new URL(url).hostname, 'example.org', 'fixture URL host'));
  }
  eq(seed.agencies.length, 5);
});

test('identifiers are unique and relationships resolve', () => {
  ['agencies', 'collaborations', 'activities', 'faculties', 'users', 'milestones', 'reports', 'collabAssignments', 'activityAssignments'].forEach(key => {
    assertUnique(seed[key], key === 'users' ? 'UserID' : key === 'milestones' ? 'MilestoneID'
      : key === 'reports' ? 'ReportID'
        : key === 'collabAssignments' || key === 'activityAssignments' ? 'AssignmentID'
          : key === 'agencies' ? 'AgencyID' : key === 'faculties' ? 'FacultyID' : key === 'collaborations' ? 'CollaborationID' : 'ActivityID', key);
  });

  const agencyIds = new Set(seed.agencies.map(a => a.AgencyID));
  seed.collaborations.forEach(c => ok(agencyIds.has(c.AgencyID), 'collaboration ' + c.CollaborationID + ' has unknown agency'));

  const collabIds = new Set(seed.collaborations.map(c => c.CollaborationID));
  seed.activities.forEach(a => ok(collabIds.has(a.CollaborationID), 'activity ' + a.ActivityID + ' has unknown collaboration'));

  const activityIds = new Set(seed.activities.map(a => a.ActivityID));
  seed.milestones.forEach(m => ok(activityIds.has(m.ActivityID), 'milestone ' + m.MilestoneID + ' has unknown activity'));
  seed.reports.forEach(r => ok(activityIds.has(r.ActivityID), 'report ' + r.ReportID + ' has unknown activity'));
  seed.activityAssignments.forEach(a => ok(activityIds.has(a.ActivityID), 'assignment has unknown activity'));
  seed.collabAssignments.forEach(a => ok(collabIds.has(a.CollaborationID), 'collab assignment has unknown collaboration'));

  const facultyIds = new Set(seed.faculties.map(f => f.FacultyID));
  seed.activities.filter(a => a.FacultyID).forEach(a => ok(facultyIds.has(a.FacultyID), 'activity faculty unknown'));
  seed.collabAssignments.filter(a => a.FacultyID).forEach(a => ok(facultyIds.has(a.FacultyID), 'collab assignment faculty unknown'));
});

test('statuses and classifications use the controlled vocabulary', () => {
  seed.collaborations.forEach(c => {
    ok(C.AGREEMENT_TYPES[c.AgreementType], 'agreement type ' + c.AgreementType);
    ok(C.AGREEMENT_STATUS[c.AgreementStatus], 'agreement status ' + c.AgreementStatus);
    ok(C.VERIFICATION[c.VerificationStatus], 'verification ' + c.VerificationStatus);
    ok(['INTERNAL', 'EXTERNAL'].includes(c.Visibility), 'visibility ' + c.Visibility);
  });
  seed.activities.forEach(a => {
    ok(C.ACTIVITY_STATUS[a.ActivityStatus], 'activity status ' + a.ActivityStatus);
    ok(C.ACTIVITY_CLASSIFICATION[a.ActivityClassification], 'classification ' + a.ActivityClassification);
  });
  demo.activities.forEach(a => ok(C.ACTIVITY_STATUS[a.ActivityStatus], 'demo status ' + a.ActivityStatus));
});

test('potential areas never carry progress, dates or approval signals', () => {
  const potential = seed.activities.filter(a => a.ActivityClassification === 'POTENTIAL_AREA');
  ok(potential.length >= 1, 'expected synthetic potential activities');
  potential.forEach(a => {
    eq(a.ProgressPercentage, null, a.ActivityID + ' progress');
    eq(a.PlannedStartDate, null, a.ActivityID + ' planned start');
    eq(a.TargetCompletionDate, null, a.ActivityID + ' target');
    eq(a.ActivityStatus, 'NOT_STARTED', a.ActivityID + ' status');
  });
});

test('synthetic agreement references are explicitly marked as demo values', () => {
  seed.collaborations.filter(c => c.ReferenceNumber).forEach(c => ok(c.ReferenceNumber.startsWith('DEMO-')));
});

test('unscheduled synthetic engagement keeps its date unset', () => {
  const appointment = seed.activities.find(a => a.ActivityID === 'ACT-LUMEN-001');
  ok(appointment, 'appointment activity missing');
  eq(appointment.ActualStartDate, null);
  eq(appointment.TargetCompletionDate, null);
  eq(appointment.ProgressPercentage, null);
});

test('one synthetic MoU shares an instrument across three faculties', () => {
  const itu = seed.collaborations.find(c => c.CollaborationID === 'COL-NORTHSTAR-2026');
  const faculties = seed.collabAssignments.filter(a => a.CollaborationID === itu.CollaborationID).map(a => a.FacultyID).sort();
  eq(faculties, ['FAC-FIK', 'FAC-FPP', 'FAC-FRIT']);
  eq(seed.collaborations.filter(c => c.AgencyID === 'AGY-NORTHSTAR').length, 1, 'parent agreement must not be duplicated');
});

test('one agency can hold multiple instruments (synthetic Pinebridge examples)', () => {
  const instruments = demo.collaborations.filter(c => c.AgencyID === 'AGY-PINEBRIDGE');
  ok(instruments.length >= 2, 'expected MoU and LoI');
  ok(new Set(instruments.map(c => c.AgreementType)).size >= 2, 'expected different instrument types');
});

test('synthetic dates are valid ISO dates', () => {
  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
  seed.collaborations.forEach(c => {
    ['EngagementDate', 'SigningDate'].forEach(field => {
      if (c[field]) ok(isoPattern.test(c[field]), field + ' invalid on ' + c.CollaborationID);
    });
  });
  seed.activities.forEach(a => {
    ['PlannedStartDate', 'TargetCompletionDate', 'ActualCompletionDate'].forEach(field => {
      if (a[field]) ok(isoPattern.test(a[field]), field + ' invalid on ' + a.ActivityID);
    });
  });
});

console.log('\n4. Derived intelligence');

const ctxSeed = D.contextData(null, seed);

test('effective status recalculates overdue from the target date', () => {
  const base = { ActivityStatus: 'IN_PROGRESS', ProgressPercentage: 40, TargetCompletionDate: '2026-01-01' };
  eq(D.effectiveStatus(base, '2026-06-01'), 'OVERDUE');
  eq(D.effectiveStatus(base, '2025-12-01'), 'IN_PROGRESS');
  eq(D.effectiveStatus({ ActivityStatus: 'COMPLETED', ProgressPercentage: 100, TargetCompletionDate: '2026-01-01' }, '2026-06-01'), 'COMPLETED');
  eq(D.effectiveStatus({ ActivityStatus: 'ON_HOLD', ProgressPercentage: 20, TargetCompletionDate: '2026-01-01' }, '2026-06-01'), 'ON_HOLD');
});

test('lifecycle stages keep their own status and explain themselves', () => {
  eq(C.ACTIVITY_LIFECYCLE.length, 8, 'eight documented stages');
  C.ACTIVITY_LIFECYCLE.forEach(key => {
    ok(C.ACTIVITY_STATUS[key], 'missing stage ' + key);
    ok((C.ACTIVITY_STATUS[key].definition || '').length > 40, 'stage needs a definition: ' + key);
  });
  eq(D.effectiveStatus({ ActivityStatus: 'IN_PREPARATION', ProgressPercentage: 0, TargetCompletionDate: '2025-01-01' }, '2026-06-01'), 'IN_PREPARATION', 'a proposal in preparation is never overdue');
  eq(D.effectiveStatus({ ActivityStatus: 'PENDING_APPROVAL' }, '2026-06-01'), 'PENDING_APPROVAL');
  eq(D.effectiveStatus({ ActivityStatus: 'APPROVED_NOT_STARTED' }, '2026-06-01'), 'APPROVED_NOT_STARTED');
  eq(D.effectiveStatus({ ActivityStatus: 'NOT_APPROVED' }, '2026-06-01'), 'NOT_APPROVED');
  eq(D.effectiveStatus({ ActivityStatus: 'ONGOING', ProgressPercentage: 10, TargetCompletionDate: '2027-01-01' }, '2026-06-01'), 'ONGOING');
  eq(D.effectiveStatus({ ActivityStatus: 'ONGOING', ProgressPercentage: 10, TargetCompletionDate: '2026-01-01' }, '2026-06-01'), 'OVERDUE');
});

test('lifecycle buckets fold legacy stages into the stage they describe', () => {
  eq(D.lifecycleStage('NOT_STARTED'), 'APPROVED_NOT_STARTED');
  eq(D.lifecycleStage('IN_PROGRESS'), 'ONGOING');
  eq(D.lifecycleStage('AT_RISK'), 'ONGOING');
  eq(D.lifecycleStage('OVERDUE'), 'ONGOING');
  eq(D.lifecycleStage('ON_HOLD'), 'ON_HOLD');
  eq(D.lifecycleStage('NOT_APPROVED'), 'NOT_APPROVED');
  eq(D.lifecycleStage(''), 'APPROVED_NOT_STARTED');

  const fixture = {
    agencies: [], collaborations: [], faculties: [], users: [],
    collabAssignments: [], activityAssignments: [], reports: [], documents: [], settings: {},
    activities: [
      { ActivityID: 'A1', ActivityStatus: 'IN_PREPARATION', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A2', ActivityStatus: 'PENDING_APPROVAL', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A3', ActivityStatus: 'NOT_STARTED', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A4', ActivityStatus: 'IN_PROGRESS', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A5', ActivityStatus: 'ON_HOLD', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A6', ActivityStatus: 'COMPLETED', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A7', ActivityStatus: 'NOT_APPROVED', ActivityClassification: 'IMPLEMENTATION' },
      { ActivityID: 'A8', ActivityStatus: 'CANCELLED', ActivityClassification: 'IMPLEMENTATION' }
    ]
  };
  const kpis = D.globalKPIs(fixture);
  eq(JSON.stringify(kpis.lifecycle), JSON.stringify({
    IN_PREPARATION: 1, PENDING_APPROVAL: 1, APPROVED_NOT_STARTED: 1, ONGOING: 1,
    ON_HOLD: 1, COMPLETED: 1, NOT_APPROVED: 1, CANCELLED: 1
  }));
  eq(kpis.ids.lifecycle_ON_PREPARATION, undefined);
  eq(kpis.ids.lifecycle_IN_PREPARATION.join(','), 'A1');
  eq(kpis.ids.lifecycle_APPROVED_NOT_STARTED.join(','), 'A3');
  eq(kpis.ids.lifecycle_ONGOING.join(','), 'A4');
});

test('global KPIs do not count exploratory discussions as signed agreements', () => {
  const kpis = D.globalKPIs(seed);
  eq(kpis.verifiedMoU, 1, 'verified MoU');
  eq(kpis.reportedMoU, 2, 'reported MoU');
  eq(kpis.verifiedLoI, 0, 'verified LoI');
  eq(kpis.reportedLoI, 1, 'reported LoI');
  eq(kpis.exploratory, 1, 'exploratory');
  eq(kpis.awaitingVerification, 3, 'awaiting verification');
  eq(kpis.agencies, 5, 'synthetic partner institutions');
});

test('completion rate is null when no progress values exist and never invented', () => {
  const sparse = { agencies: [], collaborations: [], activities: [{ ActivityID: 'A', ActivityClassification: 'IMPLEMENTATION', ProgressPercentage: null, ActivityStatus: 'IN_PROGRESS' }], faculties: [], users: [], collabAssignments: [], activityAssignments: [], reports: [], documents: [], settings: {} };
  eq(D.globalKPIs(sparse).completionRate, null);
});

test('health is transparent and scores exploratory records as not assessed', () => {
  const exploratory = seed.collaborations.find(c => c.AgreementType === 'EXPLORATORY');
  const health = D.health(exploratory, ctxSeed, D.settings(seed));
  eq(health.classification, 'NOT_ASSESSED');
  ok(health.factors.length === 5, 'expected five weighted factors');
  ok(health.factors.every(f => typeof f.why === 'string' && f.why.length > 5), 'every factor needs an explanation');
  ok(health.reason.length > 10, 'classification needs a reason');
});

test('health flags a signed agreement with no implementation activity', () => {
  const on = seed.collaborations.find(c => c.CollaborationID === 'COL-LUMEN-2026');
  const health = D.health(on, ctxSeed, D.settings(seed));
  eq(health.implementationCount, 0);
  ok(['CRITICAL', 'ATTENTION', 'NOT_ASSESSED'].includes(health.classification));
  const kpis = D.globalKPIs(seed);
  ok(kpis.ids.withoutImplementation.includes('COL-LUMEN-2026'), 'the sample LoI should be flagged as lacking implementation');
});

test('notifications are generated with navigable routes', () => {
  const session = ClientPerm.buildSession(seed.users.find(u => u.Role === 'SUPER_ADMIN'));
  const list = D.notifications(session, seed);
  ok(list.length > 0, 'expected alerts');
  list.forEach(n => ok(/^#\//.test(n.route), 'notification route must be a hash route'));
  ok(list.some(n => n.title.indexOf('verification') !== -1 || n.title.indexOf('report') !== -1), 'expected verification or reporting alert');
});

await testAsync('agency viewers receive no internal reports or documents', async () => {
  const viewer = seed.users.find(u => u.Role === 'AGENCY_VIEWER' && u.AgencyID === 'AGY-NORTHSTAR');
  const payload = await Demo.bootstrap({ userID: viewer.UserID });
  eq(payload.session.role, 'AGENCY_VIEWER');
  ok(payload.data.collaborations.length >= 1);
  payload.data.collaborations.forEach(c => eq(c.AgencyID, 'AGY-NORTHSTAR'));
  payload.data.reports.forEach(r => eq(r.Visibility, 'EXTERNAL'));
  payload.data.documents.forEach(d => eq(d.Visibility, 'EXTERNAL'));
  eq(payload.data.users.length, 0);
});

test('CSV export neutralises formula injection', () => {
  const csv = U.toCsv([{ key: 'a', label: 'A' }], [{ a: '=HYPERLINK("http://evil")' }, { a: '+1+2' }, { a: 'normal, value' }]);
  ok(csv.includes("'=HYPERLINK"), 'formula must be neutralised');
  ok(csv.includes("'+1+2"), 'leading plus must be neutralised');
  ok(csv.includes('"normal, value"'), 'comma values must be quoted');
});

test('dates are handled as timezone-stable ISO values', () => {
  eq(U.toIsoDate('2026-11-02'), '2026-11-02');
  eq(U.toIsoDate(new Date(2026, 10, 2)), '2026-11-02');
  eq(U.dayDiff('2026-11-12', '2026-11-02'), 10);
  eq(U.fmtDate('2026-11-02'), '2 Nov 2026');
});

test('faculty administrators may delete their own faculty activity, never another', () => {
  const faculty = ClientPerm.buildSession(sessions.find(s => s.id === 'faculty-1').user);
  const own = fixture.activities.find(a => a.ActivityID === 'ACT-B1');
  const other = fixture.activities.find(a => a.ActivityID === 'ACT-A2');
  eq(ClientPerm.canDeleteActivity(faculty, own, fixture), true, 'own faculty delete');
  eq(ClientPerm.canDeleteActivity(faculty, other, fixture), false, 'other faculty delete');
  const pic = ClientPerm.buildSession(sessions.find(s => s.id === 'pic-assigned').user);
  eq(ClientPerm.canDeleteActivity(pic, fixture.activities[0], fixture), false, 'PIC cannot delete');
  const agency = ClientPerm.buildSession(sessions.find(s => s.id === 'agency-1').user);
  eq(ClientPerm.canDeleteActivity(agency, fixture.activities[0], fixture), false, 'agency cannot delete');
});

test('the user key is the institutional email', () => {
  seed.users.forEach(u => eq(u.UserID, u.Email.toLowerCase(), 'user key mismatch for ' + u.Email));
  seed.activityAssignments.forEach(a => ok(a.UserID.indexOf('@') !== -1, 'assignment must reference an email'));
  seed.reports.forEach(r => ok(r.ReportedBy.indexOf('@') !== -1, 'report author must be an email'));
});

console.log('\n5. Demo workflows');

let demoState;

await testAsync('opening this build replaces legacy cached records with synthetic fixtures', async () => {
  client.localStorage.setItem(C.APP.storageKey, JSON.stringify({
    schema: 3, agencies: [{ AgencyID: 'LEGACY-CACHED-RECORD' }], users: []
  }));
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  eq(payload.session.role, 'SUPER_ADMIN');
  ok(payload.data.agencies.every(a => a.IsDemo), 'all restored records must be synthetic');
  ok(!client.localStorage.getItem(C.APP.storageKey).includes('LEGACY-CACHED-RECORD'), 'legacy cache was retained');
});

await testAsync('disabling extra examples retains the core synthetic dataset', async () => {
  await Demo.setDemoOverlay(false);
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  eq(payload.data.agencies.length, seed.agencies.length);
  eq(payload.data.collaborations.length, seed.collaborations.length);
  ok(payload.data.agencies.every(a => a.IsDemo && !a.IsDemoExtra));
});

await testAsync('reset restores the seeded dataset', async () => {
  await Demo.reset({});
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  eq(payload.session.role, 'SUPER_ADMIN');
  eq(payload.data.agencies.length, seed.agencies.length + demo.agencies.length);
  eq(payload.data.collaborations.length, seed.collaborations.length + demo.collaborations.length);
  demoState = payload;
});

let createdAgencyId;
await testAsync('super administrator can create an agency', async () => {
  const res = await Demo.saveAgency(demoState.session, {
    AgencyName: 'Test Partner University', ShortName: 'TPU', AgencyType: 'UNIVERSITY', Country: 'Malaysia', Status: 'ACTIVE'
  });
  createdAgencyId = res.record.AgencyID;
  ok(createdAgencyId, 'agency id');
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  ok(payload.data.agencies.some(a => a.AgencyID === createdAgencyId));
});

await testAsync('a faculty administrator can create an instrument for their own faculty in the demo too', async () => {
  const dean = ClientPerm.buildSession({ UserID: 'demo.frit@example.org', Role: 'FACULTY_ADMIN', FacultyID: 'FAC-FRIT', Status: 'ACTIVE' });
  const created = await Demo.saveCollaboration(dean, {
    AgencyID: createdAgencyId,
    CollaborationTitle: 'FRIT proposal with the test partner',
    AgreementType: 'MOU',
    AgreementStatus: 'VERIFIED_SIGNED',
    VerificationStatus: 'VERIFIED',
    Visibility: 'EXTERNAL',
    SigningDate: '2026-01-01',
    FacultyIDs: ['FAC-FIK']
  });
  eq(created.record.AgreementStatus, 'DRAFTING', 'approval stays with PPS');
  eq(created.record.VerificationStatus, 'PENDING_VERIFICATION');
  eq(created.record.Visibility, 'INTERNAL');
  ok(!created.record.SigningDate, 'signing date is cleared');

  const payload = await Demo.bootstrap({ userID: 'demo.frit@example.org' });
  const faculties = payload.data.collabAssignments
    .filter(a => a.CollaborationID === created.record.CollaborationID)
    .map(a => a.FacultyID);
  eq(faculties, ['FAC-FRIT'], 'the instrument belongs to the creator faculty');

  await rejects(Demo.saveCollaboration(dean, { CollaborationID: created.record.CollaborationID, CollaborationTitle: 'Edit' }),
    /not permit|super administrator/i, 'a faculty administrator cannot edit an existing instrument');
});

await testAsync('a faculty can propose an activity under another faculty signed instrument', async () => {
  const signed = await Demo.saveCollaboration(demoState.session, {
    AgencyID: createdAgencyId,
    CollaborationTitle: 'Institutional MoU open to faculty proposals',
    AgreementType: 'MOU',
    AgreementStatus: 'VERIFIED_SIGNED',
    VerificationStatus: 'VERIFIED',
    FacultyIDs: ['FAC-FIK']
  });
  const dean = ClientPerm.buildSession({ UserID: 'demo.frit@example.org', Role: 'FACULTY_ADMIN', FacultyID: 'FAC-FRIT', Status: 'ACTIVE' });

  const targets = await Demo.proposalTargets(dean, createdAgencyId);
  ok(targets.targets.some(t => t.CollaborationID === signed.record.CollaborationID), 'the signed instrument is offered to other faculties');

  const created = await Demo.saveActivity(dean, {
    CollaborationID: signed.record.CollaborationID,
    ActivityTitle: 'FRIT mobility proposal',
    ActivityClassification: 'IMPLEMENTATION',
    ActivityCategory: 'MOBILITY',
    ActivityStatus: 'IN_PREPARATION',
    FacultyID: 'FAC-FRIT'
  });
  ok(created.record.ActivityID, 'the activity is created');
  eq(created.record.FacultyID, 'FAC-FRIT');

  const payload = await Demo.bootstrap({ userID: 'demo.frit@example.org' });
  ok(payload.data.collaborations.some(c => c.CollaborationID === signed.record.CollaborationID),
    'the instrument becomes visible through the proposal');
  ok(payload.data.activities.some(a => a.ActivityID === created.record.ActivityID), 'the activity is visible to its faculty');
});

let createdCollabId;
await testAsync('super administrator can create a collaboration and assign two faculties', async () => {
  const res = await Demo.saveCollaboration(demoState.session, {
    AgencyID: createdAgencyId,
    CollaborationTitle: 'Test Collaboration on Applied Research',
    AgreementType: 'MOU',
    AgreementStatus: 'REPORTED_SIGNED',
    VerificationStatus: 'PENDING_VERIFICATION',
    SigningDate: '2026-11-20',
    Visibility: 'EXTERNAL',
    FacultyIDs: ['FAC-FRIT', 'FAC-FIK']
  });
  createdCollabId = res.record.CollaborationID;
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  const created = payload.data.collaborations.find(c => c.CollaborationID === createdCollabId);
  ok(created, 'collaboration must exist');
  const faculties = payload.data.collabAssignments.filter(a => a.CollaborationID === createdCollabId).map(a => a.FacultyID).sort();
  eq(faculties, ['FAC-FIK', 'FAC-FRIT']);
});

let createdActivityId;
await testAsync('activity can be created with a PIC and appears in the register scope', async () => {
  const res = await Demo.saveActivity(demoState.session, {
    CollaborationID: createdCollabId,
    ActivityTitle: 'Joint research workshop',
    ActivityClassification: 'IMPLEMENTATION',
    ActivityCategory: 'RESEARCH',
    FacultyID: 'FAC-FRIT',
    ActivityStatus: 'NOT_STARTED',
    PlannedStartDate: '2026-12-01',
    TargetCompletionDate: '2027-03-31',
    Visibility: 'EXTERNAL',
    PICUserIDs: ['demo.pic@example.org']
  });
  createdActivityId = res.record.ActivityID;
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  ok(payload.data.activities.some(a => a.ActivityID === createdActivityId));
  ok(payload.data.activityAssignments.some(a => a.ActivityID === createdActivityId && a.UserID === 'demo.pic@example.org'));
});

await testAsync('progress report appends history and updates the activity', async () => {
  const before = await Demo.bootstrap({ userID: 'demo.pic@example.org' });
  const res = await Demo.submitReport(before.session, {
    ActivityID: createdActivityId,
    ReportDate: '2026-12-02',
    ProgressPercentage: 35,
    ProgressDescription: 'Workshop curriculum agreed; venue confirmed.',
    Achievements: 'Curriculum and facilitators confirmed.',
    Challenges: 'Visa processing for incoming speakers.',
    CorrectiveActions: 'Submit visa documents two weeks earlier.',
    NextAction: 'Run the workshop in February.',
    Visibility: 'EXTERNAL'
  });
  ok(res.report.ReportID, 'report id');
  const after = await Demo.bootstrap({ userID: 'demo.pic@example.org' });
  const activity = after.data.activities.find(a => a.ActivityID === createdActivityId);
  eq(activity.ProgressPercentage, 35);
  eq(activity.ActivityStatus, 'IN_PROGRESS');
  eq(activity.ActualStartDate, '2026-12-02');
  const reports = after.data.reports.filter(r => r.ActivityID === createdActivityId);
  eq(reports.length, 1);
});

await testAsync('PIC cannot edit an activity outside their assignment', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.pic@example.org' });
  const other = seed.activities.find(a => a.ActivityID === 'ACT-CEDAR-003');
  ok(other, 'cross-scope fixture must exist');
  await rejects(Demo.saveActivity(payload.session, Object.assign({}, other, { ProgressPercentage: 50 })), /scope|permit/i, 'cross-scope edit');
});

await testAsync('faculty administrator cannot create an activity for another faculty', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.fik@example.org' });
  await rejects(Demo.saveActivity(payload.session, {
    CollaborationID: createdCollabId,
    ActivityTitle: 'Unauthorised activity',
    ActivityClassification: 'IMPLEMENTATION',
    FacultyID: 'FAC-FRIT',
    ActivityStatus: 'NOT_STARTED'
  }), /own faculty|scope|permit/i, 'cross-faculty create');
});

await testAsync('external agency account is strictly read-only', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.northstar@example.org' });
  const ituActivity = payload.data.activities[0];
  await rejects(Demo.saveActivity(payload.session, Object.assign({}, ituActivity, { ProgressPercentage: 90 })), /permit|forbidden|role/i, 'agency write');
  await rejects(Demo.saveCollaboration(payload.session, { AgencyID: 'AGY-NORTHSTAR', CollaborationTitle: 'x', AgreementType: 'MOU' }), /permit|forbidden/i, 'agency collaboration write');
  await rejects(Demo.saveAgency(payload.session, { AgencyName: 'x', AgencyType: 'UNIVERSITY' }), /permit|forbidden/i, 'agency master write');
});

await testAsync('stale version numbers are rejected instead of silently overwriting', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  const activity = payload.data.activities.find(a => a.ActivityID === createdActivityId);
  await Demo.saveActivity(payload.session, Object.assign({}, activity, { ProgressPercentage: 40 }));
  await rejects(Demo.saveActivity(payload.session, Object.assign({}, activity, { ProgressPercentage: 55, Version: activity.Version })), /another user|VERSION|reload/i, 'stale version');
});

await testAsync('validation blocks invalid dates and out-of-range progress', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  await rejects(Demo.saveActivity(payload.session, {
    CollaborationID: createdCollabId, ActivityTitle: 'Bad dates', ActivityClassification: 'IMPLEMENTATION',
    ActivityStatus: 'IN_PROGRESS', PlannedStartDate: '2027-01-01', TargetCompletionDate: '2026-01-01'
  }), /precede|cannot/i, 'reversed dates');
  await rejects(Demo.saveActivity(payload.session, {
    CollaborationID: createdCollabId, ActivityTitle: 'Bad progress', ActivityClassification: 'IMPLEMENTATION',
    ActivityStatus: 'IN_PROGRESS', ProgressPercentage: 140
  }), /progress|100/i, 'progress range');
  await rejects(Demo.saveCollaboration(payload.session, {
    AgencyID: createdAgencyId, CollaborationTitle: 'Bad expiry', AgreementType: 'MOU',
    SigningDate: '2026-05-01', ExpiryDate: '2026-01-01'
  }), /precede|cannot/i, 'reversed agreement dates');
});

await testAsync('deleting an activity leaves the historical report intact for audit', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  await Demo.deleteActivity(payload.session, createdActivityId);
  const after = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  eq(after.data.activities.some(a => a.ActivityID === createdActivityId), false);
  ok(after.data.auditLogs.some(l => l.Action === 'ACTIVITY_DELETE'), 'audit entry expected');
});

await testAsync('email is enforced as the user ID and cannot be changed', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.pps@example.org' });
  const created = await Demo.saveUser(payload.session, {
    FullName: 'New Faculty Admin', Email: 'New.Admin@Example.org', Role: 'FACULTY_ADMIN',
    FacultyID: 'FAC-FRIT', Status: 'ACTIVE'
  });
  eq(created.record.UserID, 'new.admin@example.org', 'user id must equal the lower-cased email');

  await rejects(Demo.saveUser(payload.session, {
    UserID: created.record.UserID, FullName: 'Renamed', Email: 'other@example.org', Role: 'FACULTY_ADMIN', FacultyID: 'FAC-FRIT'
  }), /cannot be changed/i, 'email change');
});

await testAsync('PPS can delete a faculty user and their assignments are unlinked', async () => {
  const payload = await Demo.bootstrap({ userID: 'demo.pps@example.org' });
  const before = await Demo.bootstrap({ userID: 'demo.pic@example.org' });
  ok(before.session, 'PIC must exist before deletion');
  const res = await Demo.deleteUser(payload.session, 'demo.pic@example.org');
  ok(res.removedAssignments >= 1, 'expected at least one assignment to be removed');

  const after = await Demo.bootstrap({ userID: 'demo.pps@example.org' });
  eq(after.data.users.some(u => u.UserID === 'demo.pic@example.org'), false, 'user removed');
  eq(after.data.activityAssignments.some(a => a.UserID === 'demo.pic@example.org'), false, 'assignments removed');
  ok(after.data.reports.some(r => r.ReportedBy === 'demo.pic@example.org'), 'historical reports retained');
  const ghost = await Demo.bootstrap({ userID: 'demo.pic@example.org' });
  eq(ghost.session, null, 'deleted user must not receive a session');
});

await testAsync('faculty administrator can delete an activity in their own faculty only', async () => {
  await Demo.reset({});
  const faculty = await Demo.bootstrap({ userID: 'demo.frit@example.org' });
  const own = faculty.data.activities.find(a => a.FacultyID === 'FAC-FRIT' && a.ActivityClassification !== 'POTENTIAL_AREA');
  ok(own, 'expected an FRIT activity');
  await Demo.deleteActivity(faculty.session, own.ActivityID);

  const after = await Demo.bootstrap({ userID: 'demo.frit@example.org' });
  eq(after.data.activities.some(a => a.ActivityID === own.ActivityID), false);

  const other = faculty.data.activities.find(a => a.FacultyID && a.FacultyID !== 'FAC-FRIT');
  if (other) {
    await rejects(Demo.deleteActivity(faculty.session, other.ActivityID), /own faculty/i, 'other faculty delete');
  }
});

await testAsync('a PIC and an agency viewer cannot delete activities', async () => {
  await Demo.reset({});
  const pic = await Demo.bootstrap({ userID: 'demo.pic@example.org' });
  const assigned = pic.data.activities.find(a => a.ActivityID === 'ACT-CEDAR-001');
  await rejects(Demo.deleteActivity(pic.session, assigned.ActivityID), /permit|own faculty/i, 'PIC delete');
  const agency = await Demo.bootstrap({ userID: 'demo.northstar@example.org' });
  await rejects(Demo.deleteActivity(agency.session, agency.data.activities[0].ActivityID), /permit/i, 'agency delete');
});

await testAsync('resetting restores seeded counts (idempotent seed)', async () => {
  await Demo.reset({});
  const first = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  await Demo.reset({});
  const second = await Demo.bootstrap({ userID: 'demo.nc@example.org' });
  eq(second.data.agencies.length, first.data.agencies.length);
  eq(second.data.collaborations.length, first.data.collaborations.length);
  eq(second.data.activities.length, first.data.activities.length);
});


test('common activity presets fill a title and a valid category', () => {
  eq(C.ACTIVITY_PRESETS.length, 4, 'four presets');
  const titles = C.ACTIVITY_PRESETS.map(p => p.title);
  eq(new Set(titles).size, 4, 'titles are unique');
  C.ACTIVITY_PRESETS.forEach(preset => {
    ok(preset.id && preset.id === preset.id.toUpperCase(), 'preset id is an upper-case key: ' + preset.id);
    ok(titles.indexOf(preset.title) !== -1, 'title present');
    ok(C.ACTIVITY_CATEGORIES[preset.category], 'category exists: ' + preset.category);
  });
  eq(titles[0], 'Appointment of International Co-Supervisor for Postgraduates');
  eq(C.ACTIVITY_PRESETS[1].category, 'EXAMINATION');
  eq(C.ACTIVITY_PRESETS[2].category, 'CULTURE');
  eq(C.ACTIVITY_PRESETS[3].category, 'MOBILITY');
});

test('every internal role sees the whole partner register, partner accounts only their own', () => {
  const permBox = makeSandbox();
  load(permBox, 'apps-script/Config.gs');
  load(permBox, 'apps-script/Permissions.gs');
  const seedData = JSON.parse(read('data/seed.json'));
  const facultyID = seedData.faculties[0].FacultyID;
  const faculty = permBox.Perm.buildSession({ UserID: 'dean@example.org', Role: 'FACULTY_ADMIN', FacultyID: facultyID, Status: 'ACTIVE' });
  const scoped = permBox.Perm.projectData(faculty, seedData);
  eq(scoped.agencies.length, seedData.agencies.length, 'a faculty without records still sees every partner');
  ok(scoped.collaborations.length < seedData.collaborations.length || seedData.collaborations.length === 0,
    'collaborations stay faculty-scoped');

  const viewer = permBox.Perm.buildSession({ UserID: 'partner@example.org', Role: 'AGENCY_VIEWER', AgencyID: seedData.agencies[0].AgencyID, Status: 'ACTIVE' });
  const ownScope = permBox.Perm.projectData(viewer, seedData);
  eq(ownScope.agencies.length, 1, 'a partner account sees only its own agency');

  const admin = permBox.Perm.buildSession({ UserID: 'admin@example.org', Role: 'SUPER_ADMIN', Status: 'ACTIVE' });
  eq(permBox.Perm.has(admin, 'collab.create'), true);
  eq(permBox.Perm.has(faculty, 'collab.create'), true, 'faculty administrators may register a collaboration');
  eq(permBox.Perm.has(faculty, 'collab.edit'), false, 'but may not edit an existing instrument');
});

test('a faculty administrator registers a collaboration for their own faculty only', () => {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Validation', 'Audit', 'Collaborations'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  const session = gas.Perm.buildSession({ UserID: 'dean@example.org', Role: 'FACULTY_ADMIN', FacultyID: 'F-FBK', Status: 'ACTIVE' });
  gas.getSession_ = () => session;
  gas.requireCapability_ = () => session;
  gas.permissionContext_ = () => ({});
  gas.withLock_ = fn => fn();
  gas.getObjectById_ = key => key === 'agencies' ? { AgencyID: 'A-1' } : null;
  gas.readObjects_ = key => key === 'faculties' ? [{ FacultyID: 'F-FBK' }, { FacultyID: 'F-FPP' }] : [];
  const written = [];
  gas.appendObject_ = (key, obj) => written.push({ key: key, obj: obj });
  gas.updateObject_ = () => {};
  gas.audit_ = () => {};
  gas.bumpRevisionUnlocked_ = () => 2;
  gas.newId_ = () => 'COL-1';
  gas.nowIso_ = () => '2026-12-09T00:00:00';

  const created = gas.apiSaveCollaboration({
    AgencyID: 'A-1', CollaborationTitle: 'Student exchange', AgreementType: 'MOU',
    AgreementStatus: 'VERIFIED_SIGNED', VerificationStatus: 'VERIFIED', Visibility: 'EXTERNAL',
    FacultyIDs: ['F-FPP'], SigningDate: '2026-01-01'
  });
  eq(created.ok, true, created.error);
  const record = written.find(w => w.key === 'collaborations').obj;
  eq(record.AgreementStatus, 'DRAFTING', 'approval stays with PPS');
  eq(record.VerificationStatus, 'PENDING_VERIFICATION');
  eq(record.Visibility, 'INTERNAL');
  eq(record.SigningDate, null, 'signing date is recorded by PPS');
  const assignment = written.filter(w => w.key === 'collabAssignments').map(w => w.obj.FacultyID);
  eq(assignment.join(','), 'F-FBK', 'the instrument belongs to the creator faculty');

  const edit = gas.apiSaveCollaboration({ CollaborationID: 'COL-1', AgencyID: 'A-1', CollaborationTitle: 'Edit' });
  eq(edit.ok, false, 'a faculty administrator cannot edit an existing instrument');
});

test('the partners page offers faculty administrators a start-collaboration action', () => {
  load(client, 'src/app/70-views-command.js');
  const seedData = JSON.parse(read('data/seed.json'));
  const dean = ClientPerm.buildSession(seedData.users.find(u => u.Role === 'FACULTY_ADMIN'));
  const base = { data: seedData, session: dean, source: 'demo', view: 'table' };
  const html = SCCC.Views.agencies(Object.assign({}, base, { filters: { search: '', agencyType: 'ALL' } }));
  ok(html.indexOf('data-act="new-collab-for"') !== -1, 'start collaboration button present');
  const viewer = ClientPerm.buildSession(seedData.users.find(u => u.Role === 'AGENCY_VIEWER'));
  const viewerHtml = SCCC.Views.agencies(Object.assign({}, base, { session: viewer, filters: { search: '', agencyType: 'ALL' } }));
  eq(viewerHtml.indexOf('data-act="new-collab-for"'), -1, 'partner accounts cannot start a collaboration');
});

test('every server action the client calls is on the dispatcher allowlist', () => {
  const gas = makeSandbox();
  load(gas, 'apps-script/Config.gs');
  fs.readdirSync(path.join(ROOT, 'apps-script'))
    .filter(f => f.endsWith('.gs') && f !== 'Config.gs')
    .sort()
    .forEach(f => load(gas, 'apps-script/' + f));
  const endpoints = gas.apiEndpoints_();
  const clientCalls = (read('src/app/41-adapter-gas.js').match(/call\('(api[A-Za-z]+)'/g) || [])
    .map(line => line.replace(/call\('/, '').replace(/'$/, ''));
  ok(clientCalls.length > 10, 'the adapter calls several endpoints');
  clientCalls.forEach(name => {
    ok(Object.prototype.hasOwnProperty.call(endpoints, name), 'missing from the dispatcher allowlist: ' + name);
    eq(typeof endpoints[name], 'function', 'endpoint not defined: ' + name);
  });
});

test('agency reclassification is an audited administrator action', () => {
  const gas = makeSandbox();
  ['Validation', 'Audit', 'Setup'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));

  gas.requireCapability_ = () => { const e = new Error('Your role does not permit this action.'); e.code = 'FORBIDDEN'; throw e; };
  const denied = gas.apiReclassifyAgencies();
  eq(denied.ok, false, 'a faculty role is refused');

  const audited = [];
  gas.requireCapability_ = () => ({ userID: 'admin@example.org' });
  gas.withLock_ = fn => fn();
  gas.migrateAgencyTypes_ = () => ({ updated: 2, changes: ['A: FOUNDATION → NGO'] });
  gas.audit_ = (session, action, entityType) => audited.push(action + ':' + entityType);
  const done = gas.apiReclassifyAgencies();
  eq(done.ok, true);
  eq(done.updated, 2);
  eq(done.changes.length, 1);
  eq(audited.join(','), 'AGENCY_RECLASSIFY:AGENCY', 'the change is written to the audit log');
});

test('proposal targets are the signed instruments only', () => {
  const permBox = makeSandbox();
  load(permBox, 'apps-script/Config.gs');
  load(permBox, 'apps-script/Permissions.gs');
  const dean = permBox.Perm.buildSession({ UserID: 'dean@example.org', Role: 'FACULTY_ADMIN', FacultyID: 'F-FPP', Status: 'ACTIVE' });
  const pic = permBox.Perm.buildSession({ UserID: 'pic@example.org', Role: 'PIC', FacultyID: 'F-FPP', Status: 'ACTIVE' });
  const ctx = { collaborations: [], activities: [], collabAssignments: [], activityAssignments: [] };
  const signed = { CollaborationID: 'C1', AgencyID: 'A1', AgreementStatus: 'VERIFIED_SIGNED' };
  const draft = { CollaborationID: 'C2', AgencyID: 'A1', AgreementStatus: 'DRAFTING' };

  eq(permBox.Perm.isProposalTarget(signed), true);
  eq(permBox.Perm.isProposalTarget(draft), false);
  eq(permBox.Perm.canCreateActivity(dean, signed, ctx), true, 'a faculty may propose under a signed instrument');
  eq(permBox.Perm.canCreateActivity(dean, draft, ctx), false, 'a draft is not a proposal target');
  eq(permBox.Perm.canCreateActivity(pic, signed, ctx), false, 'PIC access stays limited to assigned collaborations');
});

test('partners are grouped into three categories', () => {
  eq(C.AGENCY_CATEGORIES.join(','), 'UNIVERSITY,NGO,OTHER');
  eq(C.agencyType('UNIVERSITY'), 'UNIVERSITY');
  eq(C.agencyType('NGO'), 'NGO');
  eq(C.agencyType('FOUNDATION'), 'NGO');
  eq(C.agencyType('ASSOCIATION'), 'NGO');
  eq(C.agencyType('GOVERNMENT'), 'OTHER');
  eq(C.agencyType('INSTITUTE'), 'OTHER');
  eq(C.agencyType(''), 'OTHER');
  JSON.parse(read('data/seed.json')).agencies.forEach(a => {
    ok(C.AGENCY_TYPES[a.AgencyType], 'seed agency uses a canonical category: ' + a.AgencyID);
  });
});

test('the partners page offers three category buttons and filters by them', () => {
  load(client, 'src/app/70-views-command.js');
  const seedData = JSON.parse(read('data/seed.json'));
  const session = ClientPerm.buildSession(seedData.users.find(u => u.Role === 'SUPER_ADMIN'));
  const base = { data: seedData, session: session, source: 'demo', view: 'table' };
  const all = SCCC.Views.agencies(Object.assign({}, base, { filters: { search: '', agencyType: 'ALL' } }));
  eq((all.match(/data-act="agency-category"/g) || []).length, 3, 'three category buttons');
  ['UNIVERSITY', 'NGO', 'OTHER'].forEach(type => {
    ok(all.indexOf('data-type="' + type + '"') !== -1, 'button for ' + type);
  });
  ok(all.indexOf('Partners') !== -1, 'page is titled Partners');

  const ngo = SCCC.Views.agencies(Object.assign({}, base, { filters: { search: '', agencyType: 'NGO' } }));
  ok(ngo.indexOf('Lumen Skills Foundation') !== -1, 'the NGO partner is listed');
  ok(ngo.indexOf('Cedarvale University') === -1, 'universities are filtered out');
  ok(ngo.indexOf('aria-pressed="true"') !== -1, 'the active category is pressed');
});

test('the Gantt today line aligns with the date axis after the label column', () => {
  const start = U.parseDate('2026-10-01');
  const end = U.parseDate('2027-04-01');
  const today = U.parseDate('2026-12-06');
  today.setHours(18);
  const options = { start, end, today, pxPerDay: 5, labelWidth: 300 };
  const html = SCCC.Kit.ganttMarkup([], options);
  ok(html.includes('class="gantt__today" style="left:630px"'));
  ok(!SCCC.Kit.ganttMarkup([], { ...options, today: end }).includes('gantt__today'));
});

test('faculty cards separate proposals and drill into only the selected faculty activities', () => {
  const faculties = [
    { FacultyID: 'F1', FacultyCode: 'FIRST', FacultyName: 'First Research Institute' },
    { FacultyID: 'F2', FacultyCode: 'SECOND', FacultyName: 'Second Faculty' },
    { FacultyID: 'F3', FacultyCode: 'EMPTY', FacultyName: 'Empty Faculty' }
  ];
  const data = {
    faculties,
    collaborations: [{ CollaborationID: 'C1' }],
    collabAssignments: [{ CollaborationID: 'C1', FacultyID: 'F2', Status: 'ACTIVE' }],
    activities: [
      { ActivityID: 'R1', CollaborationID: 'C1', FacultyID: 'F1', ActivityStatus: 'ONGOING' },
      { ActivityID: 'R2', CollaborationID: 'C1', FacultyID: 'F1', ActivityClassification: 'POTENTIAL_AREA' },
      { ActivityID: 'R3', CollaborationID: 'C1', FacultyID: 'F2', ActivityStatus: 'COMPLETED' }
    ]
  };
  const state = { data, filters: { search: 'first' }, session: ClientPerm.buildSession({ Role: 'SUPER_ADMIN' }) };
  const html = SCCC.Views.faculties(state);
  ok(html.includes('First Research Institute') && !html.includes('Second Faculty'));
  ['Activities', 'Proposals', 'Ongoing'].forEach(label => ok(html.includes('>1</strong> ' + label), label));
  ok(SCCC.Views.faculties({ ...state, filters: {} }).includes('Empty Faculty'));
  const facultyAdmin = ClientPerm.buildSession({ Role: 'FACULTY_ADMIN', FacultyID: 'F2' });
  const scoped = SCCC.Views.faculties({ ...state, filters: {}, session: facultyAdmin });
  ok(scoped.includes('Second Faculty') && !scoped.includes('First Research Institute'));
  const result = SCCC.Kit.applyFilters({ ...state, filters: { faculty: 'F1' } });
  eq(result.activities.map(a => a.ActivityID).join(','), 'R1,R2');
});

test('the agency category migration folds legacy types and is idempotent', () => {
  const sandbox = makeSandbox();
  load(sandbox, 'apps-script/Migration.gs');
  const rows = [
    { AgencyID: 'A1', AgencyName: 'Uni', AgencyType: 'UNIVERSITY' },
    { AgencyID: 'A2', AgencyName: 'Foundation', AgencyType: 'FOUNDATION' },
    { AgencyID: 'A3', AgencyName: 'Ministry', AgencyType: 'GOVERNMENT' },
    { AgencyID: 'A4', AgencyName: 'Association', AgencyType: 'ASSOCIATION' },
    { AgencyID: 'A5', AgencyName: 'Blank', AgencyType: '' }
  ];
  sandbox.readObjects_ = () => rows;
  sandbox.updateObject_ = (key, id, patch) => {
    const row = rows.find(r => r.AgencyID === id);
    Object.assign(row, patch);
  };
  const first = sandbox.migrateAgencyTypes_();
  eq(first.updated, 4, 'four legacy rows rewritten');
  eq(rows.map(r => r.AgencyType).join(','), 'UNIVERSITY,NGO,OTHER,NGO,OTHER');
  const second = sandbox.migrateAgencyTypes_();
  eq(second.updated, 0, 'second run changes nothing');
});

console.log('\n6. Rollout regressions');

test('executive filter scopes the KPI records, including empty drill-downs', () => {
  load(client, 'src/app/70-views-command.js');
  const state = {
    data: JSON.parse(read('data/seed.json')),
    session: null,
    execFilters: { type: 'EXPLORATORY' }
  };
  const data = SCCC.Views.executiveData(state);
  ok(data.collaborations.length > 0);
  ok(data.collaborations.every(c => c.AgreementType === 'EXPLORATORY'));
  const kpis = D.globalKPIs(data);
  eq(kpis.withoutImplementation, 0);
  eq(kpis.ids.withoutImplementation, []);
  eq(kpis.agencies, kpis.ids.agencies.length);
  eq(kpis.exploratory, kpis.ids.exploratory.length);
});

test('the executive lifecycle cards carry their definition for the hover popup', () => {
  const seedData = JSON.parse(read('data/seed.json'));
  const session = ClientPerm.buildSession(seedData.users.find(u => u.Role === 'SUPER_ADMIN'));
  const state = { data: seedData, session: session, execFilters: {}, source: 'demo' };
  const html = SCCC.Views.executive(state);
  C.ACTIVITY_LIFECYCLE.forEach(key => {
    ok(html.indexOf('lifecycle_' + key) !== -1, 'card for ' + key);
    ok(html.indexOf(C.ACTIVITY_STATUS[key].definition.slice(0, 40)) !== -1, 'definition on ' + key);
    ok(html.indexOf('lifecycle__pop') !== -1, 'popup markup');
  });
});

test('detail views receive the visible milestones from the shared data context', () => {
  const milestones = [{ MilestoneID: 'M-1', ActivityID: 'A-1' }];
  eq(D.contextData(null, { milestones }).milestones, milestones);
  eq(D.contextData(null, {}).milestones, []);
});

test('spreadsheet writes follow reordered headers and preserve unrelated cells', () => {
  const gas = makeSandbox();
  load(gas, 'apps-script/Config.gs');
  load(gas, 'apps-script/Database.gs');
  const headers = gas.CONFIG.SCHEMAS.agencies.slice();
  headers.splice(1, 0, 'Personal annotation');
  const shortName = headers.indexOf('ShortName');
  [headers[2], headers[shortName]] = [headers[shortName], headers[2]];
  const rows = [headers];
  gas.getSheet_ = () => ({
    getName: () => 'Agencies',
    getLastColumn: () => headers.length,
    getLastRow: () => rows.length,
    appendRow: row => rows.push(row),
    getRange: (r, c, h, w) => ({
      getValues: () => rows.slice(r - 1, r - 1 + h).map(row => row.slice(c - 1, c - 1 + w)),
      setValues: values => values.forEach((row, i) => row.forEach((v, j) => { rows[r - 1 + i][c - 1 + j] = v; }))
    })
  });
  gas.appendObject_('agencies', { AgencyID: 'A-1', AgencyName: 'Initial name', ShortName: 'QA' });
  rows[1][1] = 'Manual value';
  const updated = gas.updateObject_('agencies', 'A-1', { AgencyName: 'Updated name' });
  eq(updated.AgencyName, 'Updated name');
  eq(updated.ShortName, 'QA');
  eq(rows[1][1], 'Manual value');
  headers.push('AgencyName');
  throws(() => gas.updateObject_('agencies', 'A-1', { AgencyName: 'Ambiguous' }), /duplicate column/);
  eq(rows[1][headers.indexOf('AgencyName')], 'Updated name');
});

test('date validation accepts leap days only in real years and rejects malformed values', () => {
  load(server, 'apps-script/Validation.gs');
  eq(server.optionalDate_('2024-02-29', 'Target date'), '2024-02-29');
  eq(server.optionalDate_(null, 'Target date'), null);
  ['2026-02-29', '2026-02-30', '2026-04-31', '2026-13-01', '2026-01-01 junk'].forEach(value => {
    throws(() => server.optionalDate_(value, 'Target date'), /must be a valid date/);
  });
});

test('unknown faculty and PIC assignments are rejected before any record write', () => {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Validation', 'Audit', 'Activities', 'Collaborations'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  gas.getSession_ = () => gas.Perm.buildSession({ Role: 'SUPER_ADMIN', UserID: 'admin@example.org', Status: 'ACTIVE' });
  gas.requireCapability_ = gas.getSession_;
  gas.permissionContext_ = () => ({});
  gas.withLock_ = fn => fn();
  gas.getObjectById_ = key => ['agencies', 'collaborations'].includes(key) ? { CollaborationID: 'C-1', AgencyID: 'A-1' } : null;
  gas.readObjects_ = () => [];
  const attempted = [];
  gas.appendObject_ = (...args) => attempted.push(args);
  gas.updateObject_ = (...args) => attempted.push(args);
  const c = gas.apiSaveCollaboration({ AgencyID: 'A-1', CollaborationTitle: 'Test', FacultyIDs: ['MISSING'] });
  const a = gas.apiSaveActivity({ CollaborationID: 'C-1', ActivityTitle: 'Test', PICUserIDs: ['missing@example.org'] });
  eq(c.ok, false);
  ok(/faculty does not exist/.test(c.error), c.error);
  eq(a.ok, false);
  ok(/PIC is missing/.test(a.error), a.error);
  eq(attempted, []);
});

test('a partial health-settings change is checked against existing weights before writing', () => {
  const gas = makeSandbox();
  ['Config', 'Code', 'Validation', 'Audit'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  gas.requireCapability_ = () => ({ userID: 'admin@example.org' });
  gas.withLock_ = fn => fn();
  const current = Object.assign({}, gas.CONFIG.DEFAULT_SETTINGS);
  gas.getSettings_ = () => current;
  gas.getObjectById_ = () => ({});
  gas.nowIso_ = () => '2026-12-03T09:00:00';
  gas.bumpRevisionUnlocked_ = () => 2;
  gas.audit_ = () => {};
  gas.updateObject_ = (table, key, patch) => { current[key] = patch.SettingValue; };
  eq(gas.apiSaveSettings({ HealthWeightCompletion: 99 }).ok, false);
  eq(current.HealthWeightCompletion, 30);
  eq(gas.apiSaveSettings({ HealthWeightCompletion: 35, HealthWeightEvidence: 20 }).ok, false);
  eq(gas.apiSaveSettings({ HealthWeightCompletion: 35, HealthWeightReporting: 15 }).ok, true);
  eq(current.HealthWeightCompletion, 35);
});

test('setup bootstrap is tied to a verified configured email and admin diagnostics are gated', () => {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Auth', 'Setup', 'Code', 'Audit'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  let caller = 'intruder@example.org';
  const properties = new Map([['BOOTSTRAP_ADMIN_EMAIL', 'admin@example.org']]);
  const sheet = { getSheetByName: () => ({}) };
  let users = [];
  let bootstrapped = 0;
  gas.getSpreadsheet_ = () => sheet;
  gas.PropertiesService = { getScriptProperties: () => ({getProperty: k => properties.get(k), deleteProperty: k => properties.delete(k)}) };
  gas.Session = { getActiveUser: () => ({getEmail: () => caller}) };
  gas.readObjects_ = () => users;
  gas.withLock_ = fn => fn();
  gas.initialiseDatabaseLocked_ = email => {
    bootstrapped++;
    return { email };
  };
  throws(() => gas.initialiseDatabase(), /configured as BOOTSTRAP_ADMIN_EMAIL/);
  eq(bootstrapped, 0);
  caller = 'admin@example.org';
  eq(gas.initialiseDatabase().email, caller);
  eq(properties.has('BOOTSTRAP_ADMIN_EMAIL'), false);
  users = [{Email:caller, UserID:caller, Role:'SUPER_ADMIN', Status:'ACTIVE'}, {Email:'pic@example.org', UserID:'pic@example.org', Role:'PIC', Status:'ACTIVE'}];
  caller = 'pic@example.org';
  throws(() => gas.initialiseDatabase(), /role does not permit/);
  throws(() => gas.getDatabaseStatus(), /role does not permit/);
  caller = 'intruder@example.org';
  gas.__SESSION_CACHE = null;
  eq(gas.apiGetRevision().code, 'NOT_REGISTERED');
  eq(gas.apiBootstrap().code, 'NOT_REGISTERED');
});

await testAsync('paused polling starts no timer and ignores visibility refresh', async () => {
  const browser = makeSandbox();
  ['00-util', '05-i18n', '10-config', '20-permissions', '30-derive', '55-store'].forEach(file => load(browser, 'src/app/' + file + '.js'));
  let timers = 0;
  let requests = 0;
  browser.setInterval = () => { timers++; return 123; };
  browser.clearInterval = () => {};
  const Store = browser.SCCC.Store.init({kind: 'live', revision: async () => { requests++; return null; }});
  Store.savePrefs({ pollSeconds: 0 });
  Store.restartPolling();
  await Store.poll();
  eq(timers, 0);
  eq(requests, 0);
  Store.savePrefs({ pollSeconds: 45 });
  Store.restartPolling();
  eq(timers, 1);
});

test('milestone updates require an existing record on the same activity', () => {
  const gas = makeSandbox();
  ['Config', 'Validation', 'Audit', 'Milestones'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  gas.requireCapability_ = () => ({ userID: 'admin@example.org', role: 'SUPER_ADMIN' });
  gas.withLock_ = fn => fn();
  gas.getObjectById_ = (table, id) => table === 'milestones' && id === 'M-1' ? { ActivityID: 'A-1' } : null;
  gas.appendObject_ = () => { throw new Error('Unexpected insert'); };
  gas.updateObject_ = () => { throw new Error('Unexpected update'); };
  eq(gas.apiSaveMilestone({ ActivityID: 'A-2', MilestoneID: 'M-1' }).error, 'The milestone does not belong to this activity.');
  eq(gas.apiSaveMilestone({ ActivityID: 'A-1', MilestoneID: 'M-2' }).error, 'Milestone not found.');
});


function sharingFixture() {
  const gas = makeSandbox();
  gas.console = { error() {}, info() {} };
  const owner = 'owner.test@unisza.edu.my';
  const editor = 'existing.admin@unisza.edu.my';
  const joiner = 'new.admin@unisza.edu.my';
  const users = [
    ['Role', 'Status', 'Email'],
    ['SUPER_ADMIN', 'ACTIVE', owner],
    ['SUPER_ADMIN', 'ACTIVE', editor],
    ['SUPER_ADMIN', 'ACTIVE', ' NEW.ADMIN@unisza.edu.my '],
    ['SUPER_ADMIN', 'ACTIVE', 'external@example.org'],
    ['FACULTY_ADMIN', 'ACTIVE', 'faculty@unisza.edu.my']
  ];
  const permissions = {
    book: [{ id: 'owner', type: 'user', role: 'owner', emailAddress: owner },
      { id: 'manual', type: 'user', role: 'writer', emailAddress: editor }],
    folder: [{ id: 'manual-folder', type: 'user', role: 'reader', emailAddress: editor },
      { id: 'owner', type: 'user', role: 'owner', emailAddress: owner }]
  };
  const properties = { SPREADSHEET_ID: 'book', DRIVE_FOLDER_ID: 'folder' };
  const output = [];
  const statusTab = {
    getLastRow: () => output.length,
    getMaxRows: () => 100,
    getRange: (row, col, count) => ({
      getValues: () => output.slice(row - 1, row - 1 + count),
      setValues: values => output.splice(0, output.length, ...values)
    })
  };
  const workbook = {
    getSheetByName: name => name === 'Users' ? { getDataRange: () => ({ getValues: () => users }) } : statusTab
  };
  gas.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  gas.Session = { getEffectiveUser: () => ({ getEmail: () => owner }) };
  gas.SpreadsheetApp = { openById: () => workbook, flush() {} };
  gas.PropertiesService = { getScriptProperties: () => ({
    getProperty: key => properties[key],
    setProperty: (key, value) => { properties[key] = value; },
    getProperties: () => properties,
    deleteProperty: key => { delete properties[key]; }
  }) };
  let serial = 0;
  gas.Drive = {
    Files: { get: id => ({ ownedByMe: true, owners: [{emailAddress: owner}], capabilities: {canShare: true},
      mimeType: 'application/vnd.google-apps.' + (id === 'book' ? 'spreadsheet' : 'folder') }) },
    Permissions: {
      list: id => ({ permissions: permissions[id].map(entry => ({ ...entry })) }),
      create: (permission, id) => {
        const created = { ...permission, id: 'managed-' + ++serial };
        permissions[id].push(created);
        return created;
      },
      remove: (id, permissionId) => {
        const index = permissions[id].findIndex(entry => entry.id === permissionId);
        if (index === -1) throw new Error('Permission missing');
        permissions[id].splice(index, 1);
      }
    }
  };
  load(gas, 'sharing-sync/SharingSync.gs');
  return { gas, users, permissions, properties, output, editor, joiner };
}

test('sharing preview has no side effects and sync grants only active UniSZA super admins', () => {
  const { gas, permissions, properties, joiner, output } = sharingFixture();
  const preview = gas.previewSharingSync();
  eq(preview.additions.map(entry => [entry.email, entry.resource]), [[joiner, 'Sheet'], [joiner, 'Drive folder']]);
  eq(preview.statuses.find(row => row[0] === joiner)[1], 'Pending');
  eq(Object.keys(properties).length, 2);
  eq(output.length, 0);
  const run = gas.syncSharingAccess();
  eq(run.additions.length, 2);
  eq(permissions.book.find(entry => entry.emailAddress === joiner).role, 'writer');
  eq(permissions.folder.find(entry => entry.emailAddress === joiner).role, 'reader');
  eq(output.find(row => row[0] === joiner)[1], 'Granted');
  eq(gas.syncSharingAccess().additions, []);
});

test('a downgrade revokes managed permissions and preserves pre-existing grants', () => {
  const { gas, users, permissions, editor, joiner } = sharingFixture();
  gas.syncSharingAccess();
  users[3][0] = 'FACULTY_ADMIN';
  const result = gas.syncSharingAccess();
  eq(result.removals.map(entry => entry.email), [joiner, joiner]);
  eq(permissions.book.map(entry => entry.emailAddress).includes(joiner), false);
  eq(permissions.folder.map(entry => entry.emailAddress).includes(joiner), false);
  eq(permissions.book.find(entry => entry.emailAddress === editor).id, 'manual');
});

test('a manually modified permission is kept when the user is deleted', () => {
  const { gas, users, permissions, joiner } = sharingFixture();
  gas.syncSharingAccess();
  permissions.folder.find(entry => entry.emailAddress === joiner).role = 'commenter';
  users.splice(3, 1);
  eq(gas.syncSharingAccess().removals, [{ email: joiner, resource: 'Sheet' }]);
  eq(permissions.folder.find(entry => entry.emailAddress === joiner).role, 'commenter');
});

test('an unexpected workbook editor or general grant blocks provisioning', () => {
  const { gas, permissions, output } = sharingFixture();
  permissions.book.push({ id: 'unexpected', type: 'user', role: 'writer', emailAddress: 'faculty@unisza.edu.my' });
  throws(() => gas.syncSharingAccess(), /outside the active UniSZA/);
  eq(output[1][1], 'Failed');
  permissions.book.pop();
  permissions.book.push({ id: 'general', type: 'domain', role: 'reader' });
  throws(() => gas.syncSharingAccess(), /Restricted sharing/);
  eq(permissions.book.length, 3);
});

test('sharing retries a failed grant without recreating a successful grant', () => {
  const { gas, permissions, joiner, output } = sharingFixture();
  const create = gas.Drive.Permissions.create;
  gas.Drive.Permissions.create = (entry, id) => {
    if (id === 'folder') throw new Error('Temporary Drive error');
    return create(entry, id);
  };
  gas.syncSharingAccess();
  eq(output.find(row => row[0] === joiner)[1], 'Failed');
  eq(permissions.book.filter(entry => entry.emailAddress === joiner).length, 1);
  gas.Drive.Permissions.create = create;
  eq(gas.syncSharingAccess().additions, [{ email: joiner, resource: 'Drive folder' }]);
  eq(output.find(row => row[0] === joiner)[1], 'Granted');
});

test('sharing revocation failures are retried before provisioning more access', () => {
  const { gas, users, permissions, joiner, output } = sharingFixture();
  gas.syncSharingAccess();
  users[3][1] = 'INACTIVE';
  users.push(['SUPER_ADMIN', 'ACTIVE', 'waiting@unisza.edu.my']);
  const remove = gas.Drive.Permissions.remove;
  gas.Drive.Permissions.remove = (id, permissionId) => {
    if (id === 'book') throw new Error('Temporary Drive error');
    return remove(id, permissionId);
  };
  gas.syncSharingAccess();
  eq(permissions.book.some(entry => entry.emailAddress === joiner), true);
  eq(permissions.book.some(entry => entry.emailAddress === 'waiting@unisza.edu.my'), false);
  eq(output[1][1], 'Failed');
  gas.Drive.Permissions.remove = remove;
  gas.syncSharingAccess();
  eq(permissions.book.some(entry => entry.emailAddress === joiner), false);
  eq(permissions.book.some(entry => entry.emailAddress === 'waiting@unisza.edu.my'), true);
});

test('owner execution denies a blank or owner identity instead of defaulting to the owner', () => {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Auth', 'Audit', 'Validation'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  const properties = new Map([['OWNER_VIEWER_EMAIL', 'PPS_TDAkademik@unisza.edu.my ']]);
  let active = '';
  let effective = 'pps_tdakademik@unisza.edu.my';
  const users = [
    { UserID: 'fathurrahman@unisza.edu.my', FullName: 'Fathurrahman', Email: 'fathurrahman@unisza.edu.my', Role: 'SUPER_ADMIN', Status: 'ACTIVE' },
    { UserID: 'pic@unisza.edu.my', FullName: 'PIC', Email: 'pic@unisza.edu.my', Role: 'PIC', Status: 'ACTIVE' }
  ];
  gas.PropertiesService = { getScriptProperties: () => ({ getProperty: key => properties.get(key) }) };
  gas.Session = {
    getActiveUser: () => ({ getEmail: () => active }),
    getEffectiveUser: () => ({ getEmail: () => effective })
  };
  gas.readObjects_ = () => users;

  // A viewer the deployment cannot identify must never fall back to the owner.
  active = '';
  let blank = null;
  try { gas.getSession_(false); } catch (err) { blank = err; }
  ok(blank, 'blank identity must be rejected');
  eq(blank.code, 'IDENTITY_UNAVAILABLE');
  ok(/could not verify your Google account/.test(blank.message), blank.message);

  // The owner account itself is refused as a viewer.
  active = 'pps_tdakademik@unisza.edu.my';
  let owner = null;
  try { gas.getSession_(false); } catch (err) { owner = err; }
  ok(owner, 'owner identity must be refused');
  eq(owner.code, 'OWNER_ACCOUNT');

  // A registered same-domain viewer resolves normally.
  active = 'fathurrahman@unisza.edu.my';
  const session = gas.getSession_(false);
  eq(session.email, active);
  eq(session.role, 'SUPER_ADMIN');
  ok(session.capabilities.indexOf('settings.manage') !== -1, 'capabilities missing');

  // In-editor setup may legitimately run as the owner.
  const editorGas = makeSandbox();
  ['Config', 'Permissions', 'Auth', 'Audit', 'Validation'].forEach(name => load(editorGas, 'apps-script/' + name + '.gs'));
  editorGas.PropertiesService = { getScriptProperties: () => ({ getProperty: key => properties.get(key) }) };
  editorGas.Session = { getActiveUser: () => ({ getEmail: () => 'pps_tdakademik@unisza.edu.my' }), getEffectiveUser: () => ({ getEmail: () => 'pps_tdakademik@unisza.edu.my' }) };
  editorGas.readObjects_ = () => [{ UserID: 'pps_tdakademik@unisza.edu.my', Email: 'pps_tdakademik@unisza.edu.my', Role: 'SUPER_ADMIN', Status: 'ACTIVE' }];
  eq(editorGas.getSession_(false, true).role, 'SUPER_ADMIN');
});

test('identity diagnostic reports the caller without leaking the owner address', () => {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Auth', 'Audit', 'Validation'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  const properties = new Map([['OWNER_VIEWER_EMAIL', 'pps_tdakademik@unisza.edu.my']]);
  gas.PropertiesService = { getScriptProperties: () => ({ getProperty: key => properties.get(key) }) };
  gas.Session = {
    getActiveUser: () => ({ getEmail: () => 'pic@unisza.edu.my' }),
    getEffectiveUser: () => ({ getEmail: () => 'pps_tdakademik@unisza.edu.my' })
  };
  const result = gas.apiIdentityDiagnostic();
  eq(result.ok, true);
  eq(result.identityAvailable, true);
  eq(result.email, 'pic@unisza.edu.my');
  eq(result.ownerAccountRefused, false);
  eq(result.ownerGuardConfigured, true);
  eq(JSON.stringify(result).indexOf('pps_tdakademik'), -1, 'owner address must not be returned');
});

test('owner guard bootstrap records the effective account once and never grants access', () => {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Auth', 'Audit', 'Validation'].forEach(name => load(gas, 'apps-script/' + name + '.gs'));
  const properties = new Map();
  gas.PropertiesService = { getScriptProperties: () => ({ getProperty: key => properties.get(key) }) };
  gas.setProp_ = (key, value) => properties.set(key, String(value));
  gas.Session = { getEffectiveUser: () => ({ getEmail: () => 'PPS_TDAkademik@unisza.edu.my' }) };

  eq(gas.bootstrapOwnerGuard_(), { ok: true, ownerEmail: 'pps_tdakademik@unisza.edu.my' });
  eq(properties.get('OWNER_VIEWER_EMAIL'), 'pps_tdakademik@unisza.edu.my');

  // A second call must not overwrite the recorded account.
  gas.Session = { getEffectiveUser: () => ({ getEmail: () => 'someone.else@unisza.edu.my' }) };
  eq(gas.bootstrapOwnerGuard_(), { ok: true, alreadyConfigured: true });
  eq(properties.get('OWNER_VIEWER_EMAIL'), 'pps_tdakademik@unisza.edu.my');
});

/* ------------------------------------------------------- external sign-in */
function externalAuthFixture() {
  const gas = makeSandbox();
  ['Config', 'Permissions', 'Auth', 'Validation', 'Audit', 'ExternalAuth', 'Code']
    .forEach(name => load(gas, 'apps-script/' + name + '.gs'));

  const properties = new Map([['EXTERNAL_ACCESS_ENABLED', 'true']]);
  gas.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: key => (properties.has(key) ? properties.get(key) : null),
      setProperty: (key, value) => properties.set(key, String(value)),
      deleteProperty: key => properties.delete(key),
      getProperties: () => Object.fromEntries(properties)
    })
  };
  const mail = [];
  gas.MailApp = { sendEmail: message => mail.push(message) };
  gas.Utilities = {
    getUuid: () => crypto.randomUUID(),
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    computeDigest: (algorithm, value) => Array.from(crypto.createHash('sha256').update(String(value)).digest())
  };
  gas.Session = { getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => 'owner@unisza.edu.my' }) };

  let users = [
    { UserID: 'partner@uni.edu.tr', Email: 'partner@uni.edu.tr', FullName: 'Partner', Role: 'AGENCY_VIEWER', AgencyID: 'A-TR', Status: 'ACTIVE' }
  ];
  gas.readObjects_ = () => users;
  const audits = [];
  gas.audit_ = (session, action) => audits.push({ action, email: session && session.email });

  return { gas, properties, mail, audits, setUsers: next => { users = next; } };
}

function latestCode(mail) {
  const message = mail[mail.length - 1];
  if (!message) throw new Error('no mail was sent');
  const match = /code is (\d{6})/.exec(message.body);
  if (!match) throw new Error('code missing from mail body');
  return match[1];
}

test('partner sign-in mails a hashed single-use code and exchanges it for a token', () => {
  const { gas, properties, mail } = externalAuthFixture();

  const sent = gas.apiSignInStart({ email: 'partner@uni.edu.tr' });
  eq(sent.ok, true);
  eq(mail.length, 1);
  eq(mail[0].to, 'partner@uni.edu.tr');

  const code = latestCode(mail);
  const stored = properties.get('SIGNIN_CODE:partner@uni.edu.tr');
  ok(stored, 'code record must be stored');
  eq(JSON.stringify(stored).indexOf(code), -1, 'the plaintext code must never be stored');

  const wrong = gas.apiSignInVerify({ email: 'partner@uni.edu.tr', code: code === '000000' ? '111111' : '000000' });
  eq(wrong.ok, false);
  eq(wrong.code, 'SIGNIN_INVALID_CODE');

  const verified = gas.apiSignInVerify({ email: 'partner@uni.edu.tr', code });
  eq(verified.ok, true);
  ok(/^[a-f0-9]{64}$/.test(verified.token), 'token must be 64 hex characters');
  eq(verified.session.role, 'AGENCY_VIEWER');
  eq(properties.has('SIGNIN_CODE:partner@uni.edu.tr'), false, 'the code must be consumed');
  eq(JSON.stringify(properties.get('SIGNIN_TOKEN:' + verified.token)).indexOf(code), -1);

  const resolved = gas.resolveExternalToken_(verified.token);
  ok(resolved, 'token must resolve');
  eq(resolved.session.email, 'partner@uni.edu.tr');
  eq(resolved.session.authMethod, 'token');
  eq(gas.resolveExternalToken_('deadbeef'.repeat(8)), null);
});

test('sign-in codes are never sent to unknown, inactive or internal accounts', () => {
  const { gas, mail, setUsers } = externalAuthFixture();

  eq(gas.apiSignInStart({ email: 'stranger@uni.edu.tr' }).ok, true);
  eq(mail.length, 0, 'unregistered address must receive nothing');
  eq(gas.apiSignInStart({ email: 'owner@unisza.edu.my' }).ok, true);
  eq(mail.length, 0, 'internal roles are not eligible by default');

  setUsers([{ UserID: 'partner@uni.edu.tr', Email: 'partner@uni.edu.tr', FullName: 'Partner', Role: 'AGENCY_VIEWER', AgencyID: 'A-TR', Status: 'INACTIVE' }]);
  eq(gas.apiSignInStart({ email: 'partner@uni.edu.tr' }).ok, true);
  eq(mail.length, 0, 'inactive account must receive nothing');

  setUsers([{ UserID: 'partner@uni.edu.tr', Email: 'partner@uni.edu.tr', FullName: 'Partner', Role: 'AGENCY_VIEWER', AgencyID: 'A-TR', Status: 'ACTIVE' }]);
  gas.PropertiesService.getScriptProperties().setProperty('EXTERNAL_ACCESS_ENABLED', 'false');
  eq(gas.apiSignInStart({ email: 'partner@uni.edu.tr' }).ok, true);
  eq(mail.length, 0, 'the external gate still blocks partner access');
});

test('sign-in rate limiting and option domain allowlisting apply before any mail', () => {
  const { gas, mail, properties } = externalAuthFixture();
  properties.set('EXTERNAL_EMAIL_DOMAINS', 'uni.edu.tr, partner-university.edu.tr');

  for (let i = 0; i < 5; i++) eq(gas.apiSignInStart({ email: 'partner@uni.edu.tr' }).ok, true);
  eq(mail.length, 5);
  const limited = gas.apiSignInStart({ email: 'partner@uni.edu.tr' });
  eq(limited.ok, false);
  eq(limited.code, 'SIGNIN_RATE_LIMITED');
  eq(mail.length, 5);

  eq(gas.apiSignInStart({ email: 'someone@gmail.com' }).ok, true);
  eq(mail.length, 5, 'a domain outside the allowlist must not receive mail');
});

test('invitation codes are single use and always resolve to their own account', () => {
  const { gas, setUsers } = externalAuthFixture();
  gas.requireCapability_ = () => ({ userID: 'admin@unisza.edu.my', email: 'admin@unisza.edu.my' });

  const issued = gas.apiIssueInviteCode({ UserID: 'partner@uni.edu.tr' });
  eq(issued.ok, true);
  ok(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(issued.code), issued.code);

  const first = gas.apiRedeemInviteCode({ code: issued.code });
  eq(first.ok, true);
  eq(first.session.email, 'partner@uni.edu.tr');

  const second = gas.apiRedeemInviteCode({ code: issued.code });
  eq(second.ok, false);
  eq(second.code, 'SIGNIN_EXPIRED');

  setUsers([]);
  eq(gas.resolveExternalToken_(first.token), null, 'a removed account must lose its token');
});

test('the allowlisted dispatcher refuses setup functions and serves token sessions', () => {
  const { gas, mail } = externalAuthFixture();

  const blocked = gas.apiCall('initialiseDatabase', null, null);
  eq(blocked.ok, false);
  eq(blocked.code, 'UNKNOWN_ENDPOINT');

  gas.apiSignInStart({ email: 'partner@uni.edu.tr' });
  const verified = gas.apiSignInVerify({ email: 'partner@uni.edu.tr', code: latestCode(mail) });

  const who = gas.apiCall('apiWhoAmI', null, verified.token);
  eq(who.ok, true);
  eq(who.session.email, 'partner@uni.edu.tr');
  eq(who.session.role, 'AGENCY_VIEWER');

  // Without the token the same call must fail closed.
  const anonymous = gas.apiCall('apiWhoAmI', null, null);
  eq(anonymous.ok, false);
  eq(anonymous.code, 'IDENTITY_UNAVAILABLE');
});

test('invitation failures name the exact blocker an administrator must fix', () => {
  const { gas, properties, setUsers } = externalAuthFixture();
  gas.requireCapability_ = () => ({ userID: 'admin@unisza.edu.my', email: 'admin@unisza.edu.my' });

  properties.set('EXTERNAL_ACCESS_ENABLED', 'false');
  let result = gas.apiIssueInviteCode({ UserID: 'partner@uni.edu.tr' });
  eq(result.ok, false);
  eq(result.code, 'EXTERNAL_ACCESS_DISABLED');
  ok(/EXTERNAL_ACCESS_ENABLED/.test(result.error), result.error);

  properties.set('EXTERNAL_ACCESS_ENABLED', 'true');
  properties.set('EXTERNAL_EMAIL_DOMAINS', 'other-university.edu.tr');
  result = gas.apiIssueInviteCode({ UserID: 'partner@uni.edu.tr' });
  eq(result.code, 'DOMAIN_NOT_PERMITTED');
  ok(/EXTERNAL_EMAIL_DOMAINS/.test(result.error), result.error);

  properties.delete('EXTERNAL_EMAIL_DOMAINS');
  setUsers([{ UserID: 'boss@unisza.edu.my', Email: 'boss@unisza.edu.my', FullName: 'Boss', Role: 'SUPER_ADMIN', Status: 'ACTIVE' }]);
  result = gas.apiIssueInviteCode({ UserID: 'boss@unisza.edu.my' });
  eq(result.code, 'ROLE_NOT_PERMITTED');
  ok(/External agency/.test(result.error), result.error);

  setUsers([{ UserID: 'partner@uni.edu.tr', Email: 'partner@uni.edu.tr', FullName: 'Partner', Role: 'AGENCY_VIEWER', AgencyID: 'A-TR', Status: 'INACTIVE' }]);
  result = gas.apiIssueInviteCode({ UserID: 'partner@uni.edu.tr' });
  eq(result.code, 'INACTIVE');

  result = gas.apiIssueInviteCode({ UserID: 'nobody@uni.edu.tr' });
  eq(result.code, 'NOT_REGISTERED');

  setUsers([{ UserID: 'partner@uni.edu.tr', Email: 'partner@uni.edu.tr', FullName: 'Partner', Role: 'AGENCY_VIEWER', AgencyID: 'A-TR', Status: 'ACTIVE' }]);
  eq(gas.apiIssueInviteCode({ UserID: 'partner@uni.edu.tr' }).ok, true);
});

test('a missing mail authorisation is reported as an operator problem', () => {
  const { gas, properties } = externalAuthFixture();
  gas.MailApp = {
    sendEmail: () => {
      throw new Error('You do not have permission to call MailApp.sendEmail. Required permissions: https://www.googleapis.com/auth/script.send_mail');
    }
  };
  const result = gas.apiSignInStart({ email: 'partner@uni.edu.tr' });
  eq(result.ok, false);
  eq(result.code, 'MAIL_NOT_AUTHORISED');
  ok(/PPS must approve/.test(result.error), result.error);
  eq(/script\.send_mail/.test(result.error), false, 'raw scope text must not leak to the partner');
  eq(properties.has('SIGNIN_CODE:partner@uni.edu.tr'), false, 'an undeliverable code must not be stored');
});

test('code sign-in is open to scoped roles but never to a super administrator', () => {
  const { gas, properties, setUsers } = externalAuthFixture();
  const defaults = gas.signInRoles_();
  eq(defaults, ['AGENCY_VIEWER', 'FACULTY_ADMIN', 'PIC']);
  eq(defaults.indexOf('SUPER_ADMIN'), -1, 'super administrators stay on Google sign-in');

  setUsers([
    { UserID: 'pic@uni.edu.tr', Email: 'pic@uni.edu.tr', FullName: 'PIC', Role: 'PIC', FacultyID: 'FRIT', Status: 'ACTIVE' },
    { UserID: 'dean@uni.edu.tr', Email: 'dean@uni.edu.tr', FullName: 'Dean', Role: 'FACULTY_ADMIN', FacultyID: 'FRIT', Status: 'ACTIVE' },
    { UserID: 'boss@uni.edu.my', Email: 'boss@uni.edu.my', FullName: 'Boss', Role: 'SUPER_ADMIN', Status: 'ACTIVE' }
  ]);

  ok(gas.signInUser_('pic@uni.edu.tr'), 'PIC must be eligible');
  ok(gas.signInUser_('dean@uni.edu.tr'), 'faculty administrator must be eligible');
  eq(gas.signInUser_('boss@uni.edu.my'), null);

  // The property can narrow or widen the list, but the default is the policy.
  properties.set('EXTERNAL_SIGNIN_ROLES', 'AGENCY_VIEWER');
  eq(gas.signInUser_('pic@uni.edu.tr'), null);
});

test('Turkish covers navigation, roles, statuses and page titles', () => {
  const sandbox = makeSandbox();
  load(sandbox, 'src/app/05-i18n.js');
  load(sandbox, 'src/app/10-config.js');
  const T = sandbox.SCCC.T;
  const C = sandbox.SCCC.C;
  const table = T.table('tr');

  C.NAV.forEach(group => {
    ok(table[group.group], 'missing nav group: ' + group.group);
    group.items.forEach(item => ok(table[item.label], 'missing nav label: ' + item.label));
  });
  Object.keys(C.ROLES).forEach(role => ok(table[C.ROLES[role].label], 'missing role label: ' + role));
  C.ACTIVITY_LIFECYCLE.forEach(key => {
    const stage = C.ACTIVITY_STATUS[key];
    ok(table[stage.label], 'missing status label: ' + key);
    ok(table[stage.definition], 'missing status definition: ' + key);
  });
  ok(table['Activity lifecycle'], 'missing lifecycle heading');
  ok(table['On track'], 'missing on-track strip label');
  ['Collaborations', 'Activities', 'Timeline', 'Reports & Analytics', 'Users & Roles', 'Master Data', 'Settings', 'Audit Logs']
    .forEach(title => ok(table[title], 'missing page title: ' + title));

  T.set('tr');
  eq(C.roleLabel('FACULTY_ADMIN'), 'Fakülte Yöneticisi');
  eq(C.statusLabel('IN_PROGRESS'), 'Devam ediyor');
  eq(C.statusLabel('PENDING_SIGNATURE'), 'İmza bekliyor');
  eq(C.statusLabel('IN_PREPARATION'), 'Hazırlık Aşamasında');
  eq(C.statusLabel('APPROVED_NOT_STARTED'), 'Onaylandı, Başlamadı');
  eq(C.statusLabel('NOT_APPROVED'), 'Onaylanmadı');
  eq(C.statusLabel('ONGOING'), 'Sürüyor');
  eq(T.t(C.ACTIVITY_STATUS.ON_HOLD.definition).slice(0, 6), 'Çalışm');
  eq(T.t('Unmapped phrase'), 'Unmapped phrase', 'missing keys fall back to English');
  eq(T.t('Code sent to {email}. It expires in ten minutes and can be used once.', { email: 'a@b.c' }),
    'a@b.c adresine kod gönderildi. On dakika geçerlidir ve bir kez kullanılabilir.');

  T.set('en');
  eq(C.roleLabel('FACULTY_ADMIN'), 'Faculty Administrator');
  eq(T.current(), 'en');
});

test('server messages translate by code and by stable English patterns', () => {
  const sandbox = makeSandbox();
  load(sandbox, 'src/app/05-i18n.js');
  const T = sandbox.SCCC.T;
  T.set('tr');
  eq(T.server('IDENTITY_UNAVAILABLE', 'could not verify'), 'Google hesabınız doğrulanamadı. UniSZA hesabınızla giriş yapın veya PPS tarafından kaydedilen adresle ortak girişini kullanın.');
  eq(T.server(null, 'Full name is required.'), 'Ad soyad zorunludur.');
  eq(T.server(null, 'That email address is already registered.'), 'Bu e-posta adresi zaten kayıtlı.');
  eq(T.server(null, 'Activity title must be 300 characters or fewer.'), 'Faaliyet başlığı en fazla 300 karakter olabilir.');
  eq(T.server(null, 'An unmapped server sentence.'), 'An unmapped server sentence.');
  T.set('en');
  eq(T.server('IDENTITY_UNAVAILABLE', 'could not verify'), 'could not verify');
});

/* ---------------------------------------------------------------- summary */
console.log('\n' + '─'.repeat(56));
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed\n`);
  failures.forEach(f => console.log('  ✗ ' + f.name + '\n    ' + f.message));
  process.exitCode = 1;
} else {
  console.log(`All ${passed} checks passed.`);
}
