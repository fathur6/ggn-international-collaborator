/**
 * Migration.gs — non-destructive schema migration.
 *
 * Guarantees:
 *  - Existing worksheets and columns are never deleted, reordered or renamed.
 *  - Missing worksheets are created with the canonical header row.
 *  - Missing columns are appended to the right of existing data.
 *  - Running this function repeatedly is a no-op once the schema is current.
 */

function migrateSchema_() {
  var ss = getSpreadsheet_();
  var report = { createdSheets: [], addedColumns: [], preservedSheets: [], warnings: [] };

  // Report any existing worksheets that are not part of the schema, without touching them.
  var known = {};
  Object.keys(CONFIG.SHEETS).forEach(function (key) { known[CONFIG.SHEETS[key]] = true; });
  ss.getSheets().forEach(function (sheet) {
    var name = sheet.getName();
    if (!known[name] && name !== 'Sheet1') report.warnings.push('Worksheet "' + name + '" is not part of the schema and was left untouched.');
  });

  Object.keys(CONFIG.SHEETS).forEach(function (key) {
    var name = CONFIG.SHEETS[key];
    var schema = CONFIG.SCHEMAS[key];
    var sheet = ss.getSheetByName(name);

    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, schema.length).setValues([schema]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, schema.length).setFontWeight('bold');
      report.createdSheets.push(name);
    } else {
      report.preservedSheets.push(name);
      var lastColumn = sheet.getLastColumn();
      var headers = lastColumn > 0
        ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(function (h) { return String(h || '').trim(); })
        : [];
      if (!headers.length) {
        sheet.getRange(1, 1, 1, schema.length).setValues([schema]);
        sheet.setFrozenRows(1);
        report.addedColumns.push(name + ' (header row initialised)');
      } else {
        var missing = schema.filter(function (h) { return headers.indexOf(h) === -1; });
        if (missing.length) {
          sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]);
          report.addedColumns.push(name + ': ' + missing.join(', '));
        }
        var duplicates = headers.filter(function (h, i) { return h && headers.indexOf(h) !== i; });
        if (duplicates.length) report.warnings.push(name + ' has duplicate headers: ' + duplicates.join(', '));
      }
    }

    // Date columns are kept as plain text (ISO yyyy-MM-dd) to avoid timezone drift.
    var dateCols = CONFIG.DATE_COLUMNS[key] || [];
    var currentHeaders = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0]
      .map(function (h) { return String(h || '').trim(); });
    dateCols.forEach(function (header) {
      var idx = currentHeaders.indexOf(header);
      if (idx === -1) return;
      var rows = Math.max(sheet.getMaxRows() - 1, 1);
      sheet.getRange(2, idx + 1, rows, 1).setNumberFormat('@');
    });

    sheet.setFrozenRows(1);
  });

  return report;
}

/**
 * Ensures every default setting exists. Existing values are preserved.
 */
function ensureSettings_() {
  var rows = readObjects_('settings');
  var existing = {};
  rows.forEach(function (row) { existing[row.SettingKey] = true; });

  var defaults = Object.assign({}, CONFIG.DEFAULT_SETTINGS);
  defaults[CONFIG.REVISION_KEY] = 1;
  var added = 0;
  Object.keys(defaults).forEach(function (key) {
    if (existing[key]) return;
    appendObject_('settings', {
      SettingKey: key,
      SettingValue: defaults[key],
      Description: key === CONFIG.REVISION_KEY ? 'Monotonic data revision used for polling.' : 'Default institutional setting',
      UpdatedBy: 'SYSTEM',
      UpdatedAt: nowIso_()
    });
    added++;
  });
  return added;
}

/**
 * Moves the user key from a generated ID to the institutional email address.
 *
 * The Users worksheet, assignments, reports, creators and audit rows are all
 * remapped in one pass. Idempotent: once every UserID equals its email the
 * function returns without writing. Collisions are reported, never merged
 * silently.
 */
function migrateUserKeysToEmail_() {
  var users = readObjects_('users', { noCache: true });
  var plan = {};
  var warnings = [];
  var usedIDs = {};
  users.forEach(function (u) { usedIDs[String(u.UserID)] = true; });

  users.forEach(function (u) {
    var email = String(u.Email || '').trim().toLowerCase();
    var current = String(u.UserID || '');
    if (!email || email.indexOf('@') === -1) return;
    if (current === email) return;
    if (usedIDs[email]) {
      warnings.push('Cannot rename "' + current + '" to "' + email + '": that email is already a user key.');
      return;
    }
    plan[current] = email;
  });

  var keys = Object.keys(plan);
  if (!keys.length) return { usersUpdated: 0, referencesUpdated: 0, warnings: warnings };

  var usersUpdated = 0;
  var referencesUpdated = 0;

  users.forEach(function (u) {
    var next = plan[String(u.UserID)];
    if (!next) return;
    updateObject_('users', u.UserID, { UserID: next });
    usersUpdated++;
  });

  function remap(key, idColumn, field) {
    readObjects_(key, { noCache: true }).forEach(function (row) {
      var value = row[field];
      if (!value) return;
      var next = plan[String(value)];
      if (!next) return;
      var changes = {};
      changes[field] = next;
      updateObject_(key, row[idColumn], changes);
      referencesUpdated++;
    });
  }

  remap('activityAssignments', 'AssignmentID', 'UserID');
  remap('collabAssignments', 'AssignmentID', 'UserID');
  remap('collabAssignments', 'AssignmentID', 'AssignedBy');
  remap('reports', 'ReportID', 'ReportedBy');
  remap('collaborations', 'CollaborationID', 'CreatedBy');
  remap('activities', 'ActivityID', 'CreatedBy');
  remap('auditLogs', 'LogID', 'UserID');

  invalidate_('users');
  return { usersUpdated: usersUpdated, referencesUpdated: referencesUpdated, warnings: warnings };
}


/**
 * Agency categories: the older types (GOVERNMENT, INDUSTRY, FOUNDATION,
 * ASSOCIATION, INSTITUTE, OTHER) collapse into University / NGO / Other Agency.
 * Idempotent — a second run reports zero updates.
 */
function migrateAgencyTypes_() {
  var map = {
    UNIVERSITY: 'UNIVERSITY', NGO: 'NGO', OTHER: 'OTHER',
    GOVERNMENT: 'OTHER', INDUSTRY: 'OTHER', INSTITUTE: 'OTHER',
    FOUNDATION: 'NGO', ASSOCIATION: 'NGO'
  };
  var rows = readObjects_('agencies', { noCache: true });
  var updated = 0;
  var changes = [];
  rows.forEach(function (row) {
    var current = String(row.AgencyType || '').trim().toUpperCase();
    var next = map[current] || 'OTHER';
    if (current === next) return;
    updateObject_('agencies', row.AgencyID, { AgencyType: next });
    updated++;
    if (changes.length < 25) changes.push(String(row.AgencyName || row.AgencyID) + ': ' + (current || '(blank)') + ' → ' + next);
  });
  return { updated: updated, changes: changes };
}
