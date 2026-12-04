/* ==========================================================================
   00 — Utilities
   Small, dependency-free helpers shared by every view.
   ========================================================================== */
(function () {
  'use strict';

  const U = {};

  U.escapeHtml = function (value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  U.attr = function (value) {
    return U.escapeHtml(value);
  };

  U.uid = function (prefix) {
    const rnd = (typeof crypto !== 'undefined' && crypto.getRandomValues)
      ? Array.from(crypto.getRandomValues(new Uint8Array(4))).map(b => b.toString(16).padStart(2, '0')).join('')
      : Math.random().toString(16).slice(2, 10);
    return (prefix || 'ID') + '-' + Date.now().toString(36).toUpperCase() + '-' + rnd.toUpperCase();
  };

  U.nowIso = function () { return new Date().toISOString(); };

  U.parseDate = function (value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    const s = String(value).trim();
    if (!s) return null;
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (dateOnly) {
      const d = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
      return isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  };

  U.toIsoDate = function (value) {
    const d = U.parseDate(value);
    if (!d) return null;
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  U.today = function () { return U.toIsoDate(new Date()); };

  U.startOfDay = function (d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };

  U.dayDiff = function (a, b) {
    const d1 = U.startOfDay(a); const d2 = U.startOfDay(b);
    return Math.round((d1 - d2) / 86400000);
  };

  U.addDays = function (date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  };

  U.MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  U.MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  U.DAYS_SHORT = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];

  U.fmtDate = function (value, opts) {
    const d = U.parseDate(value);
    if (!d) return '';
    const o = opts || {};
    if (o.long) return d.getDate() + ' ' + U.MONTHS_LONG[d.getMonth()] + ' ' + d.getFullYear();
    return d.getDate() + ' ' + U.MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  };

  U.fmtShort = function (value) {
    const d = U.parseDate(value);
    if (!d) return '';
    return d.getDate() + ' ' + U.MONTHS_SHORT[d.getMonth()];
  };

  U.fmtMonthYear = function (value) {
    const d = U.parseDate(value);
    if (!d) return '';
    return U.MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  };

  U.fmtDateTime = function (value) {
    const d = U.parseDate(value);
    if (!d) return '';
    return U.fmtDate(d) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  U.fmtTime = function (value) {
    const d = U.parseDate(value);
    if (!d) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  U.relative = function (value) {
    const d = U.parseDate(value);
    if (!d) return '';
    const T = window.SCCC.T;
    const diff = Date.now() - d.getTime();
    const mins = Math.round(diff / 60000);
    if (mins < 1) return T.t('just now');
    if (mins < 60) return T.t('{count} min ago', { count: mins });
    const hours = Math.round(mins / 60);
    if (hours < 24) return T.t('{count} h ago', { count: hours });
    const days = Math.round(hours / 24);
    if (days < 30) return T.t('{count} days ago', { count: days });
    const months = Math.round(days / 30);
    if (months < 12) return T.t('{count} months ago', { count: months });
    return T.t('{count} years ago', { count: Math.round(months / 12) });
  };

  U.daysUntil = function (value) {
    const d = U.parseDate(value);
    if (!d) return null;
    return U.dayDiff(d, new Date());
  };

  U.fmtDays = function (days) {
    if (days === null || days === undefined) return '';
    if (days === 0) return 'today';
    if (days > 0) return 'in ' + days + ' days';
    return Math.abs(days) + ' days overdue';
  };

  U.num = function (value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback === undefined ? null : fallback;
    const n = Number(value);
    return isNaN(n) ? (fallback === undefined ? null : fallback) : n;
  };

  U.pct = function (value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    if (isNaN(n)) return null;
    return Math.max(0, Math.min(100, Math.round(n)));
  };

  U.initials = function (name) {
    if (!name) return '?';
    const cleaned = String(name).replace(/[^\p{L}\p{N}\s.-]/gu, ' ').trim();
    const words = cleaned.split(/\s+/).filter(w => w.length > 1 && !/^(bin|binti|al|of|and|the|dan|der|van|de)$/i.test(w));
    if (!words.length) return cleaned.slice(0, 2).toUpperCase() || '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  };

  U.slug = function (value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  };

  U.hashColor = function (seed) {
    let h = 0;
    const s = String(seed || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    const palette = ['#0e6e5b', '#1d4ed8', '#7c3aed', '#b45309', '#0f766e', '#9d174d', '#1e40af', '#4d7c0f', '#7e22ce', '#155e75'];
    return palette[Math.abs(h) % palette.length];
  };

  U.debounce = function (fn, wait) {
    let t = null;
    return function () {
      const args = arguments; const ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), wait || 220);
    };
  };

  U.clamp = function (n, min, max) { return Math.max(min, Math.min(max, n)); };

  U.sum = function (arr, pick) {
    return arr.reduce((acc, item) => acc + (Number(pick ? pick(item) : item) || 0), 0);
  };

  U.groupBy = function (arr, keyFn) {
    const map = new Map();
    arr.forEach(item => {
      const key = keyFn(item);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    });
    return map;
  };

  U.unique = function (arr) { return Array.from(new Set(arr.filter(v => v !== null && v !== undefined && v !== ''))); };

  U.sortBy = function (arr, pick, dir) {
    const sign = dir === 'desc' ? -1 : 1;
    return arr.slice().sort((a, b) => {
      const va = pick(a); const vb = pick(b);
      if (va === vb) return 0;
      if (va === null || va === undefined || va === '') return 1;
      if (vb === null || vb === undefined || vb === '') return -1;
      return va > vb ? sign : -sign;
    });
  };

  U.csvCell = function (value) {
    if (value === null || value === undefined) return '';
    let s = String(value).replace(/\r?\n/g, ' ').trim();
    // Formula-injection guard: neutralise leading = + - @ and control chars.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[";,\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };

  U.toCsv = function (headers, rows) {
    const T = window.SCCC.T;
    const head = headers.map(h => U.csvCell(T.t(h.label !== undefined ? h.label : h))).join(',');
    const body = rows.map(row => headers.map(h => {
      const key = h.key !== undefined ? h.key : h;
      return U.csvCell(typeof key === 'function' ? key(row) : row[key]);
    }).join(','));
    return '\ufeff' + [head].concat(body).join('\r\n');
  };

  U.download = function (filename, content, mime) {
    try {
      const blob = new Blob([content], { type: mime || 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_self';
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
      return true;
    } catch (err) {
      return false;
    }
  };

  U.copy = async function (text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* fall through */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) { return false; }
  };

  U.plural = function (n, singular, plural) {
    return n === 1 ? singular : (plural || singular + 's');
  };

  U.escapeRegExp = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };

  U.contains = function (haystack, needle) {
    if (!needle) return true;
    return String(haystack || '').toLowerCase().indexOf(String(needle).toLowerCase()) !== -1;
  };

  U.monthKey = function (value) {
    const d = U.parseDate(value);
    if (!d) return null;
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };

  U.startOfMonth = function (date) {
    const d = new Date(date);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  };

  U.endOfMonth = function (date) {
    const d = new Date(date);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0);
  };

  U.fmtBytes = function (n) {
    if (!n) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0; let v = n;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (Math.round(v * 10) / 10) + ' ' + units[i];
  };

  U.safeUrl = function (url) {
    if (!url) return null;
    const s = String(url).trim();
    if (/^https?:\/\//i.test(s)) return s;
    return null;
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.U = U;
})();
