/* ==========================================================================
   60 — UI atoms
   Badges, avatars, modals, toasts, form fields. No business logic.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const T = window.SCCC.T;
  const UI = {};

  UI.icon = C.icon;

  const FLAGS = {
    'Türkiye': '🇹🇷', 'Turkey': '🇹🇷', 'Japan': '🇯🇵', 'Indonesia': '🇮🇩', 'Malaysia': '🇲🇾',
    'United Kingdom': '🇬🇧', 'Saudi Arabia': '🇸🇦', 'United Arab Emirates': '🇦🇪', 'Egypt': '🇪🇬',
    'Jordan': '🇯🇴', 'Pakistan': '🇵🇰', 'Bangladesh': '🇧🇩', 'India': '🇮🇳', 'China': '🇨🇳',
    'South Korea': '🇰🇷', 'Australia': '🇦🇺', 'Germany': '🇩🇪', 'France': '🇫🇷', 'Netherlands': '🇳🇱',
    'United States': '🇺🇸', 'Canada': '🇨🇦', 'Thailand': '🇹🇭', 'Vietnam': '🇻🇳', 'Brunei': '🇧🇳',
    'Singapore': '🇸🇬', 'Qatar': '🇶🇦', 'Kuwait': '🇰🇼', 'Oman': '🇴🇲', 'Bahrain': '🇧🇭'
  };

  UI.flag = function (country) {
    if (!country) return '';
    return FLAGS[country] || '';
  };

  UI.badge = function (value, opts) {
    const options = opts || {};
    if (!value) return '<span class="badge">Not set</span>';
    const label = options.label || C.statusLabel(value);
    return '<span class="badge" data-status="' + U.attr(value) + '"' + (options.title ? ' title="' + U.attr(options.title) + '"' : '') + '>' +
      (options.dot === false ? '' : '<span class="badge__dot"></span>') + U.escapeHtml(label) + '</span>';
  };

  UI.typeBadge = function (type) {
    const meta = C.AGREEMENT_TYPES[type];
    if (!meta) return '<span class="badge">—</span>';
    const style = type === 'MOU' ? 'background:var(--brand-tint);color:var(--brand-ink)' :
      type === 'LOI' ? 'background:var(--st-hold-bg);color:var(--st-hold)' :
        'background:var(--surface-3);color:var(--muted)';
    return '<span class="badge" style="' + style + '" title="' + U.attr(meta.full) + '">' + U.escapeHtml(meta.label) + '</span>';
  };

  UI.classificationChip = function (classification) {
    const meta = C.ACTIVITY_CLASSIFICATION[classification] || { label: classification || '—', help: '' };
    const style = classification === 'IMPLEMENTATION' ? 'background:var(--st-completed-bg);color:var(--st-completed)' :
      classification === 'ENGAGEMENT' ? 'background:var(--st-progress-bg);color:var(--st-progress)' :
        'background:var(--surface-3);color:var(--muted)';
    return '<span class="badge" style="' + style + '" title="' + U.attr(meta.help) + '">' + U.escapeHtml(meta.label) + '</span>';
  };

  UI.verificationChip = function (status) {
    if (status === 'VERIFIED') return '<span class="badge" data-status="VERIFIED" title="Instrument verified by PPS">' + C.icon('check', 11) + ' Verified</span>';
    if (status === 'PENDING_VERIFICATION') return '<span class="badge" data-status="PENDING_VERIFICATION" title="Reported but not yet verified against the instrument">Pending verification</span>';
    if (status === 'REJECTED') return '<span class="badge" data-status="REJECTED">Rejected</span>';
    return '<span class="badge" data-status="UNVERIFIED">Unverified</span>';
  };

  UI.demoChip = function (record) {
    return record && record.IsDemo ? '<span class="badge badge--demo" title="Fictional demonstration record">DEMO</span>' : '';
  };

  UI.avatar = function (name, opts) {
    const options = opts || {};
    const cls = 'avatar' + (options.size === 'sm' ? ' avatar--sm' : options.size === 'lg' ? ' avatar--lg' : '') + (options.square ? ' avatar--square' : '');
    const color = options.color || U.hashColor(options.seed || name);
    return '<span class="' + cls + '" style="background:' + color + '" title="' + U.attr(name) + '">' + U.escapeHtml(U.initials(name)) + '</span>';
  };

  UI.avatarStack = function (users, max) {
    const limit = max || 2;
    const list = (users || []).slice(0, limit);
    const extra = (users || []).length - list.length;
    if (!users || !users.length) return '<span class="pic-cell__warn">' + C.icon('alertCircle', 12) + ' Not yet assigned</span>';
    return '<span class="avatar-stack">' + list.map(u => UI.avatar(u.FullName, { size: 'sm' })).join('') +
      (extra > 0 ? '<span class="avatar avatar--sm" style="background:var(--surface-3);color:var(--muted);border:2px solid var(--surface)">+' + extra + '</span>' : '') + '</span>';
  };

  UI.progress = function (pct, status, opts) {
    const options = opts || {};
    if (pct === null || pct === undefined) {
      return '<span class="tiny faint">' + (options.emptyLabel || 'No progress recorded') + '</span>';
    }
    return '<span class="row" style="gap:7px;min-width:78px">' +
      '<span class="progress" style="flex:1"><span class="progress__fill" data-status="' + U.attr(status || '') + '" style="width:' + U.clamp(pct, 0, 100) + '%"></span></span>' +
      '<span class="tiny mono" style="color:var(--text-2);min-width:26px;text-align:right">' + pct + '%</span>' +
    '</span>';
  };

  UI.healthBadge = function (health) {
    if (!health) return '<span class="badge">Not yet assessed</span>';
    return '<span class="badge" data-status="' + U.attr(health.classification) + '" title="' + U.attr(health.reason) + '">' +
      '<span class="badge__dot"></span>' + U.escapeHtml((C.HEALTH[health.classification] || {}).label || health.classification) +
      (health.score !== null ? ' · ' + health.score : '') + '</span>';
  };

  UI.empty = function (opts) {
    const o = opts || {};
    return '<div class="empty">' +
      '<div class="empty__icon">' + C.icon(o.icon || 'list', 20) + '</div>' +
      '<div class="empty__title">' + U.escapeHtml(T.t(o.title || 'No records')) + '</div>' +
      (o.text ? '<div class="empty__text">' + U.escapeHtml(T.t(o.text)) + '</div>' : '') +
      (o.action || '') +
    '</div>';
  };

  UI.meta = function (label, value, opts) {
    const o = opts || {};
    const empty = value === null || value === undefined || value === '';
    return '<div class="meta"><span class="meta__label">' + U.escapeHtml(label) + '</span>' +
      '<span class="meta__value' + (empty ? ' is-empty' : '') + '">' + (empty ? U.escapeHtml(o.emptyText || 'Not recorded') : (o.html ? value : U.escapeHtml(value))) + '</span></div>';
  };

  function logoText(agency) {
    const short = String(agency.ShortName || agency.AgencyName || '?').trim();
    if (!/\s/.test(short) && short.length <= 5) return short.slice(0, 3).toUpperCase();
    return U.initials(short);
  }

  UI.agencyLogo = function (agency, size) {
    if (!agency) return '<span class="agency-cell__logo">?</span>';
    const url = U.safeUrl(agency.LogoURL);
    const cls = size === 'lg' ? 'agency-cell__logo detail-head__logo' : 'agency-cell__logo';
    if (url) return '<span class="' + cls + '"><img src="' + U.attr(url) + '" alt="' + U.attr(agency.AgencyName) + ' logo"></span>';
    return '<span class="' + cls + '" style="background:' + U.hashColor(agency.AgencyID) + '1a;color:' + U.hashColor(agency.AgencyID) + '">' +
      U.escapeHtml(logoText(agency)) + '</span>';
  };

  UI.field = function (opts) {
    const o = opts || {};
    const id = o.id || ('f-' + U.slug(o.name || o.label));
    const common = 'id="' + U.attr(id) + '" name="' + U.attr(o.name || '') + '"' + (o.required ? ' required' : '') + (o.disabled ? ' disabled' : '') + (o.placeholder ? ' placeholder="' + U.attr(o.placeholder) + '"' : '');
    let control = '';
    if (o.type === 'textarea') {
      control = '<textarea class="textarea" ' + common + ' rows="' + (o.rows || 3) + '">' + U.escapeHtml(o.value || '') + '</textarea>';
    } else if (o.type === 'select') {
      const options = (o.options || []).map(opt => {
        const value = typeof opt === 'string' ? opt : opt.value;
        const label = typeof opt === 'string' ? opt : opt.label;
        const selected = String(o.value) === String(value) ? ' selected' : '';
        return '<option value="' + U.attr(value) + '"' + selected + '>' + U.escapeHtml(label) + '</option>';
      }).join('');
      control = '<select class="select" ' + common + '>' + options + '</select>';
    } else if (o.type === 'checkbox') {
      control = '<label class="check"><input type="checkbox" ' + common + (o.value ? ' checked' : '') + '> ' + U.escapeHtml(o.checkLabel || o.label) + '</label>';
    } else {
      control = '<input class="input" type="' + U.attr(o.type || 'text') + '" ' + common + ' value="' + U.attr(o.value === null || o.value === undefined ? '' : o.value) + '"' +
        (o.step ? ' step="' + U.attr(o.step) + '"' : '') + (o.min !== undefined ? ' min="' + U.attr(o.min) + '"' : '') + (o.max !== undefined ? ' max="' + U.attr(o.max) + '"' : '') + '>';
    }
    return '<div class="form-row' + (o.full ? ' form-row--full' : '') + '" data-field="' + U.attr(o.name || o.label) + '">' +
      (o.type === 'checkbox' ? '' : '<label for="' + U.attr(id) + '">' + U.escapeHtml(T.t(o.label)) + (o.required ? ' *' : '') + '</label>') +
      control +
      (o.hint ? '<span class="form-hint">' + U.escapeHtml(T.t(o.hint)) + '</span>' : '') +
      '<span class="form-error" hidden></span>' +
    '</div>';
  };

  UI.toast = function (title, text, type) {
    const wrap = document.getElementById('toasts');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' toast--error' : type === 'warn' ? ' toast--warn' : '');
    el.setAttribute('role', 'status');
    const icon = type === 'error' ? 'alertCircle' : type === 'warn' ? 'alert' : 'checkCircle';
    el.innerHTML = '<span class="toast__icon">' + C.icon(icon, 18) + '</span><div><div class="toast__title">' +
      U.escapeHtml(T.t(title)) + '</div>' + (text ? '<div class="toast__text">' + U.escapeHtml(T.t(text)) + '</div>' : '') + '</div>';
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 200ms, transform 200ms';
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(() => el.remove(), 220);
    }, type === 'error' ? 6000 : 3800);
  };

  function ensureRoot(id, cls) {
    let root = document.getElementById(id);
    if (!root) {
      root = document.createElement('div');
      root.id = id;
      root.className = cls || '';
      document.body.appendChild(root);
    }
    return root;
  }

  UI.modal = function (opts) {
    const o = opts || {};
    const root = ensureRoot('modal-root');
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    const modal = document.createElement('div');
    modal.className = 'modal' + (o.wide ? ' modal--wide' : '');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML =
      '<div class="modal__head"><div><div class="modal__title">' + U.escapeHtml(o.title || '') + '</div>' +
      (o.sub ? '<div class="modal__sub">' + U.escapeHtml(o.sub) + '</div>' : '') + '</div>' +
      '<button class="icon-btn modal__close" type="button" aria-label="Close">' + C.icon('x', 16) + '</button></div>' +
      '<div class="modal__body">' + (o.body || '') + '</div>' +
      (o.footer === null ? '' : '<div class="modal__foot">' + (o.footer || '') + '</div>');

    root.appendChild(overlay);
    root.appendChild(modal);
    document.body.style.overflow = 'hidden';

    function close() {
      overlay.classList.remove('is-open');
      modal.classList.remove('is-open');
      document.body.style.overflow = '';
      setTimeout(() => { overlay.remove(); modal.remove(); }, 220);
      document.removeEventListener('keydown', onKey);
    }

    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }

    overlay.addEventListener('click', close);
    modal.querySelector('.modal__close').addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      modal.classList.add('is-open');
      const first = modal.querySelector('input:not([type=hidden]), select, textarea, button.btn--primary');
      if (first) try { first.focus(); } catch (err) { /* ignore */ }
    });

    return { close, el: modal, body: modal.querySelector('.modal__body') };
  };

  UI.confirm = function (opts) {
    const o = opts || {};
    return new Promise(resolve => {
      const ctl = UI.modal({
        title: o.title || 'Confirm action',
        sub: o.sub,
        body: '<p style="font-size:12.5px;color:var(--text-2);line-height:1.6">' + U.escapeHtml(o.message || '') + '</p>' +
          (o.detail ? '<div class="note" style="margin-top:12px">' + U.escapeHtml(o.detail) + '</div>' : ''),
        footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
          '<button class="btn ' + (o.danger ? 'btn--danger' : 'btn--primary') + '" data-act="ok" type="button">' + U.escapeHtml(o.confirmLabel || 'Confirm') + '</button>'
      });
      ctl.el.querySelector('[data-act=cancel]').addEventListener('click', () => { ctl.close(); resolve(false); });
      ctl.el.querySelector('[data-act=ok]').addEventListener('click', () => { ctl.close(); resolve(true); });
      ctl.el.addEventListener('click', e => { if (e.target === ctl.el && e.target.classList.contains('overlay')) resolve(false); });
    });
  };

  UI.formValues = function (formEl) {
    const out = {};
    formEl.querySelectorAll('[name]').forEach(el => {
      if (!el.name) return;
      if (el.type === 'checkbox') out[el.name] = el.checked;
      else if (el.type === 'number') out[el.name] = el.value === '' ? null : Number(el.value);
      else out[el.name] = el.value === '' ? null : el.value;
    });
    return out;
  };

  UI.showErrors = function (formEl, errors) {
    formEl.querySelectorAll('.form-row').forEach(row => {
      row.classList.remove('has-error');
      const msg = row.querySelector('.form-error');
      if (msg) { msg.hidden = true; msg.textContent = ''; }
    });
    Object.keys(errors || {}).forEach(field => {
      const row = formEl.querySelector('[data-field="' + field + '"]');
      if (!row) return;
      row.classList.add('has-error');
      const msg = row.querySelector('.form-error');
      if (msg) { msg.hidden = false; msg.textContent = errors[field]; }
    });
  };

  UI.button = function (opts) {
    const o = opts || {};
    return '<button class="btn' + (o.variant ? ' btn--' + o.variant : '') + (o.small ? ' btn--sm' : '') + '"' +
      (o.attrs || '') + ' type="' + (o.type || 'button') + '"' + (o.disabled ? ' disabled' : '') + '>' +
      (o.icon ? C.icon(o.icon, o.small ? 13 : 15) : '') + (o.label ? '<span>' + U.escapeHtml(o.label) + '</span>' : '') + '</button>';
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.UI = UI;
})();
