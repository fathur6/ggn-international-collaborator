/* ==========================================================================
   73 — Forms & write workflows
   Every form posts through the store, which calls the adapter. Permission and
   validation rules are re-applied by the adapter/server, not by this file.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const D = window.SCCC.Derive;
  const P = window.SCCC.Permissions;
  const UI = window.SCCC.UI;
  const T = window.SCCC.T;
  const Forms = {};

  function store() { return window.SCCC.Store; }

  function opts(map) {
    // Honour the documented order (proposal → decision → delivery) instead of
    // relying on object key order, so the lifecycle reads top-to-bottom.
    return Object.keys(map)
      .sort((a, b) => (Number(map[a].order) || 0) - (Number(map[b].order) || 0))
      .map(k => ({ value: k, label: T.t(map[k].label || map[k]) }));
  }

  function facultyOptions(ctx, includeBlank) {
    const list = (ctx.faculties || []).filter(f => (f.Status || 'ACTIVE') !== 'INACTIVE')
      .map(f => ({ value: f.FacultyID, label: (f.FacultyCode ? f.FacultyCode + ' — ' : '') + f.FacultyName }));
    return (includeBlank ? [{ value: '', label: T.t('Not yet assigned') }] : []).concat(list);
  }

  function picOptions(ctx, filterFaculty) {
    return [{ value: '', label: 'Not yet assigned' }].concat((ctx.users || [])
      .filter(u => ['PIC', 'FACULTY_ADMIN', 'SUPER_ADMIN'].indexOf(u.Role) !== -1 && u.Status !== 'INACTIVE')
      .filter(u => !filterFaculty || !u.FacultyID || u.FacultyID === filterFaculty)
      .map(u => ({ value: u.UserID, label: u.FullName + ' · ' + C.roleLabel(u.Role) })));
  }

  function showError(err) {
    const message = err && err.message ? err.message : 'The action could not be completed.';
    UI.toast('Action failed', message, 'error');
  }

  function submitGuard(btn) {
    btn.disabled = true;
    const original = btn.innerHTML;
    btn.innerHTML = C.icon('refresh', 14) + ' Saving…';
    return function restore() { btn.disabled = false; btn.innerHTML = original; };
  }

  /* ---------------------------------------------------------------- agency */
  Forms.agency = function (agencyID) {
    const state = store().state;
    const ctx = D.contextData(state.session, state.data);
    const agency = agencyID ? (ctx.agencies || []).find(a => a.AgencyID === agencyID) : null;
    const body = '<form id="agency-form" autocomplete="off"><div class="form-grid">' +
      UI.field({ name: 'AgencyName', label: 'Institution name', value: agency ? agency.AgencyName : '', required: true, full: true }) +
      UI.field({ name: 'ShortName', label: 'Abbreviation', value: agency ? agency.ShortName : '', placeholder: 'e.g. ITU' }) +
      UI.field({ name: 'AgencyType', label: 'Category', type: 'select', value: agency ? C.agencyType(agency.AgencyType) : 'UNIVERSITY', options: opts(C.AGENCY_TYPES) }) +
      UI.field({ name: 'Country', label: 'Country', value: agency ? agency.Country : '', required: true }) +
      UI.field({ name: 'City', label: 'City', value: agency ? agency.City : '' }) +
      UI.field({ name: 'Website', label: 'Website', value: agency ? agency.Website : '', placeholder: 'https://' }) +
      UI.field({ name: 'LogoURL', label: 'Logo URL', value: agency ? agency.LogoURL : '', placeholder: 'https://… (optional)' }) +
      UI.field({ name: 'ContactPerson', label: 'Contact person', value: agency ? agency.ContactPerson : '' }) +
      UI.field({ name: 'ContactEmail', label: 'Contact email', type: 'email', value: agency ? agency.ContactEmail : '' }) +
      UI.field({ name: 'Status', label: 'Status', type: 'select', value: agency ? agency.Status : 'ACTIVE', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'ARCHIVED', label: 'Archived' }] }) +
      UI.field({ name: 'Description', label: 'Profile note', type: 'textarea', value: agency ? agency.Description : '', full: true, rows: 3 }) +
    '</div>' +
    '<div class="note" style="margin-top:12px">The AgencyID is permanent. Renaming an institution never breaks its MoUs, activities or historical reports.</div>' +
    '</form>';

    const ctl = UI.modal({
      title: agency ? 'Edit agency' : 'Add agency',
      sub: agency ? 'Update master data. Relationships are preserved.' : 'Register a new partner institution.',
      body: body,
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" id="agency-save" type="button">' + C.icon('check', 14) + ' Save agency</button>'
    });

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    ctl.el.querySelector('#agency-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#agency-form');
      const values = UI.formValues(form);
      const errors = {};
      if (!values.AgencyName) errors.AgencyName = 'Institution name is required.';
      if (!values.Country) errors.Country = 'Country is required.';
      if (values.Website && !U.safeUrl(values.Website)) errors.Website = 'Use a full http(s) URL.';
      if (values.LogoURL && !U.safeUrl(values.LogoURL)) errors.LogoURL = 'Use a full http(s) URL.';
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      const restore = submitGuard(this);
      try {
        await store().saveAgency(Object.assign({}, values, {
          AgencyID: agency ? agency.AgencyID : null,
          Version: agency ? agency.Version : undefined,
          IsDemo: agency ? agency.IsDemo : store().state.source === 'demo'
        }));
        ctl.close();
        UI.toast(agency ? 'Agency updated' : 'Agency created', values.AgencyName);
      } catch (err) { restore(); showError(err); }
    });
  };

  /* --------------------------------------------------------- collaboration */
  Forms.collaboration = function (collabID, options) {
    const state = store().state;
    const ctx = D.contextData(state.session, state.data);
    const collab = collabID ? (ctx.collaborations || []).find(c => c.CollaborationID === collabID) : null;
    const presetAgency = options && options.agencyID ? options.agencyID : '';
    const currentFaculties = collab ? D.collabAssignments(collab.CollaborationID, ctx).map(a => a.FacultyID) : [];
    // A faculty administrator registers an instrument for their own faculty; PPS
    // keeps approval, verification and sharing.
    const selfService = state.session.role === 'FACULTY_ADMIN' && !collab;
    const ownFaculty = selfService ? state.session.facultyID : null;
    const allowedFaculties = selfService ? (ctx.faculties || []).filter(f => f.FacultyID === ownFaculty) : (ctx.faculties || []);

    const facultyChecks = allowedFaculties.map(f =>
      '<label class="check" style="padding:3px 0"><input type="checkbox" name="FacultyIDs" value="' + U.attr(f.FacultyID) + '"' +
      (selfService || currentFaculties.indexOf(f.FacultyID) !== -1 ? ' checked' : '') +
      (selfService ? ' disabled' : '') + '> ' + U.escapeHtml((f.FacultyCode || '') + ' — ' + f.FacultyName) + '</label>').join('');

    const body = '<form id="collab-form" autocomplete="off"><div class="form-grid">' +
      UI.field({ name: 'CollaborationTitle', label: 'Collaboration title', value: collab ? collab.CollaborationTitle : '', required: true, full: true }) +
      UI.field({ name: 'AgencyID', label: 'Agency', type: 'select', required: true, value: collab ? collab.AgencyID : presetAgency,
        options: [{ value: '', label: 'Select an agency…' }].concat(U.sortBy(ctx.agencies || [], a => a.AgencyName, 'asc').map(a => ({ value: a.AgencyID, label: a.AgencyName + (a.Country ? ' · ' + a.Country : '') }))) }) +
      UI.field({ name: 'AgreementType', label: 'Agreement type', type: 'select', value: collab ? collab.AgreementType : 'MOU', options: opts(C.AGREEMENT_TYPES) }) +
      UI.field({ name: 'AgreementStatus', label: 'Agreement status', type: 'select', value: collab ? collab.AgreementStatus : 'DRAFTING',
        options: opts(C.AGREEMENT_STATUS).filter(o => !selfService || ['DRAFTING', 'EXPLORATORY', 'PENDING_SIGNATURE'].indexOf(o.value) !== -1),
        disabled: selfService, hint: selfService ? 'PPS confirms signing and approval.' : '' }) +
      UI.field({ name: 'VerificationStatus', label: 'Verification status', type: 'select', value: collab ? collab.VerificationStatus : 'PENDING_VERIFICATION', options: opts(C.VERIFICATION), disabled: selfService }) +
      UI.field({ name: 'ReferenceNumber', label: 'Reference number', value: collab ? collab.ReferenceNumber : '', placeholder: 'Leave blank if not issued', hint: 'Never invent a reference number.' }) +
      UI.field({ name: 'EngagementDate', label: 'Engagement date', type: 'date', value: collab ? collab.EngagementDate : '' }) +
      UI.field({ name: 'SigningDate', label: 'Signing date', type: 'date', value: collab ? collab.SigningDate : '', disabled: selfService, hint: selfService ? 'Recorded by PPS once signed.' : '' }) +
      UI.field({ name: 'EffectiveDate', label: 'Effective date', type: 'date', value: collab ? collab.EffectiveDate : '', disabled: selfService }) +
      UI.field({ name: 'ExpiryDate', label: 'Expiry date', type: 'date', value: collab ? collab.ExpiryDate : '' }) +
      UI.field({ name: 'Visibility', label: 'Visibility', type: 'select', value: collab ? collab.Visibility : 'INTERNAL',
        options: [{ value: 'INTERNAL', label: 'Internal only' }, { value: 'EXTERNAL', label: 'Shareable with partner agency' }],
        disabled: selfService,
        hint: selfService ? 'PPS decides when a record becomes shareable.' : 'Agency viewers only ever receive records marked shareable.' }) +
      UI.field({ name: 'SourceReference', label: 'Source reference', value: collab ? collab.SourceReference : '', placeholder: 'Report, minute or instrument reference' }) +
      UI.field({ name: 'Objectives', label: 'Objectives and scope', type: 'textarea', value: collab ? collab.Objectives : '', full: true, rows: 4,
        hint: 'Potential areas described here are not implementation activities.' }) +
      '<div class="form-row form-row--full"><label>Participating faculties</label>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:2px;max-height:170px;overflow:auto;border:1px solid var(--border);border-radius:10px;padding:10px">' +
        (facultyChecks || '<span class="tiny faint">No faculties registered</span>') + '</div>' +
        '<span class="form-hint">Multiple faculties share one instrument. The parent MoU is never duplicated.</span>' +
      '</div>' +
    '</div></form>';

    const ctl = UI.modal({
      title: collab ? 'Edit collaboration' : 'New collaboration',
      sub: 'One instrument, many faculties. Unknown values must remain blank.',
      wide: true,
      body: body,
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" id="collab-save" type="button">' + C.icon('check', 14) + ' Save collaboration</button>'
    });

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    ctl.el.querySelector('#collab-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#collab-form');
      const values = UI.formValues(form);
      values.FacultyIDs = Array.from(form.querySelectorAll('input[name=FacultyIDs]:checked')).map(el => el.value);
      const errors = {};
      if (!values.CollaborationTitle) errors.CollaborationTitle = 'A title is required.';
      if (!values.AgencyID) errors.AgencyID = 'Select the partner agency.';
      if (values.SigningDate && values.ExpiryDate && values.ExpiryDate < values.SigningDate) errors.ExpiryDate = 'Expiry cannot precede signing.';
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      const restore = submitGuard(this);
      try {
        await store().saveCollaboration(Object.assign({}, values, {
          CollaborationID: collab ? collab.CollaborationID : null,
          Version: collab ? collab.Version : undefined,
          IsDemo: collab ? collab.IsDemo : store().state.source === 'demo'
        }));
        ctl.close();
        UI.toast(collab ? 'Collaboration updated' : 'Collaboration created', values.CollaborationTitle);
      } catch (err) { restore(); showError(err); }
    });
  };

  /* -------------------------------------------------------------- activity */
  Forms.activity = function (collabID, activityID, options) {
    const state = store().state;
    const ctx = D.contextData(state.session, state.data);
    const activity = activityID ? (ctx.activities || []).find(a => a.ActivityID === activityID) : null;

    // Creating from the global Activities page: pick an authorised collaboration first.
    if (!collabID && !activityID) {
      const options = (ctx.collaborations || []).filter(c => P.canCreateActivity(state.session, c, ctx));
      if (!options.length) {
        UI.toast('Not permitted', 'You have no authorised collaboration to add an activity to.', 'error');
        return;
      }
      const ctl = UI.modal({
        title: 'New activity',
        sub: 'Choose the collaboration this activity belongs to.',
        body: '<div class="form-row"><label for="choose-collab">Collaboration</label>' +
          '<select class="select" id="choose-collab">' + options.map(c => {
            const ag = D.agency(c.AgencyID, ctx);
            return '<option value="' + U.attr(c.CollaborationID) + '">' + U.escapeHtml(c.CollaborationTitle + ' — ' + (ag ? ag.ShortName || ag.AgencyName : '')) + '</option>';
          }).join('') + '</select></div>',
        footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
          '<button class="btn btn--primary" id="choose-continue" type="button">Continue</button>'
      });
      ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
      ctl.el.querySelector('#choose-continue').addEventListener('click', () => {
        const value = ctl.el.querySelector('#choose-collab').value;
        ctl.close();
        setTimeout(() => Forms.activity(value, null), 180);
      });
      return;
    }

    // A proposal may target an instrument the faculty does not otherwise see, so
    // the chooser hands the minimal record in.
    const collab = (ctx.collaborations || []).find(c => c.CollaborationID === (activity ? activity.CollaborationID : collabID)) ||
      (options && options.collab) || null;
    if (!collab) { UI.toast('Unavailable', 'Collaboration not found in your scope.', 'error'); return; }
    const assigned = activity ? D.activityPICs(activity.ActivityID, ctx).map(u => u.UserID) : [];
    const facultyLocked = state.session.role === 'FACULTY_ADMIN';

    const body = '<form id="activity-form" autocomplete="off">' +
      '<div class="note note--info" style="margin-bottom:12px"><div class="note__title">' + C.icon('book', 13) + ' ' + U.escapeHtml(collab.CollaborationTitle) + '</div>' +
      U.escapeHtml((C.AGREEMENT_TYPES[collab.AgreementType] || {}).label + ' · ' + C.statusLabel(collab.AgreementStatus)) + '</div>' +
      (activity ? '' : UI.field({
        name: 'ActivityPreset', label: 'Common activity', type: 'select', value: '', full: true,
        options: [{ value: '', label: 'Choose a common activity (optional)…' }].concat(C.ACTIVITY_PRESETS.map(p => ({ value: p.id, label: p.title }))),
        hint: 'Fills the title and category below. You can edit both afterwards.'
      })) +
      '<div class="form-grid">' +
      UI.field({ name: 'ActivityTitle', label: 'Activity title', value: activity ? activity.ActivityTitle : '', required: true, full: true }) +
      UI.field({ name: 'ActivityClassification', label: 'Classification', type: 'select', value: activity ? activity.ActivityClassification : 'IMPLEMENTATION',
        options: opts(C.ACTIVITY_CLASSIFICATION), hint: 'Only Implementation counts toward delivery KPIs.' }) +
      UI.field({ name: 'ActivityCategory', label: 'Category', type: 'select', value: activity ? activity.ActivityCategory : 'RESEARCH', options: opts(C.ACTIVITY_CATEGORIES) }) +
      UI.field({ name: 'FacultyID', label: 'Faculty', type: 'select', value: activity ? activity.FacultyID : (facultyLocked ? state.session.facultyID : ''),
        options: facultyOptions(ctx, true), disabled: facultyLocked }) +
      UI.field({ name: 'ActivityStatus', label: 'Status', type: 'select', value: activity ? activity.ActivityStatus : 'NOT_STARTED', options: opts(C.ACTIVITY_STATUS) }) +
      UI.field({ name: 'ProgressPercentage', label: 'Progress (%)', type: 'number', value: activity ? activity.ProgressPercentage : '', min: 0, max: 100, hint: 'Leave blank when progress is unknown.' }) +
      UI.field({ name: 'PlannedStartDate', label: 'Planned start', type: 'date', value: activity ? activity.PlannedStartDate : '' }) +
      UI.field({ name: 'TargetCompletionDate', label: 'Target completion', type: 'date', value: activity ? activity.TargetCompletionDate : '' }) +
      UI.field({ name: 'ActualStartDate', label: 'Actual start', type: 'date', value: activity ? activity.ActualStartDate : '' }) +
      UI.field({ name: 'ActualCompletionDate', label: 'Actual completion', type: 'date', value: activity ? activity.ActualCompletionDate : '' }) +
      UI.field({ name: 'Visibility', label: 'Visibility', type: 'select', value: activity ? activity.Visibility : 'INTERNAL',
        options: [{ value: 'INTERNAL', label: 'Internal only' }, { value: 'EXTERNAL', label: 'Shareable with partner agency' }] }) +
      UI.field({ name: 'SourceReference', label: 'Source reference', value: activity ? activity.SourceReference : '', placeholder: 'Report or minute reference' }) +
      UI.field({ name: 'Description', label: 'Description', type: 'textarea', value: activity ? activity.Description : '', full: true, rows: 3 }) +
      '<div class="form-row"><label>Person in charge</label>' +
        '<select class="select" name="PICUserIDs">' + picOptions(ctx, activity ? activity.FacultyID : null).map(o =>
          '<option value="' + U.attr(o.value) + '"' + (assigned.indexOf(o.value) !== -1 ? ' selected' : '') + '>' + U.escapeHtml(o.label) + '</option>').join('') + '</select>' +
        '<span class="form-hint">Activities without a PIC are flagged in the executive dashboard.</span></div>' +
      '</div></form>';

    const ctl = UI.modal({
      title: activity ? 'Update activity' : 'New activity',
      sub: 'Progress, dates and status are stored centrally and recalculated against today’s date.',
      wide: true,
      body: body,
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        (activity && P.canDeleteActivity(state.session, activity, ctx) ? '<button class="btn btn--danger" data-act="delete" type="button">' + U.escapeHtml(T.t('Delete')) + '</button>' : '') +
        '<button class="btn btn--primary" id="activity-save" type="button">' + C.icon('check', 14) + ' Save activity</button>'
    });

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    const presetSelect = ctl.el.querySelector('[name=ActivityPreset]');
    if (presetSelect) presetSelect.addEventListener('change', function () {
      const preset = C.ACTIVITY_PRESETS.find(p => p.id === presetSelect.value);
      if (!preset) return;
      const form = ctl.el.querySelector('#activity-form');
      const title = form.querySelector('[name=ActivityTitle]');
      const category = form.querySelector('[name=ActivityCategory]');
      // The title is institutional data, so it stays in the canonical English
      // wording even when the interface is Turkish.
      if (title) title.value = preset.title;
      if (category) category.value = preset.category;
      if (title) { title.focus(); title.setSelectionRange(title.value.length, title.value.length); }
    });
    const delBtn = ctl.el.querySelector('[data-act=delete]');
    if (delBtn) delBtn.addEventListener('click', async function () {
      const ok = await UI.confirm({
        title: 'Delete activity', danger: true, confirmLabel: 'Delete activity',
        message: 'This removes the activity and its milestones from the register. Reports already submitted remain in the audit history.',
        detail: activity.ActivityTitle
      });
      if (!ok) return;
      try {
        await store().deleteActivity(activity.ActivityID);
        ctl.close();
        UI.toast('Activity deleted', activity.ActivityTitle);
      } catch (err) { showError(err); }
    });

    ctl.el.querySelector('#activity-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#activity-form');
      const values = UI.formValues(form);
      if (values.PICUserIDs) values.PICUserIDs = values.PICUserIDs ? [values.PICUserIDs] : [];
      const errors = {};
      if (!values.ActivityTitle) errors.ActivityTitle = 'A title is required.';
      if (values.PlannedStartDate && values.TargetCompletionDate && values.TargetCompletionDate < values.PlannedStartDate) errors.TargetCompletionDate = 'Target cannot precede the planned start.';
      if (values.ProgressPercentage !== null && (values.ProgressPercentage < 0 || values.ProgressPercentage > 100)) errors.ProgressPercentage = 'Enter a value from 0 to 100.';
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      const restore = submitGuard(this);
      try {
        await store().saveActivity(Object.assign({}, values, {
          ActivityID: activity ? activity.ActivityID : null,
          CollaborationID: collab.CollaborationID,
          Version: activity ? activity.Version : undefined,
          IsDemo: activity ? activity.IsDemo : collab.IsDemo
        }));
        ctl.close();
        UI.toast(activity ? 'Activity updated' : 'Activity created', values.ActivityTitle);
      } catch (err) { restore(); showError(err); }
    });
  };

  /* ------------------------------------------------------------- milestone */
  Forms.milestone = function (activityID, milestoneID) {
    const state = store().state;
    const ctx = D.contextData(state.session, state.data);
    const activity = (ctx.activities || []).find(a => a.ActivityID === activityID);
    if (!activity) { UI.toast('Unavailable', 'Activity not found.', 'error'); return; }
    const ms = milestoneID ? (ctx.milestones || []).find(m => m.MilestoneID === milestoneID) : null;

    const ctl = UI.modal({
      title: ms ? 'Edit milestone' : 'Add milestone',
      sub: activity.ActivityTitle,
      body: '<form id="ms-form"><div class="form-grid">' +
        UI.field({ name: 'MilestoneTitle', label: 'Milestone / deliverable', value: ms ? ms.MilestoneTitle : '', required: true, full: true }) +
        UI.field({ name: 'TargetDate', label: 'Target date', type: 'date', value: ms ? ms.TargetDate : '' }) +
        UI.field({ name: 'ActualDate', label: 'Actual date', type: 'date', value: ms ? ms.ActualDate : '' }) +
        UI.field({ name: 'Weight', label: 'Weight (%)', type: 'number', value: ms ? ms.Weight : 100, min: 0, max: 100 }) +
        UI.field({ name: 'MilestoneStatus', label: 'Status', type: 'select', value: ms ? ms.MilestoneStatus : 'NOT_STARTED', options: opts(C.ACTIVITY_STATUS) }) +
        UI.field({ name: 'Remarks', label: 'Remarks', value: ms ? ms.Remarks : '', full: true }) +
      '</div></form>',
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        (ms ? '<button class="btn btn--danger" data-act="delete" type="button">' + U.escapeHtml(T.t('Delete')) + '</button>' : '') +
        '<button class="btn btn--primary" id="ms-save" type="button">Save milestone</button>'
    });

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    const del = ctl.el.querySelector('[data-act=delete]');
    if (del) del.addEventListener('click', async function () {
      const ok = await UI.confirm({ title: 'Delete milestone', danger: true, confirmLabel: 'Delete', message: 'Remove this milestone from the activity?', detail: ms.MilestoneTitle });
      if (!ok) return;
      try { await store().deleteMilestone(ms.MilestoneID); ctl.close(); UI.toast('Milestone deleted'); } catch (err) { showError(err); }
    });

    ctl.el.querySelector('#ms-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#ms-form');
      const values = UI.formValues(form);
      if (!values.MilestoneTitle) { UI.showErrors(form, { MilestoneTitle: 'A title is required.' }); return; }
      const restore = submitGuard(this);
      try {
        await store().saveMilestone(Object.assign({}, values, {
          MilestoneID: ms ? ms.MilestoneID : null,
          ActivityID: activity.ActivityID
        }));
        ctl.close();
        UI.toast(ms ? 'Milestone updated' : 'Milestone added', values.MilestoneTitle);
      } catch (err) { restore(); showError(err); }
    });
  };

  /* ---------------------------------------------------------------- report */
  Forms.report = function (activityID) {
    const state = store().state;
    const ctx = D.contextData(state.session, state.data);
    const permitted = (ctx.activities || []).filter(a => P.canSubmitReport(state.session, a, ctx));
    if (!permitted.length) { UI.toast('Not permitted', 'No activity in your scope accepts reports.', 'error'); return; }
    const activity = permitted.find(a => a.ActivityID === activityID) || permitted[0];

    const body = '<form id="report-form"><div class="form-grid">' +
      UI.field({ name: 'ActivityID', label: 'Activity', type: 'select', value: activity.ActivityID, required: true, full: true,
        options: permitted.map(a => ({ value: a.ActivityID, label: a.ActivityTitle })) }) +
      UI.field({ name: 'ReportDate', label: 'Reporting date', type: 'date', value: U.today(), required: true }) +
      UI.field({ name: 'ProgressPercentage', label: 'Completion (%)', type: 'number', value: activity.ProgressPercentage === null ? '' : activity.ProgressPercentage, min: 0, max: 100, required: true }) +
      UI.field({ name: 'ProgressDescription', label: 'Progress description', type: 'textarea', value: '', required: true, full: true, rows: 3 }) +
      UI.field({ name: 'Achievements', label: 'Achievements and deliverables', type: 'textarea', value: '', full: true, rows: 2 }) +
      UI.field({ name: 'Challenges', label: 'Challenges or implementation issues', type: 'textarea', value: '', full: true, rows: 2 }) +
      UI.field({ name: 'CorrectiveActions', label: 'Corrective actions', type: 'textarea', value: '', full: true, rows: 2 }) +
      UI.field({ name: 'NextAction', label: 'Next planned action', type: 'textarea', value: '', full: true, rows: 2 }) +
      UI.field({ name: 'RevisedTargetDate', label: 'Revised target date', type: 'date', value: '', hint: 'Only when the target must change; updates the activity target.' }) +
      UI.field({ name: 'EvidenceURL', label: 'Supporting evidence link', value: '', placeholder: 'https://drive.google.com/…', hint: 'Drive permissions are checked separately in production.' }) +
      UI.field({ name: 'Visibility', label: 'Visibility', type: 'select', value: 'INTERNAL',
        options: [{ value: 'INTERNAL', label: 'Internal only' }, { value: 'EXTERNAL', label: 'Shareable with partner agency' }],
        hint: 'Internal reports are never returned to external accounts.' }) +
      '</div>' +
      '<div class="note note--info" style="margin-top:12px"><div class="note__title">' + C.icon('file', 13) + ' Append-only history</div>' +
      'Submitting a report adds a new historical record. Previous submissions are preserved and the reporting user and timestamp are recorded automatically.</div></form>';

    const ctl = UI.modal({
      title: 'Submit progress report',
      sub: activity.ActivityTitle,
      wide: true,
      body: body,
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" id="report-save" type="button">' + C.icon('check', 14) + ' Submit report</button>'
    });

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    const select = ctl.el.querySelector('[name=ActivityID]');
    const progress = ctl.el.querySelector('[name=ProgressPercentage]');
    select.addEventListener('change', () => {
      const chosen = permitted.find(a => a.ActivityID === select.value);
      if (chosen && chosen.ProgressPercentage !== null) progress.value = chosen.ProgressPercentage;
    });

    ctl.el.querySelector('#report-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#report-form');
      const values = UI.formValues(form);
      const errors = {};
      if (!values.ReportDate) errors.ReportDate = 'Reporting date is required.';
      if (values.ProgressPercentage === null) errors.ProgressPercentage = 'Completion percentage is required.';
      if (!values.ProgressDescription) errors.ProgressDescription = 'Describe the progress achieved.';
      if (values.EvidenceURL && !U.safeUrl(values.EvidenceURL)) errors.EvidenceURL = 'Use a full http(s) URL.';
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      const restore = submitGuard(this);
      try {
        await store().submitReport(values);
        ctl.close();
        UI.toast('Report submitted', 'Progress and timeline updated.');
      } catch (err) { restore(); showError(err); }
    });
  };

  /* ------------------------------------------------------------------ user */
  Forms.user = function (userID) {
    const state = store().state;
    const ctx = D.contextData(state.session, state.data);
    const user = userID ? (ctx.users || []).find(u => u.UserID === userID) : null;
    const body = '<form id="user-form"><div class="form-grid">' +
      UI.field({ name: 'FullName', label: 'Full name', value: user ? user.FullName : '', required: true }) +
      UI.field({ name: 'Email', label: 'Email (also the user ID)', type: 'email', value: user ? user.Email : '', required: true, disabled: !!user,
        hint: user ? 'Email is the user ID and cannot be changed. Deactivate this account and register a new one instead.' : 'Must match the verified Google account. This email becomes the user ID.' }) +
      UI.field({ id: 'user-role', name: 'Role', label: 'Role', type: 'select', value: user ? user.Role : 'PIC',
        options: Object.keys(C.ROLES).map(r => ({ value: r, label: C.roleLabel(r) })) }) +
      UI.field({ name: 'Status', label: 'Status', type: 'select', value: user ? user.Status : 'ACTIVE',
        options: [{ value: 'ACTIVE', label: T.t('Active') }, { value: 'INACTIVE', label: T.t('Inactive') }] }) +
      UI.field({ id: 'user-faculty', name: 'FacultyID', label: 'Faculty (faculty admin / PIC)', type: 'select', value: user ? user.FacultyID : '', options: facultyOptions(ctx, true) }) +
      UI.field({ id: 'user-agency', name: 'AgencyID', label: 'Agency (external agency only)', type: 'select', value: user ? user.AgencyID : '',
        options: [{ value: '', label: T.t('Not an external account') }].concat((ctx.agencies || []).map(a => ({ value: a.AgencyID, label: a.AgencyName }))) }) +
      '</div><div id="user-scope-note"></div>' +
      '<div class="note note--warn" style="margin-top:12px">' + C.icon('shield', 13) +
      ' ' + U.escapeHtml(T.t('Registering an email here does not authenticate the person. The live deployment resolves identity from the verified Google session and denies unknown accounts by default.')) + '</div></form>';

    const ctl = UI.modal({
      title: T.t(user ? 'Edit user' : 'Add user'),
      sub: T.t('Authorisation registry entry'),
      body: body,
      footer: '<button class="btn" data-act="cancel" type="button">' + U.escapeHtml(T.t('Cancel')) + '</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" id="user-save" type="button">' + U.escapeHtml(T.t('Save user')) + '</button>'
    });

    /* --------------------------------------------------- role/scope failsafe
       Faculty and agency scope are only meaningful for their own roles. The
       form keeps both controls visible so the mismatch is explained rather than
       silently ignored, and it refuses to save a scope the role would discard. */
    const roleSel = ctl.el.querySelector('#user-role');
    const facultySel = ctl.el.querySelector('#user-faculty');
    const agencySel = ctl.el.querySelector('#user-agency');
    const scopeNote = ctl.el.querySelector('#user-scope-note');

    function agencyName() {
      const option = agencySel.options[agencySel.selectedIndex];
      return option && option.value ? option.textContent : '';
    }

    function syncScope() {
      const role = roleSel.value;
      const external = role === 'AGENCY_VIEWER';
      const facultyRole = role === 'FACULTY_ADMIN' || role === 'PIC';

      facultySel.disabled = !facultyRole;
      if (!facultyRole) facultySel.value = '';

      if (!external && agencySel.value) {
        scopeNote.innerHTML = '<div class="note note--warn" style="margin-top:12px"><div class="note__title">' +
          C.icon('alertCircle', 13) + ' Agency scope needs the External agency role</div>' +
          'This account is saved as ' + U.escapeHtml(C.roleLabel(role)) + ', so the agency would be ignored. ' +
          '<button type="button" class="link-btn" id="user-fix-role">Change role to External agency</button> ' +
          'or set the agency back to “Not an external account”.</div>';
        const fix = ctl.el.querySelector('#user-fix-role');
        if (fix) fix.addEventListener('click', () => {
          roleSel.value = 'AGENCY_VIEWER';
          syncScope();
        });
      } else {
        scopeNote.innerHTML = '';
      }
    }

    roleSel.addEventListener('change', syncScope);
    agencySel.addEventListener('change', syncScope);
    syncScope();

    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    ctl.el.querySelector('#user-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#user-form');
      const values = UI.formValues(form);
      const errors = {};
      if (!values.FullName) errors.FullName = 'Full name is required.';
      if (!values.Email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.Email)) errors.Email = 'Enter a valid email address.';
      if (values.Role === 'FACULTY_ADMIN' && !values.FacultyID) errors.FacultyID = 'Faculty administrators require a faculty.';
      if (values.Role === 'AGENCY_VIEWER' && !values.AgencyID) errors.AgencyID = 'External agency accounts require an agency.';
      if (values.AgencyID && values.Role !== 'AGENCY_VIEWER') {
        errors.AgencyID = 'Change the role to External agency to scope this account to ' + agencyName() + ', or clear the agency.';
      }
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      const restore = submitGuard(this);
      try {
        await store().saveUser(Object.assign({}, values, { UserID: user ? user.UserID : null }));
        ctl.close();
        UI.toast(user ? 'User updated' : 'User added', values.FullName);
      } catch (err) { restore(); showError(err); }
    });
  };

  /* -------------------------------------------------------------- document */
  Forms.document = function (collabID) {
    const state = store().state;
    const ctl = UI.modal({
      title: 'Add document link',
      sub: 'Register a Drive file or external link',
      body: '<form id="doc-form"><div class="form-grid">' +
        UI.field({ name: 'DocumentTitle', label: 'Document title', required: true, full: true }) +
        UI.field({ name: 'DocumentCategory', label: 'Category', type: 'select', value: 'AGREEMENT', options: opts(C.DOCUMENT_CATEGORIES) }) +
        UI.field({ name: 'Visibility', label: 'Visibility', type: 'select', value: 'INTERNAL',
          options: [{ value: 'INTERNAL', label: 'Internal only' }, { value: 'EXTERNAL', label: 'Shareable with partner agency' }] }) +
        UI.field({ name: 'DocumentURL', label: 'Document URL', placeholder: 'https://drive.google.com/…', required: true, full: true }) +
        UI.field({ name: 'DocumentID', label: 'Drive file ID (optional)', value: '', full: true, hint: 'Optional: used for server-side permission checks.' }) +
      '</div></form>',
      footer: '<button class="btn" data-act="cancel" type="button">Cancel</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" id="doc-save" type="button">Save link</button>'
    });
    ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
    ctl.el.querySelector('#doc-save').addEventListener('click', async function () {
      const form = ctl.el.querySelector('#doc-form');
      const values = UI.formValues(form);
      const errors = {};
      if (!values.DocumentTitle) errors.DocumentTitle = 'A title is required.';
      if (!U.safeUrl(values.DocumentURL)) errors.DocumentURL = 'Use a full http(s) URL.';
      if (Object.keys(errors).length) { UI.showErrors(form, errors); return; }
      const restore = submitGuard(this);
      try {
        await store().saveDocument(Object.assign({}, values, { EntityType: 'COLLABORATION', EntityID: collabID }));
        ctl.close();
        UI.toast('Document linked', values.DocumentTitle);
      } catch (err) { restore(); showError(err); }
    });
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Forms = Forms;
})();
