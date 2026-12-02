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
  rows.forEach(function (r) { existing[r.SettingKey] = true; });

  var sheet = getSheet_('settings', true);
  var toAppend = [];
  Object.keys(CONFIG.DEFAULT_SETTINGS).forEach(function (key) {
    if (!existing[key]) {
      toAppend.push([key, CONFIG.DEFAULT_SETTINGS[key], 'Default institutional setting', 'SYSTEM', nowIso_()]);
    }
  });
  if (!existing[CONFIG.REVISION_KEY]) {
    toAppend.push([CONFIG.REVISION_KEY, 1, 'Monotonic data revision used for polling.', 'SYSTEM', nowIso_()]);
  }
  if (toAppend.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, toAppend[0].length).setValues(toAppend);
    invalidate_('settings');
  }
  return toAppend.length;
}
