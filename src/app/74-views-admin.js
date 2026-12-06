/* ==========================================================================
   74 — Views: master data and audit log
   ========================================================================== */
(function () {
  'use strict';

  const T = window.SCCC.T;

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const D = window.SCCC.Derive;
  const P = window.SCCC.Permissions;
  const UI = window.SCCC.UI;
  const Views = window.SCCC.Views;
  const Forms = window.SCCC.Forms;

  function pageHead(opts) {
    return '<div class="page__head">' +
      '<div><h1 class="page__title">' + U.escapeHtml(T.t(opts.title)) + '</h1>' +
      (opts.sub ? '<p class="page__sub">' + U.escapeHtml(T.t(opts.sub)) + '</p>' : '') + '</div>' +
      (opts.actions ? '<div class="page__actions">' + opts.actions + '</div>' : '') +
    '</div>';
  }

  /* ------------------------------------------------------------ MASTER DATA */
  Views.masterData = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const canManage = P.has(state.session, 'agency.manage');
    const agencies = U.sortBy(ctx.agencies || [], a => a.AgencyName, 'asc');
    const faculties = U.sortBy(ctx.faculties || [], f => f.FacultyCode || f.FacultyName, 'asc');

    const usage = id => {
      const collabs = (ctx.collaborations || []).filter(c =>
        D.collabAssignments(c.CollaborationID, ctx).some(a => a.FacultyID === id));
      const activities = (ctx.activities || []).filter(a => a.FacultyID === id && !D.isPotential(a));
      return { collabs: collabs.length, activities: activities.length };
    };

    const agencyRows = agencies.map(a => {
      const collabs = (ctx.collaborations || []).filter(c => c.AgencyID === a.AgencyID).length;
      return '<tr>' +
        '<td><div class="row" style="gap:8px">' + UI.agencyLogo(a) +
          '<div style="min-width:0"><div class="dlist__title">' + U.escapeHtml(a.AgencyName) + '</div>' +
          '<div class="tiny faint">' + U.escapeHtml(a.ShortName || '—') + '</div></div></div></td>' +
        '<td class="tiny">' + U.escapeHtml(T.t((C.AGENCY_TYPES[C.agencyType(a.AgencyType)] || {}).label || '—')) + '</td>' +
        '<td class="tiny">' + UI.flag(a.Country) + ' ' + U.escapeHtml(a.Country || '—') + '</td>' +
        '<td class="tiny mono">' + collabs + '</td>' +
        '<td>' + UI.badge(a.Status || 'ACTIVE') + '</td>' +
        '<td><div class="row" style="gap:2px">' +
          (canManage ? '<button class="link-btn" data-act="edit-agency" data-id="' + U.attr(a.AgencyID) + '" type="button">' + U.escapeHtml(T.t('Edit')) + '</button>' : '') +
          (canManage ? '<button class="link-btn link-btn--muted" data-act="archive-agency" data-id="' + U.attr(a.AgencyID) + '" type="button">' + (a.Status === 'ARCHIVED' ? 'Restore' : 'Archive') + '</button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');

    const facultyRows = faculties.map(f => {
      const use = usage(f.FacultyID);
      return '<tr>' +
        '<td><span class="badge" style="background:var(--brand-tint);color:var(--brand-ink)">' + U.escapeHtml(f.FacultyCode || '—') + '</span></td>' +
        '<td class="tiny">' + U.escapeHtml(f.FacultyName) + '</td>' +
        '<td class="tiny faint">' + U.escapeHtml(f.ContactEmail || '—') + '</td>' +
        '<td class="tiny mono">' + use.collabs + ' · ' + use.activities + '</td>' +
        '<td>' + UI.badge(f.Status || 'ACTIVE') + '</td>' +
        '<td>' + (canManage ? '<button class="link-btn" data-act="edit-faculty" data-id="' + U.attr(f.FacultyID) + '" type="button">' + U.escapeHtml(T.t('Edit')) + '</button>' : '') + '</td>' +
      '</tr>';
    }).join('');

    const vocab = [
      ['Agreement types', Object.keys(C.AGREEMENT_TYPES).map(k => C.AGREEMENT_TYPES[k].label)],
      ['Agreement statuses', Object.keys(C.AGREEMENT_STATUS).map(k => C.AGREEMENT_STATUS[k].label)],
      ['Verification', Object.keys(C.VERIFICATION).map(k => C.VERIFICATION[k].label)],
      ['Activity statuses', Object.keys(C.ACTIVITY_STATUS).map(k => C.ACTIVITY_STATUS[k].label)],
      ['Classification', Object.keys(C.ACTIVITY_CLASSIFICATION).map(k => C.ACTIVITY_CLASSIFICATION[k].label)]
    ].map(([label, values]) => '<div class="vocab"><span class="vocab__label">' + U.escapeHtml(label) + '</span>' +
      '<span class="vocab__values">' + values.map(v => '<span class="badge" style="background:var(--surface-3);color:var(--text-2)">' + U.escapeHtml(v) + '</span>').join('') + '</span></div>').join('');

    if (!canManage) {
      return '<div class="page">' + pageHead({ title: 'Master Data', sub: 'Reference records for partner institutions, faculties and the controlled vocabulary.' }) +
        UI.empty({ icon: 'shield', title: 'Master data is restricted', text: 'Only super administrators may edit partner institutions and faculties.' }) + '</div>';
    }

    return '<div class="page">' +
      pageHead({
        title: 'Master Data',
        sub: 'Golden records for institutions and faculties. Identifiers are permanent, so renaming never breaks a collaboration, activity or report.',
        actions: '<button class="btn" data-act="new-faculty" type="button">' + C.icon('plus', 15) + ' Add faculty</button>' +
          '<button class="btn btn--primary" data-act="new-agency" type="button">' + C.icon('plus', 15) + ' Add agency</button>'
      }) +

      '<div class="card" style="margin-bottom:14px"><div class="card__head">' +
        '<div><div class="card__title">Partner institutions</div>' +
        '<div class="card__sub">' + agencies.length + ' master records · archived institutions keep every historical link</div></div></div>' +
        '<div class="card__body card__body--flush">' +
          (agencies.length ? '<table class="rtable" style="min-width:820px"><thead><tr><th>' + U.escapeHtml(T.t('INSTITUTION')) + '</th><th>' + U.escapeHtml(T.t('CATEGORY')) + '</th><th>' + U.escapeHtml(T.t('COUNTRY')) + '</th><th>' + U.escapeHtml(T.t('AGREEMENTS')) + '</th><th>' + U.escapeHtml(T.t('STATUS')) + '</th><th></th></tr></thead><tbody>' + agencyRows + '</tbody></table>' : UI.empty({ icon: 'building', title: 'No institutions yet' })) +
        '</div></div>' +

      '<div class="card" style="margin-bottom:14px"><div class="card__head">' +
        '<div><div class="card__title">Faculties and centres</div>' +
        '<div class="card__sub">' + faculties.length + ' records · usage shows agreements and activities currently linked</div></div></div>' +
        '<div class="card__body card__body--flush">' +
          (faculties.length ? '<table class="rtable" style="min-width:760px"><thead><tr><th>' + U.escapeHtml(T.t('CODE')) + '</th><th>' + U.escapeHtml(T.t('NAME')) + '</th><th>' + U.escapeHtml(T.t('CONTACT')) + '</th><th>' + U.escapeHtml(T.t('USAGE')) + '</th><th>' + U.escapeHtml(T.t('STATUS')) + '</th><th></th></tr></thead><tbody>' + facultyRows + '</tbody></table>' : UI.empty({ icon: 'users', title: 'No faculties yet', action: '<button class="btn btn--sm" data-act="new-faculty" type="button">Add faculty</button>' })) +
        '</div></div>' +

      '<div class="card"><div class="card__head"><div><div class="card__title">Controlled vocabulary</div>' +
        '<div class="card__sub">Values are validated on every write, in the browser and on the server.</div></div></div>' +
        '<div class="card__body"><div class="vocab-list">' + vocab + '</div>' +
        '<div class="note note--info" style="margin-top:12px">Adding a new value here requires a schema change in <span class="mono">Config.gs</span> and <span class="mono">10-config.js</span> so both engines stay in sync.</div>' +
        '</div></div>' +
    '</div>';
  };

  /* ------------------------------------------------------------------ AUDIT */
  Views.audit = function (state) {
    const logs = state.data.auditLogs || [];
    const filter = state.auditFilter || { search: '', action: 'ALL' };
    const actions = U.unique(logs.map(l => l.Action)).sort();
    const q = (filter.search || '').toLowerCase();
    const rows = logs.filter(l => (filter.action === 'ALL' || l.Action === filter.action) &&
      (!q || U.contains([l.Action, l.EntityType, l.EntityID, l.UserEmail, l.UserID, l.NewValue, l.PreviousValue].join(' '), q)));

    const table = rows.map(l => {
      const user = D.user(l.UserID, D.contextData(state.session, state.data));
      return '<tr>' +
        '<td class="tiny faint nowrap">' + U.fmtDateTime(l.Timestamp) + '</td>' +
        '<td><div class="dlist__title" style="font-size:12px">' + U.escapeHtml(user ? user.FullName : (l.UserEmail || l.UserID || 'SYSTEM')) + '</div>' +
          '<div class="tiny faint">' + U.escapeHtml(l.UserEmail || '') + '</div></td>' +
        '<td><span class="badge" style="background:var(--surface-3);color:var(--text-2)">' + U.escapeHtml(l.Action) + '</span></td>' +
        '<td class="tiny mono">' + U.escapeHtml(l.EntityType) + '</td>' +
        '<td class="tiny mono faint">' + U.escapeHtml(String(l.EntityID || '').slice(0, 28)) + '</td>' +
        '<td class="tiny faint" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + U.attr(l.NewValue || '') + '">' +
          U.escapeHtml(String(l.NewValue || l.PreviousValue || '').slice(0, 120)) + '</td>' +
      '</tr>';
    }).join('');

    return '<div class="page">' +
      pageHead({
        title: 'Audit Logs',
        sub: 'Append-only record of every authorised mutation. The dashboard receives the most recent events; older history stays in the AuditLogs worksheet.',
        actions: '<button class="btn" data-act="export-audit" type="button">' + C.icon('download', 15) + ' Export CSV</button>'
      }) +
      '<div class="toolbar">' +
        '<div class="toolbar__group toolbar__group--search">' + C.icon('search', 15) +
          '<input class="input" id="audit-search" data-act="audit-search" placeholder="Search action, entity, user…" value="' + U.attr(filter.search) + '">' +
        '</div>' +
        '<div class="toolbar__spacer"></div>' +
        '<select class="select" data-act="audit-action" style="max-width:220px">' +
          '<option value="ALL">All actions</option>' +
          actions.map(a => '<option value="' + U.attr(a) + '"' + (filter.action === a ? ' selected' : '') + '>' + U.escapeHtml(a) + '</option>').join('') +
        '</select>' +
        '<span class="tiny faint">' + rows.length + ' of ' + logs.length + ' events loaded</span>' +
      '</div>' +
      (rows.length ? '<div class="register"><div class="register__scroll"><table class="rtable" style="min-width:980px"><thead><tr>' +
        '<th>' + U.escapeHtml(T.t('WHEN')) + '</th><th>' + U.escapeHtml(T.t('USER')) + '</th><th>' + U.escapeHtml(T.t('ACTION')) + '</th><th>' + U.escapeHtml(T.t('ENTITY')) + '</th><th>' + U.escapeHtml(T.t('ID')) + '</th><th>' + U.escapeHtml(T.t('DETAIL')) + '</th>' +
      '</tr></thead><tbody>' + table + '</tbody></table></div></div>'
        : '<div class="register">' + UI.empty({ icon: 'clock', title: 'No audit events match', text: 'Mutating records from the dashboard will populate this log.' }) + '</div>') +
    '</div>';
  };

  /* small helper used by the audit export */
  Views.auditRows = function (state) {
    return (state.data.auditLogs || []).map(l => ({
      Timestamp: l.Timestamp, User: l.UserEmail || l.UserID, Action: l.Action,
      EntityType: l.EntityType, EntityID: l.EntityID, Previous: l.PreviousValue, New: l.NewValue
    }));
  };

  Forms.faculty = function (facultyID) {
    const state = window.SCCC.Store.state;
    const ctx = D.contextData(state.session, state.data);
    const faculty = facultyID ? (ctx.faculties || []).find(f => f.FacultyID === facultyID) : null;

    const ctl = UI.modal({
      title: faculty ? 'Edit faculty' : 'Add faculty',
      sub: 'Master record used by collaborations, activities and reports.',
      body: '<form id="faculty-form"><div class="form-grid">' +
        UI.field({ name: 'FacultyCode', label: 'Code', value: faculty ? faculty.FacultyCode : '', required: true, placeholder: 'e.g. FRIT' }) +
        UI.field({ name: 'Status', label: 'Status', type: 'select', value: faculty ? faculty.Status : 'ACTIVE',
          options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }] }) +
        UI.field({ name: 'FacultyName', label: 'Faculty name', value: faculty ? faculty.FacultyName : '', required: true, full: true }) +
        UI.field({ name: 'ContactEmail', label: 'Contact email', type: 'email', value: faculty ? faculty.ContactEmail : '', full: true }) +
      '</div><div class="note" style="margin-top:12px">The FacultyID is permanent; renaming or recoding keeps every existing link intact.</div></form>',
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" id="faculty-save" type="button">Save faculty</button>'
    });

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    ctl.el.querySelector('#faculty-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#faculty-form');
      const values = UI.formValues(form);
      const errors = {};
      if (!values.FacultyCode) errors.FacultyCode = 'A code is required.';
      if (!values.FacultyName) errors.FacultyName = 'A name is required.';
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      this.disabled = true;
      try {
        await window.SCCC.Store.saveFaculty(Object.assign({}, values, {
          FacultyID: faculty ? faculty.FacultyID : null
        }));
        ctl.close();
        UI.toast(faculty ? 'Faculty updated' : 'Faculty added', values.FacultyCode);
      } catch (err) {
        this.disabled = false;
        UI.toast('Save failed', err.message, 'error');
      }
    });
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Views = Views;
})();
