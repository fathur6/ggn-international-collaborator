/* ==========================================================================
   72 — View: collaboration detail
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const D = window.SCCC.Derive;
  const P = window.SCCC.Permissions;
  const UI = window.SCCC.UI;
  const Charts = window.SCCC.Charts;
  const Kit = window.SCCC.Kit;
  const Views = window.SCCC.Views;

  function store() { return window.SCCC.Store; }

  Views.detail = function (state, collabID, tab, query) {
    const ctx = D.contextData(state.session, state.data);
    const collab = (ctx.collaborations || []).find(c => c.CollaborationID === collabID);
    if (!collab) {
      return '<div class="page">' + UI.empty({
        icon: 'alertCircle', title: 'Collaboration not available',
        text: 'This record is outside your access scope or no longer exists.',
        action: '<button class="btn" data-act="goto-register" type="button">Back to register</button>'
      }) + '</div>';
    }

    const agency = D.agency(collab.AgencyID, ctx);
    const settings = D.settings(state.data);
    const health = D.health(collab, ctx, settings);
    const activities = D.collabActivities(collab.CollaborationID, ctx);
    const implementation = activities.filter(D.isImplementation);
    const engagements = activities.filter(a => a.ActivityClassification === 'ENGAGEMENT');
    const potential = activities.filter(D.isPotential);
    const faculties = D.collabFaculties(collab.CollaborationID, ctx);
    const pics = D.collabPICs(collab.CollaborationID, ctx);
    const reports = (ctx.reports || []).filter(r => activities.some(a => a.ActivityID === r.ActivityID))
      .sort((a, b) => (U.parseDate(b.ReportDate) || 0) - (U.parseDate(a.ReportDate) || 0));
    const documents = (ctx.documents || []).filter(d => d.EntityType === 'COLLABORATION' && d.EntityID === collab.CollaborationID);
    const activeTab = tab || 'overview';
    const canEditCollab = P.canEditCollaboration(state.session, collab);
    const canCreateActivity = P.canCreateActivity(state.session, collab, ctx);
    const canVerify = P.canVerify(state.session, collab);
    const isAgency = state.session.role === 'AGENCY_VIEWER';

    const tabs = [
      ['overview', 'Overview', null],
      ['activities', 'Activities', activities.length],
      ['timeline', 'Timeline', null],
      ['documents', 'Documents', documents.length],
      ['reports', 'Reporting history', reports.length]
    ];

    const header = '<div class="detail-head">' +
      UI.agencyLogo(agency, 'lg') +
      '<div class="detail-head__main">' +
        '<div class="detail-head__eyebrow">' + UI.typeBadge(collab.AgreementType) +
          (collab.ReferenceNumber ? '<span class="mono">' + U.escapeHtml(collab.ReferenceNumber) + '</span>' : '<span class="faint">Reference pending</span>') +
          '<span class="detail-head__typefull">· ' + U.escapeHtml((C.AGREEMENT_TYPES[collab.AgreementType] || {}).full || '') + '</span>' +
        '</div>' +
        '<h1 class="detail-head__title">' + U.escapeHtml(collab.CollaborationTitle) + '</h1>' +
        '<div class="detail-head__meta">' + UI.badge(collab.AgreementStatus) + UI.verificationChip(collab.VerificationStatus) +
          (agency ? '<span class="tiny muted">' + U.escapeHtml([agency.Country, agency.City].filter(Boolean).join(', ')) + '</span>' : '') +
          (collab.Visibility === 'EXTERNAL' ? '<span class="badge" style="background:var(--st-completed-bg);color:var(--st-completed)">External shareable</span>' : '<span class="badge" style="background:var(--surface-3);color:var(--muted)">Internal only</span>') +
          UI.demoChip(collab) +
        '</div>' +
      '</div>' +
      '<div class="detail-head__side">' +
        '<div class="metric-mini"><span class="metric-mini__label">Progress</span><span class="metric-mini__value">' +
          (D.collabProgress(collab.CollaborationID, ctx) === null ? '—' : D.collabProgress(collab.CollaborationID, ctx) + '<small>%</small>') + '</span></div>' +
        '<div class="metric-mini"><span class="metric-mini__label">Activities</span><span class="metric-mini__value">' + activities.length + '</span></div>' +
        '<div class="metric-mini"><span class="metric-mini__label">Faculties</span><span class="metric-mini__value">' + faculties.length + '</span></div>' +
        '<div class="metric-mini"><span class="metric-mini__label">Health</span><span class="metric-mini__value">' + Kit.healthInline(health) + '</span></div>' +
      '</div>' +
    '</div>' +
    '<div class="row row--wrap" style="margin-top:12px;gap:6px">' +
      '<button class="btn btn--sm" data-act="goto-register" type="button">' + C.icon('arrowLeft', 13) + ' Register</button>' +
      '<button class="btn btn--sm" data-act="print" type="button">' + C.icon('printer', 13) + ' Print</button>' +
      (P.has(state.session, 'export.data') ? '<button class="btn btn--sm" data-act="export-detail" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + C.icon('download', 13) + ' CSV</button>' : '') +
      (canEditCollab ? '<button class="btn btn--sm" data-act="edit-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + C.icon('edit', 13) + ' Edit collaboration</button>' : '') +
      (canVerify && collab.VerificationStatus === 'PENDING_VERIFICATION' ? '<button class="btn btn--sm btn--primary" data-act="verify-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + C.icon('shield', 13) + ' Mark verified</button>' : '') +
      (canCreateActivity ? '<button class="btn btn--sm" data-act="new-activity" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + C.icon('plus', 13) + ' Add activity</button>' : '') +
    '</div>';

    const tabBar = '<div class="tabs" role="tablist">' + tabs.map(([id, label, count]) =>
      '<button class="tab' + (activeTab === id ? ' is-active' : '') + '" data-act="detail-tab" data-tab="' + id + '" data-id="' + U.attr(collab.CollaborationID) + '" type="button" role="tab">' +
      U.escapeHtml(label) + (count ? '<span class="tab__count">' + count + '</span>' : '') + '</button>').join('') + '</div>';

    let content = '';
    if (activeTab === 'activities') content = activitiesTab(state, collab, ctx, activities, implementation, engagements, potential);
    else if (activeTab === 'timeline') content = timelineTab(state, collab, ctx, activities);
    else if (activeTab === 'documents') content = documentsTab(state, collab, ctx, documents);
    else if (activeTab === 'reports') content = reportsTab(state, collab, ctx, activities, reports, query);
    else content = overviewTab(state, collab, ctx, agency, health, faculties, pics, activities, reports);

    const side = sidePanel(state, collab, ctx, health, faculties, pics);

    return '<div class="page">' +
      (state.source === 'demo' && collab.IsDemo ? '<div class="demo-banner">' + C.icon('info', 15) + '<span><strong>Fictional demonstration record.</strong> This collaboration exists only in your browser.</span></div>' : '') +
      header + tabBar +
      (activeTab === 'timeline' ? content : '<div class="detail-grid">' + content + side + '</div>') +
    '</div>';
  };

  /* ------------------------------------------------------------- overview */
  function overviewTab(state, collab, ctx, agency, health, faculties, pics, activities, reports) {
    const implementation = activities.filter(D.isImplementation);
    const latest = reports.slice(0, 4);
    const expiry = collab.ExpiryDate ? U.fmtDate(collab.ExpiryDate) : null;
    const days = govDays(collab.ExpiryDate);

    return '<div class="stack">' +
      '<div class="card"><div class="card__head"><div class="card__title">Collaboration instrument</div></div>' +
        '<div class="card__body"><div class="meta-grid">' +
        UI.meta('Reference number', collab.ReferenceNumber || null, { emptyText: 'Pending verification' }) +
        UI.meta('Agreement type', (C.AGREEMENT_TYPES[collab.AgreementType] || {}).full || null) +
        UI.meta('Agreement status', C.statusLabel(collab.AgreementStatus)) +
        UI.meta('Verification', C.statusLabel(collab.VerificationStatus)) +
        UI.meta('Engagement date', collab.EngagementDate ? U.fmtDate(collab.EngagementDate, { long: true }) : null, { emptyText: 'Not recorded' }) +
        UI.meta('Signing date', collab.SigningDate ? U.fmtDate(collab.SigningDate, { long: true }) : null, { emptyText: 'Not yet recorded' }) +
        UI.meta('Effective date', collab.EffectiveDate ? U.fmtDate(collab.EffectiveDate, { long: true }) : null, { emptyText: 'Not yet recorded' }) +
        UI.meta('Expiry date', expiry, { emptyText: 'Not yet recorded' }) +
        UI.meta('Agency', agency ? agency.AgencyName : null) +
        UI.meta('Country / category', agency ? [agency.Country, (C.AGENCY_TYPES[C.agencyType(agency.AgencyType)] || {}).label].filter(Boolean).join(' · ') : null) +
        UI.meta('Source reference', collab.SourceReference, { emptyText: 'No source recorded' }) +
        UI.meta('Last updated', collab.UpdatedAt ? U.fmtDateTime(collab.UpdatedAt) : null) +
      '</div>' +
      (days !== null && days >= 0 && days <= 180 ? '<div class="note note--warn" style="margin-top:14px"><div class="note__title">' + C.icon('alertCircle', 13) + ' Expiring in ' + days + ' days</div>Renewal planning should start before ' + U.fmtDate(collab.ExpiryDate) + '.</div>' : '') +
      (collab.VerificationStatus !== 'VERIFIED' ? '<div class="note note--info" style="margin-top:12px"><div class="note__title">' + C.icon('shield', 13) + ' Verification pending</div>The instrument was reported by the delegation but has not been checked against the signed document. Counts of “verified” agreements exclude this record until PPS confirms it.</div>' : '') +
      '</div></div>' +

      '<div class="card"><div class="card__head"><div class="card__title">Objectives and scope</div></div>' +
        '<div class="card__body"><p style="font-size:12.5px;line-height:1.65;color:var(--text-2)">' + U.escapeHtml(collab.Objectives || 'No objectives recorded.') + '</p>' +
        '<div class="note" style="margin-top:12px">Potential areas listed in source documents are not treated as approved implementation activities. Only activities classified as <strong>Implementation</strong> count toward delivery KPIs.</div>' +
        '</div></div>' +

      '<div class="card"><div class="card__head"><div><div class="card__title">Participating faculties and PICs</div>' +
        '<div class="card__sub">' + faculties.length + ' faculty(ies) · ' + pics.length + ' person(s) in charge</div></div></div>' +
        '<div class="card__body">' +
          (faculties.length ? '<div class="dlist">' + faculties.map(f => {
            const facultyPics = pics.filter(p => p.FacultyID === f.FacultyID);
            return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml(f.FacultyName) + '</div>' +
              '<div class="dlist__sub">' + U.escapeHtml(f.FacultyCode || '') + '</div></div>' +
              '<div class="dlist__side">' + (facultyPics.length ? facultyPics.map(p => UI.avatar(p.FullName, { size: 'sm' })).join('') : '<span class="pic-cell__warn">' + C.icon('alertCircle', 12) + ' No PIC assigned</span>') + '</div></div>';
          }).join('') + '</div>' : '<div class="note note--warn"><div class="note__title">' + C.icon('alert', 13) + ' No faculty assigned</div>Assign a participating faculty so the collaboration appears in faculty-scoped views.</div>') +
          (implementation.length === 0 ? '<div class="note note--warn" style="margin-top:12px"><div class="note__title">' + C.icon('alert', 13) + ' No approved implementation activity</div>This agreement has no implementation activity, so delivery cannot be measured. Reported engagements are listed separately and are not counted as implementation.</div>' : '') +
        '</div></div>' +

      '<div class="card"><div class="card__head"><div class="card__title">Latest activity updates</div>' +
        '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="detail-tab" data-tab="reports" data-id="' + U.attr(collab.CollaborationID) + '" type="button">All reports ' + C.icon('chevronRight', 12) + '</button></div></div>' +
        '<div class="card__body" style="padding:4px 16px 10px">' +
          (latest.length ? '<div class="timeline-list">' + latest.map(r => {
            const act = activities.find(a => a.ActivityID === r.ActivityID);
            const user = D.user(r.ReportedBy, ctx);
            return '<div class="tl-item"><div class="tl-item__dot" data-status="COMPLETED">' + C.icon('file', 12) + '</div>' +
              '<div class="tl-item__body"><div class="tl-item__title">' + U.escapeHtml(act ? act.ActivityTitle : 'Activity removed') + '</div>' +
              '<div class="tl-item__meta"><span>' + U.fmtDate(r.ReportDate) + '</span><span>·</span><span>' + U.escapeHtml(user ? user.FullName : 'Unknown user') + '</span>' +
              '<span>·</span><span>' + (r.ProgressPercentage === null ? '—' : r.ProgressPercentage + '%') + '</span>' +
              (r.Visibility === 'INTERNAL' ? '<span class="badge" style="background:var(--surface-3)">Internal</span>' : '') + '</div>' +
              '<div class="tl-item__text">' + U.escapeHtml(r.ProgressDescription || r.Achievements || '') + '</div></div></div>';
          }).join('') + '</div>' : UI.empty({ icon: 'file', title: 'No progress reports yet', text: 'Reports submitted by faculties or PICs will appear here with full history.' })) +
        '</div></div>' +
    '</div>';
  }

  function govDays(date) {
    if (!date) return null;
    return U.dayDiff(date, new Date());
  }

  /* ------------------------------------------------------------ side panel */
  function sidePanel(state, collab, ctx, health, faculties, pics) {
    const factors = health.factors.map(f => {
      const score = f.score === null ? 0 : f.score;
      return '<div class="factor"><div class="factor__top"><span class="factor__name">' + U.escapeHtml(f.label) + '</span>' +
        '<span class="factor__score">' + (f.score === null ? 'n/a' : f.score + ' / 100') + ' · w' + f.weight + '</span></div>' +
        '<div class="factor__bar"><div class="factor__fill" data-tone="' + U.attr(f.tone) + '" style="width:' + score + '%"></div></div>' +
        '<div class="factor-why">' + U.escapeHtml(f.why) + '</div></div>';
    }).join('');

    const color = health.classification === 'HEALTHY' ? '#157f4a' : health.classification === 'ATTENTION' ? '#b45309'
      : health.classification === 'CRITICAL' ? '#b42318' : 'var(--faint)';

    return '<div class="stack">' +
      '<div class="card"><div class="card__head"><div class="card__title">Collaboration health</div></div>' +
        '<div class="card__body" style="display:grid;gap:12px">' +
          '<div class="health-ring">' + Charts.ring(health.score, { size: 68, color: color, label: 'Health score' }) +
            '<div class="health-ring__meta">' + Kit.healthInline(health) +
              '<div class="factor-why" style="margin-top:4px">' + U.escapeHtml(health.reason) + '</div></div></div>' +
          '<hr class="hr" style="margin:2px 0">' +
          '<div class="factor-list">' + factors + '</div>' +
          '<div class="note" style="margin-top:2px">Weights and thresholds are configurable in Settings. Scores with missing inputs are excluded and renormalised, never assumed to be zero.</div>' +
        '</div></div>' +

      '<div class="card"><div class="card__head"><div class="card__title">Delivery snapshot</div></div>' +
        '<div class="card__body"><div class="meta-grid" style="grid-template-columns:1fr 1fr">' +
          UI.meta('Implementation', String(health.implementationCount)) +
          UI.meta('Reported engagements', String((ctx.activities || []).filter(a => a.CollaborationID === collab.CollaborationID && a.ActivityClassification === 'ENGAGEMENT').length)) +
          UI.meta('Completed', String(health.completedCount)) +
          UI.meta('Overdue', String(health.overdueCount)) +
          UI.meta('Latest report', health.latestReportDate ? U.fmtDate(health.latestReportDate) : null, { emptyText: 'None' }) +
          UI.meta('Report age', health.reportAgeDays === null ? null : health.reportAgeDays + ' days', { emptyText: 'No report' }) +
        '</div>' +
        (health.daysToExpiry !== null ? '<div class="note ' + (health.daysToExpiry < 0 ? 'note--danger' : health.daysToExpiry < 180 ? 'note--warn' : 'note--ok') + '" style="margin-top:12px">' +
          (health.daysToExpiry < 0 ? 'Agreement expired ' + Math.abs(health.daysToExpiry) + ' days ago.' : 'Agreement valid for another ' + health.daysToExpiry + ' days.') + '</div>' : '') +
        '</div></div>' +

      '<div class="card"><div class="card__head"><div class="card__title">People</div></div>' +
        '<div class="card__body" style="display:grid;gap:9px">' +
          (pics.length ? pics.map(p => {
            const fac = D.faculty(p.FacultyID, ctx);
            return '<div class="row" style="gap:8px">' + UI.avatar(p.FullName, { size: 'sm' }) +
              '<div style="min-width:0"><div class="tiny" style="font-weight:580">' + U.escapeHtml(p.FullName) + '</div>' +
              '<div class="tiny faint">' + U.escapeHtml(fac ? fac.FacultyCode : C.roleLabel(p.Role)) + '</div></div></div>';
          }).join('') : '<div class="note note--warn">No PIC assigned to this collaboration.</div>') +
        '</div></div>' +
    '</div>';
  }

  /* ------------------------------------------------------------- activities */
  function activitiesTab(state, collab, ctx, activities, implementation, engagements, potential) {
    const groups = [
      ['Approved implementation activities', implementation, 'Implementation activities are counted in delivery KPIs.'],
      ['Reported institutional engagements', engagements, 'Historical engagements reported in source documents. Not counted as approved implementation.'],
      ['Potential collaboration areas', potential, 'Stated as potential areas only; excluded from delivery metrics.']
    ];

    const actTable = (list) => '<div class="dlist">' + list.map(act => {
      const status = D.effectiveStatus(act);
      const faculty = D.faculty(act.FacultyID, ctx);
      const pics = D.activityPICs(act.ActivityID, ctx);
      const milestones = (ctx.milestones || []).filter(m => m.ActivityID === act.ActivityID);
      const canEdit = P.canEditActivity(state.session, act, ctx);
      const canReport = P.canSubmitReport(state.session, act, ctx);
      const canManageMilestones = canEdit && P.has(state.session, 'milestone.manage');
      const report = D.latestReport(act.ActivityID, ctx.reports);
      return '<div class="dlist__row" id="act-' + U.attr(act.ActivityID) + '" style="display:block;padding:12px 0">' +
        '<div class="row" style="align-items:flex-start;gap:10px">' +
          '<div class="dlist__main"><div class="dlist__title" style="white-space:normal;font-size:12.5px">' + U.escapeHtml(act.ActivityTitle) + '</div>' +
          '<div class="row row--wrap" style="gap:5px;margin-top:4px">' + UI.badge(status) + UI.classificationChip(act.ActivityClassification) +
            (faculty ? '<span class="badge" style="background:var(--surface-3);color:var(--text-2)">' + U.escapeHtml(faculty.FacultyCode) + '</span>' : '<span class="pic-cell__warn">' + C.icon('alertCircle', 12) + ' No faculty</span>') +
            UI.demoChip(act) + '</div>' +
            (act.Description ? '<div class="factor-why" style="margin-top:5px">' + U.escapeHtml(act.Description) + '</div>' : '') +
          '</div>' +
          '<div class="dlist__side" style="flex-direction:column;align-items:flex-end;gap:4px">' +
            UI.progress(U.pct(act.ProgressPercentage), status) +
            '<span class="tiny faint">' + (act.TargetCompletionDate ? 'Target ' + U.fmtDate(act.TargetCompletionDate) : 'Not yet scheduled') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="row row--wrap" style="margin-top:8px;gap:6px">' +
          '<span class="tiny faint">' + (pics.length ? 'PIC: ' + U.escapeHtml(pics.map(p => p.FullName).join(', ')) : 'PIC not assigned') + '</span>' +
          '<span class="tiny faint">·</span><span class="tiny faint">' + (report ? 'Last report ' + U.fmtDate(report.ReportDate) : 'No report') + '</span>' +
          '<span class="spacer"></span>' +
          (canEdit ? '<button class="link-btn" data-act="edit-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Update</button>' : '') +
          (canManageMilestones ? '<button class="link-btn link-btn--muted" data-act="new-milestone" data-id="' + U.attr(act.ActivityID) + '" type="button">+ Milestone</button>' : '') +
          (canReport ? '<button class="link-btn" data-act="report-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Submit report</button>' : '') +
        '</div>' +
        (milestones.length ? '<div class="row row--wrap" style="margin-top:8px;gap:6px">' + milestones.map(m =>
          '<span class="badge" data-status="' + U.attr(m.MilestoneStatus) + '" title="' + U.attr((m.TargetDate ? 'Target ' + U.fmtDate(m.TargetDate) : 'No target') + (m.Remarks ? ' · ' + m.Remarks : '')) + '">' +
          C.icon('flag', 10) + ' ' + U.escapeHtml(m.MilestoneTitle) + ' · ' + U.escapeHtml(m.ActualDate ? U.fmtShort(m.ActualDate) : (m.TargetDate ? U.fmtShort(m.TargetDate) : 'TBC')) +
          (canManageMilestones ? ' <button class="link-btn" type="button" data-act="edit-milestone" data-activity="' + U.attr(act.ActivityID) +
            '" data-id="' + U.attr(m.MilestoneID) + '" aria-label="' + U.attr('Edit milestone: ' + m.MilestoneTitle) + '">' + U.escapeHtml(T.t('Edit')) + '</button>' : '') +
          '</span>').join('') + '</div>' : '') +
      '</div>';
    }).join('') + '</div>';

    return '<div class="stack">' + groups.map(([title, list, note]) => list.length ?
      '<div class="card"><div class="card__head"><div><div class="card__title">' + U.escapeHtml(title) + '</div>' +
      '<div class="card__sub">' + U.escapeHtml(note) + '</div></div><div class="card__actions"><span class="badge">' + list.length + '</span></div></div>' +
      '<div class="card__body" style="padding:4px 16px 10px">' + actTable(list) + '</div></div>' : '').join('') +
      (!activities.length ? '<div class="card">' + UI.empty({ icon: 'activity', title: 'No activities recorded', text: 'Add an approved implementation activity, or record a reported institutional engagement.' }) + '</div>' : '') +
    '</div>';
  }

  /* --------------------------------------------------------------- timeline */
  function timelineTab(state, collab, ctx, activities) {
    const win = Kit.timelineWindow(ctx);
    const items = activities.map(act => ({
      type: 'activity', activity: act, ctx: ctx,
      milestones: (ctx.milestones || []).filter(m => m.ActivityID === act.ActivityID)
    }));
    const milestones = (ctx.milestones || []).filter(m => activities.some(a => a.ActivityID === m.ActivityID))
      .sort((a, b) => (U.parseDate(a.TargetDate) || 0) - (U.parseDate(b.TargetDate) || 0));

    return '<div class="stack">' +
      '<div class="card"><div class="card__head"><div class="card__title">Schedule</div>' +
        '<div class="card__actions"><span class="tiny faint">Today ' + U.fmtDate(new Date()) + '</span></div></div>' +
        '<div class="card__body" style="padding:10px 0 0">' +
          (items.length ? Kit.ganttMarkup(items, { start: win.start, end: win.end, ctx: ctx, labelWidth: 300 }) : UI.empty({ icon: 'gantt', title: 'No schedulable activities', text: 'Activities without planned dates cannot be plotted.' })) +
        '</div></div>' +
      '<div class="card"><div class="card__head"><div class="card__title">Milestones and deliverables</div><span class="badge" style="margin-left:auto">' + milestones.length + '</span></div>' +
        '<div class="card__body">' + (milestones.length ? '<div class="dlist">' + milestones.map(m => {
          const act = activities.find(a => a.ActivityID === m.ActivityID);
          const overdue = U.parseDate(m.TargetDate) < new Date() && m.MilestoneStatus !== 'COMPLETED';
          return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml(m.MilestoneTitle) + '</div>' +
            '<div class="dlist__sub">' + U.escapeHtml(act ? act.ActivityTitle : '') + ' · weight ' + (m.Weight || 0) + '%' + (m.Remarks ? ' · ' + m.Remarks : '') + '</div></div>' +
            '<div class="dlist__side"><span class="tiny ' + (overdue ? 'mono' : '') + '" style="color:' + (overdue ? 'var(--st-overdue)' : 'var(--muted)') + '">' +
            (m.ActualDate ? U.fmtDate(m.ActualDate) : m.TargetDate ? 'target ' + U.fmtDate(m.TargetDate) : 'Not yet scheduled') + '</span>' +
            UI.badge(overdue ? 'OVERDUE' : m.MilestoneStatus) + '</div></div>';
        }).join('') + '</div>' : UI.empty({ icon: 'flag', title: 'No milestones recorded', text: 'Milestones can be added from the Activities tab.' })) + '</div></div>' +
    '</div>';
  }

  /* -------------------------------------------------------------- documents */
  function documentsTab(state, collab, ctx, documents) {
    const canManage = P.has(state.session, 'document.manage');
    return '<div class="stack">' +
      '<div class="card"><div class="card__head"><div><div class="card__title">Supporting documents</div>' +
        '<div class="card__sub">Drive links are listed with their shareability setting. Drive permissions are validated independently in production.</div></div>' +
        (canManage ? '<div class="card__actions"><button class="btn btn--sm" data-act="new-document" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + C.icon('plus', 13) + ' Add link</button></div>' : '') +
      '</div><div class="card__body">' +
        (documents.length ? '<div class="dlist">' + documents.map(d => {
          const url = U.safeUrl(d.DocumentURL);
          return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml(d.DocumentTitle) + '</div>' +
            '<div class="dlist__sub">' + U.escapeHtml((C.DOCUMENT_CATEGORIES[d.DocumentCategory] || d.DocumentCategory || 'Document') + ' · uploaded ' + U.fmtDate(d.UploadedAt)) + '</div></div>' +
            '<div class="dlist__side">' + UI.badge(d.Visibility || 'INTERNAL', { label: (C.VISIBILITY[d.Visibility] || {}).label, dot: false }) +
            (url ? '<a class="link-btn" href="' + U.attr(url) + '" target="_blank" rel="noopener noreferrer">Open' + C.icon('external', 11) + '</a>' : '<span class="tiny faint">No link</span>') + '</div></div>';
        }).join('') + '</div>' : UI.empty({ icon: 'file', title: 'No documents attached', text: 'Attach the signed instrument, appendices or supporting evidence as Drive links.' })) +
        '<div class="note note--info" style="margin-top:12px"><div class="note__title">' + C.icon('shield', 13) + ' External sharing</div>Documents marked <strong>Internal only</strong> are never returned to external agency accounts. Confirm the Drive file sharing setting separately — dashboard visibility does not override Drive permissions.</div>' +
      '</div></div>' +
    '</div>';
  }

  /* ---------------------------------------------------------------- reports */
  function reportsTab(state, collab, ctx, activities, reports, query) {
    const highlight = query && query.activity;
    const canReport = activities.some(a => P.canSubmitReport(state.session, a, ctx));
    return '<div class="stack">' +
      '<div class="card"><div class="card__head"><div><div class="card__title">Reporting history</div>' +
        '<div class="card__sub">Reports are append-only. Previous submissions are never overwritten.</div></div>' +
        (canReport ? '<div class="card__actions"><button class="btn btn--primary btn--sm" data-act="report-activity" data-id="' + U.attr((activities.find(a => P.canSubmitReport(state.session, a, ctx)) || {}).ActivityID || '') + '" type="button">' + C.icon('plus', 13) + ' Submit report</button></div>' : '') +
      '</div><div class="card__body">' +
        (reports.length ? '<div class="timeline-list">' + reports.map(r => {
          const act = activities.find(a => a.ActivityID === r.ActivityID);
          const user = D.user(r.ReportedBy, ctx);
          return '<div class="tl-item" id="rpt-' + U.attr(r.ReportID) + '"><div class="tl-item__dot" data-status="' + (r.ProgressPercentage === 100 ? 'COMPLETED' : 'IN_PROGRESS') + '">' + C.icon('file', 12) + '</div>' +
            '<div class="tl-item__body"><div class="tl-item__title">' + U.escapeHtml(act ? act.ActivityTitle : 'Activity') + '</div>' +
            '<div class="tl-item__meta"><span>' + U.fmtDate(r.ReportDate, { long: true }) + '</span><span>·</span>' +
            '<span>' + U.escapeHtml(user ? user.FullName : r.ReportedBy) + '</span><span>·</span>' +
            '<span>' + (r.ProgressPercentage === null ? '—' : r.ProgressPercentage + '%') + '</span>' +
            (r.Visibility === 'INTERNAL' ? '<span class="badge" style="background:var(--surface-3)">Internal only</span>' : '<span class="badge" style="background:var(--st-completed-bg);color:var(--st-completed)">Shareable</span>') +
            '</div>' +
            '<div class="tl-item__text">' + U.escapeHtml(r.ProgressDescription || '') + '</div>' +
            (r.Achievements ? '<div class="tl-item__text"><strong>Achievements:</strong> ' + U.escapeHtml(r.Achievements) + '</div>' : '') +
            (r.Challenges ? '<div class="tl-item__text"><strong>Challenges:</strong> ' + U.escapeHtml(r.Challenges) + '</div>' : '') +
            (r.CorrectiveActions ? '<div class="tl-item__text"><strong>Corrective actions:</strong> ' + U.escapeHtml(r.CorrectiveActions) + '</div>' : '') +
            (r.NextAction ? '<div class="tl-item__text"><strong>Next action:</strong> ' + U.escapeHtml(r.NextAction) + '</div>' : '') +
            (r.RevisedTargetDate ? '<div class="tl-item__text"><strong>Revised target:</strong> ' + U.fmtDate(r.RevisedTargetDate) + '</div>' : '') +
            (U.safeUrl(r.EvidenceURL) ? '<div class="tl-item__text"><a href="' + U.attr(r.EvidenceURL) + '" target="_blank" rel="noopener noreferrer">View evidence' + C.icon('external', 11) + '</a></div>' : '') +
            '</div></div>';
        }).join('') + '</div>' : UI.empty({ icon: 'file', title: 'No reports yet', text: 'Faculties and PICs submit structured progress reports with achievements, challenges and corrective actions.' })) +
      '</div></div>' +
      '<div class="card"><div class="card__head"><div class="card__title">Reporting obligations by activity</div></div>' +
        '<div class="card__body" style="padding:4px 16px 10px">' + (activities.length ? '<div class="dlist">' + activities.map(a => {
          const report = D.latestReport(a.ActivityID, ctx.reports);
          const age = report ? U.dayDiff(new Date(), report.ReportDate) : null;
          const freshness = D.settings(state.data).ReportFreshnessDays;
          return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml(a.ActivityTitle) + '</div>' +
            '<div class="dlist__sub">' + (report ? 'Last report ' + U.fmtDate(report.ReportDate) + ' · ' + age + ' days ago' : 'No report submitted') + '</div></div>' +
            '<div class="dlist__side">' + (age === null ? '<span class="badge" data-status="OVERDUE">Missing</span>' : age > freshness ? '<span class="badge" data-status="AT_RISK">Outdated</span>' : '<span class="badge" data-status="COMPLETED">Current</span>') +
            (P.canSubmitReport(state.session, a, ctx) ? '<button class="link-btn" data-act="report-activity" data-id="' + U.attr(a.ActivityID) + '" type="button">Report</button>' : '') + '</div></div>';
        }).join('') + '</div>' : '<div class="tiny faint">No activities recorded.</div>') + '</div></div>' +
    '</div>';
  }

  window.SCCC = window.SCCC || {};
  window.SCCC.Views = Views;
})();
