/**
 * Setup.gs — idempotent installation and health checks.
 *
 * Run initialiseDatabase() once from the Apps Script editor (or via the
 * deployment checklist) after the spreadsheet and script OAuth scopes exist.
 * Running it again never duplicates records and never destroys manual edits.
 */

function initialiseDatabase() {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var users = ss.getSheetByName(sheetName_('users')) ? readObjects_('users') : [];
    var admins = activeSetupAdmins_(users);
    var bootstrapEmail = null;
    if (admins.length) {
      // Setup runs from the editor as the owner, so the owner-viewer guard does
      // not apply; the capability check still requires an active administrator.
      Perm.assertCapability(getSession_(false, true), 'settings.manage');
    } else {
      var verifiedEmail = getActiveEmail_();
      var expected = String(getProp_('BOOTSTRAP_ADMIN_EMAIL') || '').trim().toLowerCase();
      if (!verifiedEmail || !expected || verifiedEmail !== expected) {
        throw authError_('First setup requires the Google account configured as BOOTSTRAP_ADMIN_EMAIL.', 'FORBIDDEN');
      }
      bootstrapEmail = verifiedEmail;
    }

    var result = initialiseDatabaseLocked_(bootstrapEmail);
    if (bootstrapEmail) PropertiesService.getScriptProperties().deleteProperty('BOOTSTRAP_ADMIN_EMAIL');
    return result;
  });
}

function initialiseDatabaseLocked_(bootstrapEmail) {
  var started = new Date();
  var report = {
    system: CONFIG.SYSTEM_NAME,
    version: CONFIG.VERSION,
    startedAt: Utilities.formatDate(started, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    spreadsheetId: getSpreadsheet_().getId(),
    migration: null,
    settingsAdded: 0,
    seed: null,
    bootstrapAdmin: null,
    revision: 0,
    counts: {}
  };

  report.migration = migrateSchema_();
  report.userKeys = migrateUserKeysToEmail_();
  report.agencyTypes = migrateAgencyTypes_();
  report.settingsAdded = ensureSettings_();
  report.seed = seedInitialData_();
  report.bootstrapAdmin = ensureBootstrapAdmin_(bootstrapEmail);

  Object.keys(CONFIG.SHEETS).forEach(function (key) {
    report.counts[key] = key === 'settings' || key === 'auditLogs' ? countRows_(key) : readObjects_(key).length;
  });

  report.revision = bumpRevisionUnlocked_({ userID: 'SYSTEM', userEmail: 'SYSTEM' });
  report.finishedAt = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  report.durationMs = new Date().getTime() - started.getTime();

  console.log(JSON.stringify(report, null, 2));
  return report;
}

function activeSetupAdmins_(users) {
  return users.filter(function (user) {
    return user.Role === 'SUPER_ADMIN' && (user.Status || 'ACTIVE') === 'ACTIVE';
  });
}

function ensureBootstrapAdmin_(email) {
  var users = readObjects_('users');
  var admins = activeSetupAdmins_(users);
  if (admins.length) return { created: false, existing: admins.length };
  if (!email) throw authError_('An authorised bootstrap account is required.', 'FORBIDDEN');

  var existing = users.find(function (user) { return String(user.Email || '').trim().toLowerCase() === email; });
  var fullName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  var record = {
    UserID: email,
    FullName: existing ? existing.FullName || fullName : fullName,
    Email: email,
    Role: 'SUPER_ADMIN',
    FacultyID: null,
    AgencyID: null,
    Status: 'ACTIVE',
    LastLogin: existing ? existing.LastLogin : null,
    CreatedAt: existing ? existing.CreatedAt : nowIso_(),
    UpdatedAt: nowIso_()
  };
  if (existing) updateObject_('users', existing.UserID, record);
  else appendObject_('users', record);
  return { created: !existing, email: email };
}

/**
 * Read-only diagnostics used by the deployment checklist.
 */
/**
 * Run once from the Apps Script editor after deploying the partner categories.
 * Folds the older agency types into University / NGO / Other Agency and returns
 * what changed; running it again reports zero updates.
 */
/** Web-app action behind Settings → Maintenance. Super administrators only. */
function apiReclassifyAgencies() {
  try {
    var session = requireCapability_('settings.manage');
    var result = withLock_(function () { return migrateAgencyTypes_(); });
    audit_(session, 'AGENCY_RECLASSIFY', 'AGENCY', 'ALL', null, { updated: result.updated });
    return ok_({ updated: result.updated, changes: result.changes });
  } catch (err) {
    return fail_(err);
  }
}

function reclassifyAgencies() {
  return withLock_(function () {
    return migrateAgencyTypes_();
  });
}

function getDatabaseStatus() {
  Perm.assertCapability(getSession_(false), 'settings.manage');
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
  Perm.assertCapability(getSession_(false), 'settings.manage');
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
