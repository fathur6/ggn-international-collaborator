/**
 * Database.gs — thin, defensive data-access layer over Google Sheets.
 *
 * Design notes
 *  - Reads are cached for the lifetime of one execution only.
 *  - Writes always run inside a script lock and invalidate the affected cache.
 *  - Every list read tolerates extra columns, blank rows and column reordering
 *    introduced by humans editing the spreadsheet directly.
 *  - Values that start with a spreadsheet formula character are neutralised so
 *    user input can never execute as a formula when written back.
 */

var __DB_CACHE = {};

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  var acquired = false;
  try {
    acquired = lock.tryLock(25000);
    if (!acquired) throw new Error('The database is busy with another update. Please retry in a moment.');
    return fn();
  } finally {
    if (acquired) lock.releaseLock();
  }
}

function getSheet_(key, createIfMissing) {
  var ss = getSpreadsheet_();
  var name = sheetName_(key);
  var sheet = ss.getSheetByName(name);
  if (!sheet && createIfMissing) {
    sheet = ss.insertSheet(name);
    var headers = CONFIG.SCHEMAS[key];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  if (!sheet) throw new Error('Worksheet "' + name + '" is missing. Run initialiseDatabase() from the Apps Script editor.');
  return sheet;
}

function safeCell_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  var text = String(value).replace(/\u0000/g, '').trim();
  // Prevent spreadsheet formula injection.
  if (/^[=+@\t\r]/.test(text)) text = "'" + text;
  return text;
}

function normaliseRow_(key, headers, row) {
  var obj = {};
  var dateCols = CONFIG.DATE_COLUMNS[key] || [];
  var numCols = CONFIG.NUMERIC_COLUMNS[key] || [];
  for (var i = 0; i < headers.length; i++) {
    var header = headers[i];
    if (!header) continue;
    var value = row[i];
    if (value === '' || value === undefined) {
      obj[header] = null;
      continue;
    }
    if (dateCols.indexOf(header) !== -1) {
      obj[header] = isoDate_(value);
      continue;
    }
    if (numCols.indexOf(header) !== -1) {
      var n = Number(value);
      obj[header] = isNaN(n) ? null : n;
      continue;
    }
    if (Object.prototype.toString.call(value) === '[object Date]') {
      obj[header] = isoDateTime_(value);
      continue;
    }
    if (typeof value === 'string' && value.charAt(0) === "'") value = value.slice(1);
    obj[header] = value;
  }
  return obj;
}

function readObjects_(key, options) {
  var opts = options || {};
  if (!opts.noCache && __DB_CACHE[key]) return __DB_CACHE[key];
  var sheet = getSheet_(key, false);
  var lastRow = sheet.getLastRow();
  var lastColumn = Math.max(sheet.getLastColumn(), CONFIG.SCHEMAS[key].length);
  if (lastRow < 2) {
    __DB_CACHE[key] = [];
    return [];
  }
  var values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var hasData = row.some(function (cell) { return cell !== '' && cell !== null; });
    if (!hasData) continue;
    var obj = normaliseRow_(key, headers, row);
    // Drop rows without the identity column (manual spacer rows).
    if (!obj[CONFIG.ID_COLUMNS[key]]) continue;
    obj.__row = r + 1;
    rows.push(obj);
  }
  if (!opts.noCache) __DB_CACHE[key] = rows;
  return rows;
}

function invalidate_(key) {
  if (key) delete __DB_CACHE[key];
  else __DB_CACHE = {};
}

function readAllTables_() {
  var out = {};
  Object.keys(CONFIG.SHEETS).forEach(function (key) {
    if (key === 'auditLogs' || key === 'settings') return;
    out[key] = readObjects_(key);
  });
  out.auditLogs = readAuditTail_(200);
  out.settings = getSettings_();
  return out;
}

/**
 * Only the newest audit rows are needed by the dashboard. Reading the tail
 * keeps bootstrap fast as the log grows into the tens of thousands.
 */
function readAuditTail_(limit) {
  var sheet = getSheet_('auditLogs', false);
  var lastRow = sheet.getLastRow();
  var lastColumn = Math.max(sheet.getLastColumn(), CONFIG.SCHEMAS.auditLogs.length);
  if (lastRow < 2) return [];
  var take = Math.min(limit || 200, lastRow - 1);
  var startRow = lastRow - take + 1;
  var headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0]
    .map(function (h) { return String(h || '').trim(); });
  var values = sheet.getRange(startRow, 1, take, lastColumn).getValues();
  var rows = [];
  values.forEach(function (row) {
    var obj = normaliseRow_('auditLogs', headers, row);
    if (obj.LogID) rows.push(obj);
  });
  return rows.reverse();
}

function getSettings_() {
  var rows = readObjects_('settings');
  var out = {};
  rows.forEach(function (row) {
    var value = row.SettingValue;
    if (value === null || value === undefined || value === '') return;
    var num = Number(value);
    out[row.SettingKey] = isNaN(num) ? value : num;
  });
  Object.keys(CONFIG.DEFAULT_SETTINGS).forEach(function (k) {
    if (out[k] === undefined) out[k] = CONFIG.DEFAULT_SETTINGS[k];
  });
  return out;
}

function getRevision_() {
  var rows = readObjects_('settings', { noCache: true });
  var row = rows.filter(function (r) { return r.SettingKey === CONFIG.REVISION_KEY; })[0];
  return row ? Number(row.SettingValue) || 0 : 0;
}

function bumpRevisionUnlocked_(session) {
  var existing = getObjectById_('settings', CONFIG.REVISION_KEY);
  var next = (existing ? Number(existing.SettingValue) || 0 : 0) + 1;
  var changes = { SettingValue: next, UpdatedAt: nowIso_() };
  if (existing) {
    updateObject_('settings', CONFIG.REVISION_KEY, changes);
  } else {
    changes.SettingKey = CONFIG.REVISION_KEY;
    changes.Description = 'Monotonic data revision used for polling.';
    changes.UpdatedBy = session ? session.userID : 'SYSTEM';
    appendObject_('settings', changes);
  }
  return next;
}

function bumpRevision_(session) {
  return withLock_(function () { return bumpRevisionUnlocked_(session); });
}

function writableColumns_(key, sheet) {
  var width = sheet.getLastColumn();
  var headers = width ? sheet.getRange(1, 1, 1, width).getValues()[0] : [];
  var columns = {};
  var schema = CONFIG.SCHEMAS[key];
  headers.forEach(function (label, index) {
    var header = String(label || '').trim();
    if (schema.indexOf(header) === -1) return;
    if (columns[header]) throw new Error('Worksheet "' + sheet.getName() + '" has a duplicate column: ' + header);
    columns[header] = index + 1;
  });
  var missing = schema.filter(function (header) { return !columns[header]; });
  if (missing.length) throw new Error('Worksheet "' + sheet.getName() + '" is missing columns: ' + missing.join(', '));
  return columns;
}

function appendObject_(key, object) {
  var sheet = getSheet_(key, true);
  var columns = writableColumns_(key, sheet);
  var row = Array(sheet.getLastColumn()).fill('');
  Object.keys(columns).forEach(function (header) {
    row[columns[header] - 1] = safeCell_(object[header]);
  });
  sheet.appendRow(row);
  invalidate_(key);
  return object;
}

function findRowIndex_(key, idValue) {
  var rows = readObjects_(key, { noCache: true });
  var idColumn = CONFIG.ID_COLUMNS[key];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][idColumn]) === String(idValue)) return rows[i].__row;
  }
  return -1;
}

function updateObject_(key, idValue, changes) {
  var sheet = getSheet_(key, true);
  var columns = writableColumns_(key, sheet);
  var existing = getObjectById_(key, idValue);
  if (!existing) throw new Error('Record not found: ' + idValue);

  var fields = Object.keys(changes).filter(function (header) { return !!columns[header]; });
  fields.sort(function (a, b) { return columns[a] - columns[b]; });
  var start = 0;
  var values = [];
  function writeRange() {
    if (values.length) sheet.getRange(existing.__row, start, 1, values.length).setValues([values]);
  }
  fields.forEach(function (header) {
    var column = columns[header];
    if (column !== start + values.length) {
      writeRange();
      start = column;
      values = [];
    }
    values.push(safeCell_(changes[header]));
  });
  writeRange();
  invalidate_(key);
  // A key migration may have updated the ID itself.
  var idColumn = CONFIG.ID_COLUMNS[key];
  var nextID = Object.prototype.hasOwnProperty.call(changes, idColumn) ? changes[idColumn] : idValue;
  return getObjectById_(key, nextID);
}

function getObjectById_(key, idValue) {
  var rows = readObjects_(key, { noCache: true });
  var idColumn = CONFIG.ID_COLUMNS[key];
  return rows.filter(function (r) { return String(r[idColumn]) === String(idValue); })[0] || null;
}

function deleteObject_(key, idValue) {
  var sheet = getSheet_(key, true);
  writableColumns_(key, sheet);
  var rowIndex = findRowIndex_(key, idValue);
  if (rowIndex === -1) return false;
  sheet.deleteRow(rowIndex);
  invalidate_(key);
  return true;
}

function countRows_(key) {
  return readObjects_(key).length;
}
