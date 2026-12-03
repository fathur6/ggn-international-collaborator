/**
 * Validation.gs — server-side input validation.
 * Every value written to the spreadsheet passes through this file.
 */

function assertText_(value, field, maxLength) {
  var text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) throw new Error(field + ' is required.');
  if (maxLength && text.length > maxLength) throw new Error(field + ' must be ' + maxLength + ' characters or fewer.');
  return text;
}

function optionalText_(value, maxLength) {
  if (value === null || value === undefined) return null;
  var text = String(value).trim();
  if (!text) return null;
  if (maxLength && text.length > maxLength) throw new Error('A field exceeds ' + maxLength + ' characters.');
  return text;
}

function assertEnum_(value, allowed, field) {
  var text = value === null || value === undefined ? '' : String(value).trim();
  if (allowed.indexOf(text) === -1) throw new Error(field + ' has an invalid value: ' + (text || '(empty)'));
  return text;
}

function optionalEnum_(value, allowed, field) {
  if (value === null || value === undefined || value === '') return null;
  return assertEnum_(value, allowed, field);
}

function optionalDate_(value, field) {
  if (value === null || value === undefined || value === '') return null;
  var iso = Object.prototype.toString.call(value) === '[object Date]' ? isoDate_(value) : String(value).trim();
  var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (match) {
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    if (year > 0 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) return iso;
  }
  throw new Error(field + ' must be a valid date (yyyy-mm-dd).');
}

function requiredDate_(value, field) {
  var iso = optionalDate_(value, field);
  if (!iso) throw new Error(field + ' is required.');
  return iso;
}

function optionalUrl_(value, field) {
  if (value === null || value === undefined || value === '') return null;
  var text = String(value).trim();
  if (!/^https?:\/\//i.test(text)) throw new Error(field + ' must start with http:// or https://');
  if (text.length > 1200) throw new Error(field + ' is too long.');
  return text;
}

function optionalPercent_(value, field) {
  if (value === null || value === undefined || value === '') return null;
  var n = Number(value);
  if (isNaN(n) || n < 0 || n > 100) throw new Error(field + ' must be between 0 and 100.');
  return Math.round(n);
}

function optionalInt_(value, field, min, max) {
  if (value === null || value === undefined || value === '') return null;
  var n = Number(value);
  if (isNaN(n)) throw new Error(field + ' must be a number.');
  if (min !== undefined && n < min) throw new Error(field + ' must be at least ' + min + '.');
  if (max !== undefined && n > max) throw new Error(field + ' must be at most ' + max + '.');
  return Math.round(n);
}

function assertEmail_(value, field) {
  var text = assertText_(value, field, 320).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text)) throw new Error(field + ' must be a valid email address.');
  return text;
}

function assertUniqueEmail_(email, users, excludeUserID) {
  var clash = (users || []).filter(function (u) {
    return String(u.Email || '').toLowerCase() === email && u.UserID !== excludeUserID;
  })[0];
  if (clash) throw new Error('That email address is already registered.');
  return true;
}
