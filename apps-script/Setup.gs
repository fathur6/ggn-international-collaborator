/**
 * Setup.gs — idempotent installation and health checks.
 *
 * Run initialiseDatabase() once from the Apps Script editor (or via the
 * deployment checklist) after the spreadsheet and script OAuth scopes exist.
 * Running it again never duplicates records and never destroys manual edits.
 */

function initialiseDatabase() {
  return withLock_(function () { return initialiseDatabaseLocked_(); });
}

function initialiseDatabaseLocked_() {
  var started = new Date();
  var report = {
    system: CONFIG.SYSTEM_NAME,
    version: CONFIG.VERSION,
    startedAt: Utilities.formatDate(started, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    spreadsheetId: getProp_('SPREADSHEET_ID') || CONFIG.SPREADSHEET_ID,
    migration: null,
    settingsAdded: 0,
    seed: null,
    bootstrapAdmin: null,
    revision: 0,
    counts: {}
  };

  report.migration = migrateSchema_();
  report.userKeys = migrateUserKeysToEmail_();
  report.settingsAdded = ensureSettings_();
  report.seed = seedInitialData_();
  report.bootstrapAdmin = ensureBootstrapAdmin_();

  Object.keys(CONFIG.SHEETS).forEach(function (key) {
    report.counts[key] = key === 'settings' || key === 'auditLogs' ? countRows_(key) : readObjects_(key).length;
  });

  report.revision = bumpRevisionUnlocked_({ userID: 'SYSTEM', userEmail: 'SYSTEM' });
  report.finishedAt = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  report.durationMs = new Date().getTime() - started.getTime();

  console.log(JSON.stringify(report, null, 2));
  return report;
}

/**
 * Guarantees at least one super administrator exists so the web app is usable
 * immediately after setup. The account is the effective user running setup —
 * review and replace it in the Users worksheet afterwards.
 */
function ensureBootstrapAdmin_() {
  var users = readObjects_('users');
  var activeAdmins = users.filter(function (u) {
    return u.Role === 'SUPER_ADMIN' && (u.Status || 'ACTIVE') === 'ACTIVE';
  });
  if (activeAdmins.length) return { created: false, existing: activeAdmins.length };

  var email = '';
  try { email = Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail(); } catch (err) { email = ''; }
  if (!email) {
    return { created: false, reason: 'No effective user email available. Add the first super administrator manually to the Users worksheet.' };
  }

  var fullName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  appendObject_('users', {
    UserID: email.toLowerCase(),
    FullName: fullName,
    Email: email.toLowerCase(),
    Role: 'SUPER_ADMIN',
    FacultyID: null,
    AgencyID: null,
    Status: 'ACTIVE',
    LastLogin: null,
    CreatedAt: nowIso_(),
    UpdatedAt: nowIso_()
  });
  return { created: true, email: email };
}

/**
 * Read-only diagnostics used by the deployment checklist.
 */
function getDatabaseStatus() {
  var ss = getSpreadsheet_();
  var status = {
    spreadsheet: { id: ss.getId(), name: ss.getName(), url: ss.getUrl() },
    sheets: [],
    properties: {},
    revision: 0,
    externalAccessEnabled: externalAccessEnabled_()
  };
  Object.keys(CONFIG.SHEETS).forEach(function (key) {
    var sheet = ss.getSheetByName(CONFIG.SHEETS[key]);
    var headers = sheet && sheet.getLastColumn() > 0
      ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].filter(String)
      : [];
    var missing = CONFIG.SCHEMAS[key].filter(function (h) { return headers.indexOf(h) === -1; });
    status.sheets.push({
      key: key,
      name: CONFIG.SHEETS[key],
      exists: !!sheet,
      rows: sheet ? Math.max(sheet.getLastRow() - 1, 0) : 0,
      columns: headers.length,
      missingColumns: missing
    });
  });
  ['SPREADSHEET_ID', 'DRIVE_FOLDER_ID', 'EXTERNAL_ACCESS_ENABLED', 'ENVIRONMENT'].forEach(function (key) {
    status.properties[key] = getProp_(key) ? 'set' : 'not set';
  });
  status.revision = getRevision_();
  return status;
}

/**
 * Verifies whether the current execution can identify the caller.
 * Deploy as "execute as: user accessing the web app" for this to be meaningful.
 */
function diagnoseIdentity() {
  var active = '';
  var effective = '';
  try { active = Session.getActiveUser().getEmail(); } catch (err) { active = 'ERROR: ' + err.message; }
  try { effective = Session.getEffectiveUser().getEmail(); } catch (err) { effective = 'ERROR: ' + err.message; }
  return {
    activeUserEmail: active || '(empty)',
    effectiveUserEmail: effective || '(empty)',
    deploymentModeHint: 'Web app must be deployed with "Execute as: User accessing the web app" for Session.getActiveUser() to identify the caller.',
    externalAccessEnabled: externalAccessEnabled_(),
    note: 'If activeUserEmail is empty for an external or consumer Google account, keep external access disabled and use a verified identity provider instead.'
  };
}
