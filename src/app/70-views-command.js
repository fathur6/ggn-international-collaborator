/* ==========================================================================
   70 — Views: command centre, register, activities, agencies
   ========================================================================== */
(function () {
  'use strict';

  const T = window.SCCC.T;

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const D = window.SCCC.Derive;
  const P = window.SCCC.Permissions;
  const UI = window.SCCC.UI;
  const Charts = window.SCCC.Charts;
  const Kit = window.SCCC.Kit;

  const Views = {};

  function store() { return window.SCCC.Store; }

  function pageHead(opts) {
    return '<div class="page__head">' +
      '<div><h1 class="page__title">' + U.escapeHtml(T.t(opts.title)) + '</h1>' +
      (opts.sub ? '<p class="page__sub">' + U.escapeHtml(T.t(opts.sub)) + '</p>' : '') + '</div>' +
      (opts.actions ? '<div class="page__actions">' + opts.actions + '</div>' : '') +
    '</div>';
  }

  function demoBanner(state) {
    if (state.source !== 'demo') return '';
    return '<div class="demo-banner">' + C.icon('info', 15) +
      '<span><strong>' + U.escapeHtml(T.t('Demonstration data.')) + '</strong> ' + U.escapeHtml(T.t('All records and identities are synthetic and stored only in this browser. No institutional records are included.')) + '</span>' +
      '<button class="link-btn" data-act="goto-settings" type="button">Data settings</button></div>';
  }

  function roleTitle(state) {
    const role = state.session ? state.session.role : null;
    if (role === 'FACULTY_ADMIN') return { title: T.t('Faculty Command Centre'), sub: T.t('Scoped view of collaborations, activities and reporting compliance for your faculty.') };
    if (role === 'PIC') return { title: T.t('PIC Workspace'), sub: T.t('Activities assigned to you, their milestones and reporting obligations.') };
    if (role === 'AGENCY_VIEWER') return { title: T.t('Partner Collaboration Portal'), sub: T.t('Read-only view of collaborations between your institution and UniSZA.') };
    return { title: T.t('Executive Command Centre'), sub: T.t('Institutional view of agreement verification, implementation progress and reporting compliance across UniSZA.') };
  }

  /* ============================================================ EXECUTIVE */
  const TONES = {
    blue: { bg: '#e8effd', fg: '#2563eb' },
    violet: { bg: '#f1ecfe', fg: '#7c3aed' },
    indigo: { bg: '#e9ecfe', fg: '#4f46e5' },
    amber: { bg: '#fdf1dd', fg: '#b45309' },
    purple: { bg: '#f3e8ff', fg: '#9333ea' },
    rose: { bg: '#fdeaea', fg: '#dc2626' },
    green: { bg: '#e6f6ee', fg: '#15803d' }
  };

  function execFilters(state) {
    return Object.assign({ programme: 'ALL', faculty: 'ALL', type: 'ALL', status: 'ALL' }, state.execFilters || {});
  }

  Views.executiveData = function (state) {
    const f = execFilters(state);
    const data = state.data;
    const ctx = D.contextData(state.session, data);

    let collabs = (data.collaborations || []).slice();
    if (f.programme === 'LIVE') collabs = collabs.filter(c => !c.IsDemo);
    if (f.programme === 'DEMO') collabs = collabs.filter(c => !!c.IsDemo);
    if (f.type !== 'ALL') collabs = collabs.filter(c => c.AgreementType === f.type);
    if (f.status !== 'ALL') collabs = collabs.filter(c => c.AgreementStatus === f.status);
    if (f.faculty !== 'ALL') collabs = collabs.filter(c =>
      D.collabAssignments(c.CollaborationID, ctx).some(a => a.FacultyID === f.faculty));

    const collabIDs = new Set(collabs.map(c => c.CollaborationID));
    const activities = (data.activities || []).filter(a => collabIDs.has(a.CollaborationID));
    const activityIDs = new Set(activities.map(a => a.ActivityID));
    const agencyIDs = new Set(collabs.map(c => c.AgencyID));

    return {
      agencies: (data.agencies || []).filter(a => agencyIDs.has(a.AgencyID)),
      collaborations: collabs,
      activities: activities,
      faculties: data.faculties || [],
      users: data.users || [],
      collabAssignments: (data.collabAssignments || []).filter(a => collabIDs.has(a.CollaborationID)),
      activityAssignments: (data.activityAssignments || []).filter(a => activityIDs.has(a.ActivityID)),
      milestones: (data.milestones || []).filter(m => activityIDs.has(m.ActivityID)),
      reports: (data.reports || []).filter(r => activityIDs.has(r.ActivityID)),
      documents: (data.documents || []).filter(d =>
        (d.EntityType === 'COLLABORATION' && collabIDs.has(d.EntityID)) ||
        (d.EntityType === 'ACTIVITY' && activityIDs.has(d.EntityID))),
      settings: data.settings || {}
    };
  };

  /** Real 30-day movement only; never fabricate a trend. */
  function recentDelta(data, key) {
    const cutoff = U.addDays(new Date(), -30);
    const created = item => U.parseDate(item.CreatedAt) && U.parseDate(item.CreatedAt) >= cutoff;
    if (key === 'agencies') return (data.agencies || []).filter(created).length;
    if (key === 'awaitingVerification') {
      return (data.collaborations || []).filter(c => c.VerificationStatus === 'PENDING_VERIFICATION' &&
        U.parseDate(c.SigningDate) && U.parseDate(c.SigningDate) >= cutoff).length;
    }
    if (key === 'reportedMoU' || key === 'reportedLoI') {
      const type = key === 'reportedMoU' ? 'MOU' : 'LOI';
      return (data.collaborations || []).filter(c => c.AgreementType === type && c.AgreementStatus === 'REPORTED_SIGNED' &&
        U.parseDate(c.SigningDate) && U.parseDate(c.SigningDate) >= cutoff).length;
    }
    return null;
  }

  function deltaMarkup(value) {
    if (value === null || value === undefined) return '<em class="kpi-delta is-flat" title="Trend requires historical snapshots">–</em>';
    if (value === 0) return '<em class="kpi-delta is-flat">–</em>';
    const up = value > 0;
    return '<em class="kpi-delta ' + (up ? 'is-up' : 'is-down') + '">' + (up ? '▲' : '▼') + ' ' + (up ? '+' : '') + value + '</em>';
  }

  function kpiCard(opts) {
    const tone = TONES[opts.tone || 'blue'] || TONES.blue;
    const attrs = opts.drill
      ? ' data-act="drill" data-key="' + U.attr(opts.drill.key) + '" data-kind="' + U.attr(opts.drill.kind) + '" data-label="' + U.attr(opts.label) + '"'
      : '';
    return '<button class="kpi-card" type="button"' + attrs + ' title="' + U.attr(T.t(opts.title || opts.label)) + '">' +
      '<span class="kpi-card__icon" style="background:' + tone.bg + ';color:' + tone.fg + '">' + C.icon(opts.icon, 19) + '</span>' +
      '<span class="kpi-card__text">' +
        '<span class="kpi-card__label">' + U.escapeHtml(T.t(opts.label)) + '</span>' +
        '<span class="kpi-card__value">' + U.escapeHtml(String(opts.value)) + deltaMarkup(opts.delta) + '</span>' +
        '<span class="kpi-card__note">' + U.escapeHtml(T.t(opts.note || '')) + '</span>' +
      '</span>' +
    '</button>';
  }

  /**
   * The eight lifecycle stages, each a card that explains itself on hover/focus.
   * Counts use the status recorded on the activity, not the derived risk status,
   * so the row reads as a pipeline; Overdue and At risk stay in the strip below.
   */
  function lifecycleCard(k, key) {
    const meta = C.ACTIVITY_STATUS[key] || { label: key, definition: '' };
    const value = (k.lifecycle && k.lifecycle[key]) || 0;
    const definition = T.t(meta.definition || '');
    return '<button class="lifecycle__card" type="button" data-act="drill" data-kind="activity"' +
      ' data-key="lifecycle_' + U.attr(key) + '" data-label="' + U.attr(T.t(meta.label)) + '"' +
      ' aria-label="' + U.attr(T.t(meta.label) + ': ' + T.t('{count} activities', { count: value }) + '. ' + definition) + '">' +
      '<span class="lifecycle__dot" style="background:' + U.attr(C.STATUS_COLOR[key] || '#94a3b8') + '"></span>' +
      '<span class="lifecycle__label">' + U.escapeHtml(T.t(meta.label)) + '</span>' +
      '<span class="lifecycle__value">' + value + '</span>' +
      '<span class="lifecycle__pop" role="tooltip">' + U.escapeHtml(definition) + '</span>' +
    '</button>';
  }

  function lifecycleRow(k) {
    return '<section class="lifecycle" aria-label="' + U.attr(T.t('Activity lifecycle')) + '">' +
      '<div class="lifecycle__head">' +
        '<h2 class="lifecycle__title">' + U.escapeHtml(T.t('Activity lifecycle')) + '</h2>' +
        '<p class="lifecycle__hint">' + U.escapeHtml(T.t('Hover or focus a card to read what the stage means. Counts use the status recorded on each activity.')) + '</p>' +
      '</div>' +
      '<div class="lifecycle__grid">' + C.ACTIVITY_LIFECYCLE.map(key => lifecycleCard(k, key)).join('') + '</div>' +
    '</section>';
  }


  function healthCard(state, data, k) {
    const map = D.healthDistribution(data);
    const total = (data.collaborations || []).length;
    const order = ['HEALTHY', 'ATTENTION', 'CRITICAL', 'INACTIVE', 'NOT_ASSESSED'];
    const colors = { HEALTHY: '#22a06b', ATTENTION: '#f5b942', CRITICAL: '#ef4444', INACTIVE: '#94a3b8', NOT_ASSESSED: '#cbd5e1' };
    const short = { HEALTHY: 'Healthy', ATTENTION: 'Attention', CRITICAL: 'Critical', INACTIVE: 'Inactive', NOT_ASSESSED: 'Not assessed' };
    const items = order.map(key => ({
      key: key,
      label: short[key] || key,
      value: map[key] || 0,
      color: colors[key]
    }));

    const legend = items.map(item =>
      '<div class="health-legend__row">' +
        '<span class="health-legend__swatch" style="background:' + item.color + '"></span>' +
        '<span class="health-legend__label">' + U.escapeHtml(item.label) + '</span>' +
        '<span class="health-legend__pct">' + (total ? Math.round((item.value / total) * 100) : 0) + '%</span>' +
        '<span class="health-legend__count">' + item.value + '</span>' +
      '</div>').join('');

    return '<div class="card health-card">' +
      '<div class="card__head"><div class="card__title">' + U.escapeHtml(T.t('Collaboration Health')) + '</div>' +
        '<span class="hint-dot" title="Weighted score: completion, overdue exposure, reporting, validity and implementation readiness. Thresholds are configurable in Settings.">' + C.icon('info', 14) + '</span>' +
      '</div>' +
      '<div class="card__body health-card__body">' +
        Charts.donut(items, { legend: false, size: 154, stroke: 23, centerValue: total, centerLabel: 'Agreements' }) +
        '<div class="health-legend">' + legend + '</div>' +
      '</div>' +
    '</div>';
  }

  function deliveryCard(data) {
    const ctx = D.contextData(null, data);
    const rows = (data.faculties || []).map(f => {
      const acts = (data.activities || []).filter(a => a.FacultyID === f.FacultyID && !D.isPotential(a));
      return {
        code: f.FacultyCode || f.FacultyName,
        name: f.FacultyName,
        completed: acts.filter(a => D.effectiveStatus(a) === 'COMPLETED').length,
        ongoing: acts.filter(a => ['IN_PROGRESS', 'AT_RISK'].indexOf(D.effectiveStatus(a)) !== -1).length,
        overdue: acts.filter(a => D.effectiveStatus(a) === 'OVERDUE').length,
        total: acts.length
      };
    }).filter(r => r.total > 0).sort((a, b) => b.total - a.total);

    if (!rows.length) {
      return '<div class="card"><div class="card__head"><div class="card__title">' + U.escapeHtml(T.t('Activity Delivery by Faculty')) + '</div></div>' +
        '<div class="card__body">' + UI.empty({ icon: 'chart', title: 'No faculty activity yet', text: 'Activities assigned to a faculty will appear here.' }) + '</div></div>';
    }

    const maxTotal = Math.max.apply(null, rows.map(r => r.total));
    const body = rows.map(r => {
      const seg = (n, tone) => n ? '<i class="delivery__seg" data-tone="' + tone + '" style="flex:' + n + '"></i>' : '';
      return '<div class="delivery__row" title="' + U.attr(r.name + ' · ' + r.completed + ' completed, ' + r.ongoing + ' in progress, ' + r.overdue + ' overdue') + '">' +
        '<span class="delivery__code">' + U.escapeHtml(r.code) + '</span>' +
        '<span class="delivery__track" style="width:' + Math.round((r.total / maxTotal) * 100) + '%">' +
          seg(r.completed, 'done') + seg(r.ongoing, 'live') + seg(r.overdue, 'late') +
        '</span>' +
        '<span class="delivery__total">' + r.total + '</span>' +
      '</div>';
    }).join('');

    return '<div class="card delivery-card">' +
      '<div class="card__head"><div class="card__title">' + U.escapeHtml(T.t('Activity Delivery by Faculty')) + '</div></div>' +
      '<div class="card__body"><div class="delivery">' + body + '</div>' +
        '<div class="delivery__legend">' +
          '<span><i data-tone="done"></i>' + U.escapeHtml(T.t('Completed')) + '</span>' +
          '<span><i data-tone="live"></i>In progress</span>' +
          '<span><i data-tone="late"></i>' + U.escapeHtml(T.t('Overdue')) + '</span>' +
        '</div></div>' +
    '</div>';
  }

  function countryCard(data) {
    const countries = D.countryDistribution(data);
    const max = Math.max.apply(null, countries.map(c => c.count).concat([1]));
    const globe = '<svg viewBox="0 0 120 120" class="country__globe" aria-hidden="true">' +
      '<circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".55"/>' +
      '<ellipse cx="60" cy="60" rx="46" ry="18" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".4"/>' +
      '<ellipse cx="60" cy="60" rx="30" ry="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".4"/>' +
      '<ellipse cx="60" cy="60" rx="14" ry="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".3"/>' +
      '<path d="M14 60h92" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".45"/>' +
      '<circle cx="78" cy="44" r="4" fill="#d8b45a" opacity=".85"/>' +
    '</svg>';

    const rows = countries.map(c =>
      '<div class="country__row">' +
        '<span class="country__flag">' + (UI.flag(c.country) || '🏳️') + '</span>' +
        '<span class="country__name">' + U.escapeHtml(c.country) + '</span>' +
        '<span class="country__bar"><i style="width:' + Math.round((c.count / max) * 100) + '%"></i></span>' +
        '<span class="country__count">' + c.count + '</span>' +
      '</div>').join('');

    return '<div class="card country-card">' +
      '<div class="card__head"><div class="card__title">' + U.escapeHtml(T.t('Collaboration by Country')) + '</div></div>' +
      '<div class="card__body country-card__body">' +
        '<div class="country__list">' + (rows || UI.empty({ title: 'No countries yet' })) + '</div>' +
        '<div class="country__art">' + globe + '</div>' +
      '</div>' +
    '</div>';
  }

  function execTimeline(state, data) {
    const mode = state.execTimeline || 'quarter';
    const now = new Date();
    let start; let end;
    if (mode === 'quarter') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end = new Date(now.getFullYear(), now.getMonth() + 3, 1);
    } else if (mode === 'year') {
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear() + 1, 0, 1);
    } else {
      const dates = [];
      (data.activities || []).forEach(a => {
        [a.PlannedStartDate, a.ActualStartDate, a.TargetCompletionDate].forEach(d => {
          const p = U.parseDate(d); if (p) dates.push(p);
        });
      });
      start = dates.length ? new Date(Math.min.apply(null, dates)) : new Date(now.getFullYear(), now.getMonth() - 3, 1);
      end = dates.length ? U.addDays(new Date(Math.max.apply(null, dates)), 45) : new Date(now.getFullYear(), now.getMonth() + 4, 1);
      start = new Date(start.getFullYear(), start.getMonth(), 1);
      end = new Date(end.getFullYear(), end.getMonth() + 1, 1);
    }

    const span = end - start;
    const months = [];
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor < end) {
      months.push({
        label: U.MONTHS_SHORT[cursor.getMonth()] + (cursor.getMonth() === 0 ? ' ' + cursor.getFullYear() : ''),
        left: ((cursor - start) / span) * 100,
        width: (Math.min(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1), end) - cursor) / span * 100
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }

    const rows = (data.collaborations || []).map(collab => {
      const acts = (data.activities || []).filter(a => a.CollaborationID === collab.CollaborationID);
      const starts = acts.map(a => U.parseDate(a.PlannedStartDate || a.ActualStartDate || a.TargetCompletionDate)).filter(Boolean);
      const ends = acts.map(a => U.parseDate(a.TargetCompletionDate || a.ActualCompletionDate)).filter(Boolean);
      if (!starts.length && !ends.length) return null;
      const s = starts.length ? new Date(Math.min.apply(null, starts)) : ends[0];
      const e = ends.length ? new Date(Math.max.apply(null, ends)) : starts[0];
      const completion = D.activityCompletion(collab.CollaborationID, D.contextData(null, data));
      const statuses = acts.map(a => D.effectiveStatus(a));
      const has = st => statuses.indexOf(st) !== -1;
      const status = has('OVERDUE') ? 'OVERDUE'
        : has('AT_RISK') ? 'AT_RISK'
          : has('IN_PROGRESS') ? 'IN_PROGRESS'
            : has('ON_HOLD') ? 'ON_HOLD'
              : (statuses.length && statuses.every(x => x === 'COMPLETED')) ? 'COMPLETED' : 'NOT_STARTED';
      const left = U.clamp(((s - start) / span) * 100, 0, 100);
      const right = U.clamp(((e - start) / span) * 100, 0, 100);
      return {
        collab: collab, start: s, end: e, status: status,
        completion: completion.rate,
        left: left, width: Math.max(right - left, 1.6)
      };
    }).filter(Boolean).sort((a, b) => a.start - b.start).slice(0, 6);

    const todayPct = U.clamp(((now - start) / span) * 100, 0, 100);
    const grid = months.map(m => '<i class="xtl__grid" style="left:' + m.left + '%"></i>').join('');

    const body = rows.map(r => {
      const pct = r.completion === null ? null : r.completion;
      const label = pct === null ? '—' : pct + '%';
      return '<div class="xtl__row">' +
        '<div class="xtl__label">' +
          '<span class="xtl__name" title="' + U.attr(r.collab.CollaborationTitle) + '">' + U.escapeHtml(r.collab.CollaborationTitle) + '</span>' +
          UI.typeBadge(r.collab.AgreementType) +
        '</div>' +
        '<div class="xtl__track">' + grid +
          '<div class="xtl__bar" data-status="' + U.attr(r.status) + '" style="left:' + r.left + '%;width:' + Math.max(r.width, 3) + '%" ' +
            'data-act="open-collab" data-id="' + U.attr(r.collab.CollaborationID) + '" title="' + U.attr(U.fmtDate(r.start) + ' → ' + U.fmtDate(r.end)) + '">' +
            '<span class="xtl__bar-label">' + (pct === null ? '' : '') + label + '</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="card xtl-card">' +
      '<div class="card__head"><div class="card__title">' + U.escapeHtml(T.t('Implementation Timeline')) + '</div>' +
        '<div class="seg seg--sm xtl__tabs">' +
          [['quarter', 'This Quarter'], ['year', 'This Year'], ['all', 'All']].map(([v, label]) =>
            '<button class="' + (mode === v ? 'is-active' : '') + '" data-act="exec-timeline" data-value="' + v + '" type="button">' + label + '</button>').join('') +
        '</div>' +
      '</div>' +
      '<div class="card__body card__body--flush">' +
        '<div class="xtl">' +
          '<div class="xtl__head"><div class="xtl__head-label">Collaboration / Activity</div>' +
            '<div class="xtl__months">' + months.map(m =>
              '<span class="xtl__month" style="left:' + m.left + '%;width:' + m.width + '%">' + U.escapeHtml(m.label) + '</span>').join('') +
            '<span class="xtl__today-label" style="left:' + todayPct + '%">Today</span>' +
          '</div></div>' +
          '<div class="xtl__body" style="position:relative">' +
            '<i class="xtl__today" style="left:calc(232px + (100% - 232px) * ' + (todayPct / 100) + ')"></i>' +
            body +
          '</div>' +
        '</div>' +
        (rows.length ? '' : UI.empty({ icon: 'gantt', title: 'No scheduled collaborations in this period', text: 'Switch the period, or add planned dates to activities.' })) +
      '</div>' +
    '</div>';
  }

  function actionsCard(state, data) {
    const items = D.notifications(state.session, data).slice(0, 4);
    const toneFor = sev => sev === 'danger' ? 'rose' : sev === 'risk' ? 'amber' : 'blue';
    const today = U.startOfDay(new Date());
    const body = items.map(n => {
      const tone = TONES[toneFor(n.severity)] || TONES.blue;
      const due = U.parseDate(n.date);
      const overdue = !!due && due < today;
      const chipTone = overdue ? 'rose' : n.severity === 'risk' ? 'amber' : 'flat';
      const chipText = overdue ? 'Overdue' : (due ? U.fmtShort(due) : '—');
      return '<button class="action" type="button" data-act="open-notification" data-id="' + U.attr(n.id) + '" data-route="' + U.attr(n.route) + '">' +
        '<span class="action__icon" style="background:' + tone.bg + ';color:' + tone.fg + '">' + C.icon(n.icon || 'bell', 16) + '</span>' +
        '<span class="action__body"><span class="action__title">' + U.escapeHtml(n.title) + '</span>' +
        '<span class="action__meta">' + U.escapeHtml((n.meta || []).filter(Boolean).slice(0, 2).join(' · ')) + '</span></span>' +
        '<span class="action__date" data-tone="' + chipTone + '">' + chipText + '</span>' +
      '</button>';
    }).join('');

    return '<div class="card actions-card">' +
      '<div class="card__head"><div class="card__title">' + U.escapeHtml(T.t('Upcoming Actions')) + '</div>' +
        '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="goto-notifications" type="button">View all ' + C.icon('chevronRight', 12) + '</button></div>' +
      '</div>' +
      '<div class="card__body" style="padding:6px 10px 10px">' +
        (items.length ? body : UI.empty({ icon: 'checkCircle', title: 'Nothing pending', text: 'No deadlines, expiries or missing reports within the current thresholds.' })) +
      '</div>' +
    '</div>';
  }

  Views.executive = function (state) {
    const head = roleTitle(state);
    const filters = execFilters(state);
    const data = Views.executiveData(state);
    const ctx = D.contextData(state.session, data);
    const k = D.globalKPIs(data);
    const isAgency = state.session && state.session.role === 'AGENCY_VIEWER';
    const settings = D.settings(data);
    const canExport = P.has(state.session, 'export.data');

    const facultyOptions = [{ value: 'ALL', label: T.t('All Faculties') }].concat((state.data.faculties || [])
      .filter(f => f.Status !== 'INACTIVE')
      .map(f => ({ value: f.FacultyID, label: f.FacultyCode + ' — ' + f.FacultyName })));

    const filterRow = '<div class="filter-row">' +
      '<label class="filter"><span class="filter__label">Programme</span><select data-act="exec-filter" data-name="programme">' +
        (state.source === 'demo' ? [['ALL', T.t('All synthetic examples')]] : [['ALL', T.t('All Programmes')], ['LIVE', T.t('Institutional records')]]).map(([v, label]) =>
          '<option value="' + v + '"' + (filters.programme === v ? ' selected' : '') + '>' + U.escapeHtml(label) + '</option>').join('') +
      '</select></label>' +
      '<label class="filter"><span class="filter__label">Faculty</span><select data-act="exec-filter" data-name="faculty">' +
        facultyOptions.map(o => '<option value="' + U.attr(o.value) + '"' + (filters.faculty === o.value ? ' selected' : '') + '>' + U.escapeHtml(o.label) + '</option>').join('') +
      '</select></label>' +
      '<label class="filter"><span class="filter__label">Agreement type</span><select data-act="exec-filter" data-name="type">' +
        [['ALL', T.t('All Agreement Types')], ['MOU', 'MoU'], ['LOI', 'LoI'], ['EXPLORATORY', T.t('Exploratory')]].map(([v, label]) =>
          '<option value="' + v + '"' + (filters.type === v ? ' selected' : '') + '>' + U.escapeHtml(label) + '</option>').join('') +
      '</select></label>' +
      '<label class="filter"><span class="filter__label">Status</span><select data-act="exec-filter" data-name="status">' +
        [['ALL', T.t('All Status')]].concat(Object.keys(C.AGREEMENT_STATUS).map(s => [s, C.AGREEMENT_STATUS[s].label])).map(([v, label]) =>
          '<option value="' + v + '"' + (filters.status === v ? ' selected' : '') + '>' + U.escapeHtml(label) + '</option>').join('') +
      '</select></label>' +
      '<button class="filter-reset" data-act="exec-reset" type="button">' + C.icon('refresh', 15) + ' Reset</button>' +
    '</div>';

    const kpiRow = '<section class="kpi-row" aria-label="Agreement indicators">' +
      kpiCard({ label: 'Partner Institutions', value: k.agencies, icon: 'building', tone: 'blue', note: T.t('{count} registered', { count: k.agencies }),
        delta: recentDelta(data, 'agencies'), drill: { kind: 'agency', key: 'agencies' } }) +
      kpiCard({ label: 'Verified MoUs', value: k.verifiedMoU, icon: 'file', tone: 'violet', note: T.t('{count} reported, unverified', { count: k.reportedMoU }),
        delta: null, drill: { kind: 'collab', key: 'verifiedMoU' } }) +
      kpiCard({ label: 'Verified LoIs', value: k.verifiedLoI, icon: 'layers', tone: 'indigo', note: T.t('{count} reported, unverified', { count: k.reportedLoI }),
        delta: null, drill: { kind: 'collab', key: 'verifiedLoI' } }) +
      kpiCard({ label: 'Awaiting Verification', value: k.awaitingVerification, icon: 'shield', tone: 'amber', note: 'To be checked by PPS',
        delta: recentDelta(data, 'awaitingVerification'), drill: { kind: 'collab', key: 'awaitingVerification' } }) +
      kpiCard({ label: 'Exploratory', value: k.exploratory, icon: 'target', tone: 'purple', note: 'Not counted as signed',
        delta: null, drill: { kind: 'collab', key: 'exploratory' } }) +
      kpiCard({ label: 'No Implementation', value: k.withoutImplementation, icon: 'alert', tone: 'rose', note: 'Signed, no activities',
        delta: null, drill: { kind: 'collab', key: 'withoutImplementation' } }) +
    '</section>';

    const strip = [
      { label: 'On track', value: k.ongoing, key: 'ongoing', kind: 'activity' },
      { label: 'Completed', value: k.completed, key: 'completed', kind: 'activity' },
      { label: 'Overdue', value: k.overdue, key: 'overdue', kind: 'activity', tone: 'danger' },
      { label: 'No PIC', value: k.withoutPic, key: 'withoutPic', kind: 'activity', tone: 'warn' },
      { label: 'No timeline', value: k.withoutTimeline, key: 'withoutTimeline', kind: 'activity' },
      { label: 'Outdated reports', value: k.outdatedReports, key: 'outdatedReports', kind: 'activity', tone: 'warn' },
      { label: 'Completion', value: k.completionRate === null ? '—' : k.completionRate + '%', key: 'withProgress', kind: 'activity' },
      { label: 'Reporting', value: k.reportingCompliance === null ? '—' : k.reportingCompliance + '%', key: 'reportingCurrent', kind: 'activity' }
    ].map(item => '<button class="ops-item' + (item.tone ? ' is-' + item.tone : '') + '" type="button" data-act="drill" data-kind="' + item.kind + '" data-key="' + item.key + '" data-label="' + U.attr(item.label) + '">' +
      '<span class="ops-item__label">' + U.escapeHtml(T.t(item.label)) + '</span><span class="ops-item__value">' + U.escapeHtml(String(item.value)) + '</span></button>').join('');

    return '<div class="page page--exec">' +
      '<div class="page__head page__head--exec">' +
        '<div><h1 class="page__title">' + U.escapeHtml(head.title) + '</h1>' +
          '<p class="page__sub page__sub--lead">' + U.escapeHtml(C.APP.institution) + ' · Strategic Collaboration Command Centre (SCCC)</p>' +
          '<p class="page__sub">' + U.escapeHtml(head.sub) + '</p></div>' +
        '<div class="page__actions">' +
          '<button class="btn" data-act="refresh" type="button">' + C.icon('refresh', 15) + ' ' + U.escapeHtml(T.t('Refresh')) + '</button>' +
          (canExport ? '<button class="btn btn--primary" data-act="export-executive" type="button">' + C.icon('download', 15) + ' ' + U.escapeHtml(T.t('Export')) + '</button>' : '') +
        '</div>' +
      '</div>' +
      (state.source === 'demo' ? '<div class="demo-banner">' + C.icon('info', 15) +
        '<span><strong>' + U.escapeHtml(T.t('Demonstration data.')) + '</strong> ' + U.escapeHtml(T.t('All records and identities are synthetic and stored only in this browser. No institutional records are included.')) + '</span>' +
        '<button class="link-btn" data-act="goto-settings" type="button">' + U.escapeHtml(T.t('Data settings')) + '</button></div>' : '') +
      filterRow +
      kpiRow +
      lifecycleRow(k) +
      '<div class="ops-strip">' + strip + '</div>' +
      '<div class="exec-grid">' +
        '<div class="exec-span-4">' + healthCard(state, data, k) + '</div>' +
        '<div class="exec-span-5">' + deliveryCard(data) + '</div>' +
        '<div class="exec-span-3">' + countryCard(data) + '</div>' +
      '</div>' +
      '<div class="exec-grid">' +
        '<div class="exec-span-8">' + execTimeline(state, data) + '</div>' +
        '<div class="exec-span-4">' + actionsCard(state, data) + '</div>' +
      '</div>' +
    '</div>';
  };

  /* ============================================================= REGISTER */
  Views.register = function (state) {
    const filtered = Kit.applyFilters(state);
    const canCreate = P.has(state.session, 'collab.create');
    const actions = '<div class="seg" role="tablist" aria-label="View mode">' +
      '<button class="' + (state.view === 'table' ? 'is-active' : '') + '" data-act="set-view" data-view="table" type="button" role="tab">' + C.icon('table', 14) + '<span>Table</span></button>' +
      '<button class="' + (state.view === 'timeline' ? 'is-active' : '') + '" data-act="set-view" data-view="timeline" type="button" role="tab">' + C.icon('gantt', 14) + '<span>Timeline</span></button>' +
      '<button class="' + (state.view === 'calendar' ? 'is-active' : '') + '" data-act="set-view" data-view="calendar" type="button" role="tab">' + C.icon('calendar', 14) + '<span>Calendar</span></button>' +
      '</div>' +
      (canCreate ? '<button class="btn btn--primary" data-act="new-collab" type="button">' + C.icon('plus', 15) + ' New collaboration</button>' : '');

    let body = '';
    if (state.view === 'timeline') {
      body = Views.ganttPanel(state, filtered);
    } else if (state.view === 'calendar') {
      const month = state.calendarMonth ? new Date(state.calendarMonth) : new Date();
      body = Kit.calendarMarkup(month, Kit.calendarEvents(filtered.ctx));
    } else {
      body = Kit.registerMarkup(state, filtered);
    }

    return '<div class="page">' +
      pageHead({
        title: 'Collaborations',
        sub: 'MoU and LoI register · ' + filtered.total + ' record(s) in your scope with verification, implementation and reporting in one place.',
        actions: actions
      }) +
      demoBanner(state) +
      Kit.filterBar(state, filtered.ctx, 'register') +
      body +
    '</div>';
  };

  Views.ganttPanel = function (state, filtered) {
    const ctx = filtered.ctx;
    const win = Kit.timelineWindow(ctx);
    const items = [];
    filtered.collabs.forEach(collab => {
      const acts = filtered.activityByCollab.get(collab.CollaborationID) || [];
      const agency = D.agency(collab.AgencyID, ctx);
      items.push({
        type: 'group',
        title: collab.CollaborationTitle,
        meta: [(agency ? agency.ShortName : ''), (C.AGREEMENT_TYPES[collab.AgreementType] || {}).label, collab.ExpiryDate ? 'expires ' + U.fmtDate(collab.ExpiryDate) : 'no expiry recorded'].join(' · '),
        expiry: collab.ExpiryDate
      });
      acts.forEach(act => {
        items.push({
          type: 'activity', activity: act, ctx: ctx,
          milestones: (ctx.milestones || []).filter(m => m.ActivityID === act.ActivityID)
        });
      });
    });

    if (!items.length) {
      return '<div class="card">' + UI.empty({ icon: 'gantt', title: 'Nothing to plot', text: 'No collaborations or activities match the current filters.' }) + '</div>';
    }

    return '<div class="timeline-shell">' +
      '<div class="toolbar" style="margin-bottom:0">' +
        '<span class="toolbar__label">Legend</span>' +
        Object.keys(C.STATUS_COLOR).filter(s => ['NOT_STARTED', 'IN_PROGRESS', 'AT_RISK', 'OVERDUE', 'ON_HOLD', 'COMPLETED'].indexOf(s) !== -1).map(s =>
          '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:' + C.STATUS_COLOR[s] + '"></span>' + C.ACTIVITY_STATUS[s].label + '</span>').join('') +
        '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:var(--st-overdue);height:2px;border-radius:0"></span>Today</span>' +
        '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:transparent;border-left:2px dashed #a17c1c;height:10px;border-radius:0"></span>Agreement expiry</span>' +
        '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:var(--st-completed);transform:rotate(45deg);border-radius:1px"></span>Milestone</span>' +
      '</div>' +
      Kit.ganttMarkup(items, { start: win.start, end: win.end, ctx: ctx }) +
    '</div>';
  };

  /* ============================================================ ACTIVITIES */
  Views.activities = function (state) {
    const filtered = Kit.applyFilters(state);
    const ctx = filtered.ctx;
    const now = new Date();
    const acts = filtered.activities.filter(a => a.ActivityClassification !== 'POTENTIAL_AREA');
    const potential = filtered.activities.filter(a => a.ActivityClassification === 'POTENTIAL_AREA');
    const canCreate = P.has(state.session, 'activity.create');

    const row = act => {
      const collab = (ctx.collaborations || []).find(c => c.CollaborationID === act.CollaborationID);
      const agency = collab ? D.agency(collab.AgencyID, ctx) : null;
      const status = D.effectiveStatus(act, now);
      const report = D.latestReport(act.ActivityID, ctx.reports);
      const pics = D.activityPICs(act.ActivityID, ctx);
      const canEdit = P.canEditActivity(state.session, act, ctx);
      return '<tr>' +
        '<td><div class="activity-cell"><div class="activity-cell__title">' + U.escapeHtml(act.ActivityTitle) + '</div>' +
          '<div class="activity-cell__meta">' + UI.classificationChip(act.ActivityClassification) +
          '<span class="tiny faint">' + U.escapeHtml((C.ACTIVITY_CATEGORIES[act.ActivityCategory] || '')) + '</span>' + UI.demoChip(act) + '</div></div></td>' +
        '<td><div class="activity-cell"><button class="activity-cell__title link-btn" style="font-weight:540;text-align:left;padding:0" data-act="open-collab" data-id="' + U.attr(collab ? collab.CollaborationID : '') + '" type="button">' + U.escapeHtml(collab ? collab.CollaborationTitle : '—') + '</button>' +
          '<div class="tiny faint">' + U.escapeHtml(agency ? agency.AgencyName : '') + '</div></div></td>' +
        '<td>' + Kit.picCell(collab || {}, act, ctx) + '</td>' +
        '<td>' + UI.badge(status) + '</td>' +
        '<td style="min-width:120px">' + UI.progress(U.pct(act.ProgressPercentage), status) + '</td>' +
        '<td class="nowrap tiny">' + (act.TargetCompletionDate ? U.fmtDate(act.TargetCompletionDate) : '<span class="faint">Not scheduled</span>') + '</td>' +
        '<td class="nowrap tiny">' + (report ? U.fmtDate(report.ReportDate) : '<span class="faint">None</span>') + '</td>' +
        '<td><div class="row" style="gap:2px">' +
          (canEdit ? '<button class="link-btn" data-act="edit-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Update</button>' : '') +
          (P.canSubmitReport(state.session, act, ctx) ? '<button class="link-btn" data-act="report-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Report</button>' : '') +
        '</div></td>' +
      '</tr>';
    };

    return '<div class="page">' +
      pageHead({
        title: 'Activities',
        sub: acts.length + ' approved/reported activity(ies) · ' + potential.length + ' potential area(s) excluded from delivery metrics.',
        actions: canCreate ? '<button class="btn btn--primary" data-act="new-activity" type="button">' + C.icon('plus', 15) + ' New activity</button>' : ''
      }) +
      demoBanner(state) +
      Kit.filterBar(state, ctx, 'activities') +
      (acts.length ? '<div class="register"><div class="register__scroll"><table class="rtable rtable--activities"><thead><tr>' +
        '<th>' + U.escapeHtml(T.t('ACTIVITY')) + '</th><th>' + U.escapeHtml(T.t('COLLABORATION')) + '</th><th>' + U.escapeHtml(T.t('PIC')) + '</th>' +
        '<th>' + U.escapeHtml(T.t('STATUS')) + '</th><th>' + U.escapeHtml(T.t('PROGRESS')) + '</th><th>' + U.escapeHtml(T.t('TARGET')) + '</th><th>' + U.escapeHtml(T.t('LAST REPORT')) + '</th><th></th>' +
      '</tr></thead><tbody>' + acts.map(row).join('') + '</tbody></table></div></div>'
        : '<div class="register">' + UI.empty({ icon: 'activity', title: 'No activities match', text: 'Adjust filters, or create an activity inside an authorised collaboration.' }) + '</div>') +

      (potential.length ? '<div class="card" style="margin-top:14px"><div class="card__head"><div><div class="card__title">Potential collaboration areas</div>' +
        '<div class="card__sub">Stated in source reports but not approved as implementation activities, therefore excluded from delivery KPIs.</div></div></div>' +
        '<div class="card__body card__body--flush" style="padding:4px 16px 8px"><div class="dlist">' +
        potential.map(a => {
          const collab = ctx.collaborations.find(c => c.CollaborationID === a.CollaborationID);
          return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml(a.ActivityTitle) + '</div>' +
            '<div class="dlist__sub">' + U.escapeHtml((collab ? collab.CollaborationTitle : '') + ' · ' + (C.ACTIVITY_CATEGORIES[a.ActivityCategory] || '')) + '</div></div>' +
            '<div class="dlist__side">' + UI.classificationChip(a.ActivityClassification) +
            (collab ? '<button class="link-btn" data-act="open-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + U.escapeHtml(T.t('Open')) + '</button>' : '') + '</div></div>';
        }).join('') + '</div></div></div>' : '') +
    '</div>';
  };

  /* ============================================================== AGENCIES */
  Views.agencies = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const canManage = P.has(state.session, 'agency.manage');
    const canStart = P.has(state.session, 'collab.create');
    const canPropose = P.has(state.session, 'activity.create');
    const q = (state.filters.search || '').toLowerCase();
    const drill = state.filters.kpi && state.filters.kpi.kind === 'agency' ? state.filters.kpi : null;
    const selected = C.AGENCY_CATEGORIES.indexOf(state.filters.agencyType) !== -1 ? state.filters.agencyType : 'ALL';
    const matching = U.sortBy((ctx.agencies || []).filter(a =>
      (!drill || drill.ids.includes(a.AgencyID)) &&
      (!q || U.contains([a.AgencyName, a.ShortName, a.Country, a.City, a.AgencyType].join(' '), q))
    ), a => a.AgencyName, 'asc');
    const agencies = selected === 'ALL'
      ? matching
      : matching.filter(a => C.agencyType(a.AgencyType) === selected);

    /* The three partner groups double as the page's navigation: each button
       filters the register below and shows how many partners it holds. */
    const categoryButtons = C.AGENCY_CATEGORIES.map(key => {
      const meta = C.AGENCY_TYPES[key];
      const count = matching.filter(a => C.agencyType(a.AgencyType) === key).length;
      const isActive = selected === key;
      return '<button class="partner-cat' + (isActive ? ' is-active' : '') + '" type="button"' +
        ' data-act="agency-category" data-type="' + U.attr(key) + '" aria-pressed="' + (isActive ? 'true' : 'false') + '">' +
        '<span class="partner-cat__icon">' + C.icon(meta.icon || 'building', 18) + '</span>' +
        '<span class="partner-cat__text">' +
          '<span class="partner-cat__label">' + U.escapeHtml(T.t(meta.label)) + '</span>' +
          '<span class="partner-cat__meta">' + T.t('{count} partner(s)', { count: count }) + '</span>' +
        '</span>' +
      '</button>';
    }).join('');

    const cards = agencies.map(agency => {
      const collabs = (ctx.collaborations || []).filter(c => c.AgencyID === agency.AgencyID);
      const activities = (ctx.activities || []).filter(a => collabs.some(c => c.CollaborationID === a.CollaborationID) && !D.isPotential(a));
      const pics = U.unique(collabs.flatMap(c => D.collabPICs(c.CollaborationID, ctx).map(u => u.UserID)));
      return '<article class="card" style="padding:14px;display:grid;gap:10px">' +
        '<div class="row" style="align-items:flex-start">' + UI.agencyLogo(agency) +
          '<div style="min-width:0;flex:1"><div style="font-size:13px;font-weight:640;line-height:1.3">' + U.escapeHtml(agency.AgencyName) + '</div>' +
          '<div class="tiny faint">' + UI.flag(agency.Country) + ' ' + U.escapeHtml([agency.City, agency.Country].filter(Boolean).join(', ')) + ' · ' + U.escapeHtml(T.t((C.AGENCY_TYPES[C.agencyType(agency.AgencyType)] || {}).label || '')) + '</div></div>' +
          UI.badge(agency.Status || 'ACTIVE') +
        '</div>' +
        (agency.Description ? '<p class="tiny muted" style="line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + U.escapeHtml(agency.Description) + '</p>' : '') +
        '<div class="row" style="gap:14px;font-size:11px;color:var(--muted)">' +
          '<span><strong style="color:var(--text)">' + collabs.length + '</strong> agreement(s)</span>' +
          '<span><strong style="color:var(--text)">' + activities.length + '</strong> activities</span>' +
          '<span><strong style="color:var(--text)">' + pics.length + '</strong> PIC(s)</span>' +
        '</div>' +
        (agency.ContactPerson ? '<div class="tiny faint" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="' +
          U.attr(agency.ContactPerson + (agency.ContactEmail ? ' · ' + agency.ContactEmail : '')) + '">Contact: ' + U.escapeHtml(agency.ContactPerson) + '</div>' : '') +
        '<div class="row" style="gap:4px;border-top:1px solid var(--border);padding-top:9px">' +
          '<button class="link-btn" data-act="filter-agency" data-id="' + U.attr(agency.AgencyID) + '" type="button">View records</button>' +
          (canPropose && (agency.Status || 'ACTIVE') !== 'ARCHIVED'
            ? '<button class="link-btn" data-act="propose-activity" data-id="' + U.attr(agency.AgencyID) + '" type="button">' + U.escapeHtml(T.t('Propose activity')) + '</button>'
            : '') +
          (canStart && (agency.Status || 'ACTIVE') !== 'ARCHIVED'
            ? '<button class="link-btn" data-act="new-collab-for" data-id="' + U.attr(agency.AgencyID) + '" type="button">' + U.escapeHtml(T.t('Start collaboration')) + '</button>'
            : '') +
          '<span class="spacer"></span>' +
          (canManage ? '<button class="link-btn link-btn--muted" data-act="edit-agency" data-id="' + U.attr(agency.AgencyID) + '" type="button">' + U.escapeHtml(T.t('Edit')) + '</button>' : '') +
          (canManage ? '<button class="link-btn link-btn--muted" data-act="archive-agency" data-id="' + U.attr(agency.AgencyID) + '" type="button">' + (agency.Status === 'ARCHIVED' ? 'Restore' : 'Archive') + '</button>' : '') +
        '</div>' +
      '</article>';
    }).join('');

    const scopeText = selected === 'ALL'
      ? T.t('{count} partner(s) across three categories. Open a category to narrow the register.', { count: matching.length })
      : T.t('{count} partner(s) in {category}. Choose the same button again to see every category.', {
        count: agencies.length,
        category: T.t((C.AGENCY_TYPES[selected] || {}).label || '')
      });

    return '<div class="page">' +
      pageHead({
        title: 'Partners',
        sub: scopeText,
        actions: canManage ? '<button class="btn btn--primary" data-act="new-agency" type="button">' + C.icon('plus', 15) + ' ' + U.escapeHtml(T.t('Add partner')) + '</button>' : ''
      }) +
      demoBanner(state) +
      '<div class="partner-cats" role="group" aria-label="' + U.attr(T.t('Partner categories')) + '">' + categoryButtons + '</div>' +
      '<div class="toolbar"><input class="input" data-act="filter-search" id="filter-search" placeholder="Search institution, country, city…" value="' + U.attr(state.filters.search || '') + '" style="width:min(360px,60vw)">' +
        '<div class="toolbar__spacer"></div>' +
        (drill ? '<button class="btn btn--ghost btn--sm" data-act="clear-filters" type="button">Clear KPI filter</button>' : '') +
        '<span class="tiny faint">Relational key: AgencyID</span></div>' +
      (agencies.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px">' + cards + '</div>'
        : '<div class="register">' + UI.empty({ icon: 'building', title: 'No partners match', text: 'Clear the search or choose another category.' }) + '</div>') +
    '</div>';
  };

  Views.faculties = function (state) {
    if (!P.isInternal(state.session) || !P.has(state.session, 'activity.view')) return Views.executive(state);
    const ctx = D.contextData(state.session, state.data);
    const search = state.filters.search || '';
    const visibleActivityFaculties = new Set(ctx.activities.map(a => a.FacultyID));
    const faculties = U.sortBy(ctx.faculties.filter(f =>
      (state.session.role === 'SUPER_ADMIN' || f.FacultyID === state.session.facultyID ||
        (state.session.role === 'PIC' && visibleActivityFaculties.has(f.FacultyID))) &&
      U.contains([f.FacultyCode, f.FacultyName].join(' '), search)
    ), f => f.FacultyName, 'asc');
    const now = new Date();
    const metric = (count, label) =>
      '<span><strong style="color:var(--text)">' + count + '</strong> ' + U.escapeHtml(T.t(label)) + '</span>';
    const cards = faculties.map(f => {
      const assigned = ctx.activities.filter(a => a.FacultyID === f.FacultyID);
      const activities = assigned.filter(a => !D.isPotential(a));
      const statuses = activities.map(a => D.effectiveStatus(a, now));
      const agreements = new Set(assigned.map(a => a.CollaborationID).filter(Boolean));
      ctx.collaborations.forEach(c => {
        if (D.collabAssignments(c.CollaborationID, ctx).some(a => a.FacultyID === f.FacultyID)) {
          agreements.add(c.CollaborationID);
        }
      });
      const icon = UI.agencyLogo({ AgencyID: f.FacultyID, ShortName: f.FacultyCode, AgencyName: f.FacultyName });
      return '<article class="card" style="padding:14px;display:grid;gap:10px">' +
        '<div class="row" style="align-items:flex-start">' + icon +
          '<div style="min-width:0;flex:1"><h2 style="margin:0;font-size:13px;font-weight:640;line-height:1.3">' +
            U.escapeHtml(f.FacultyName) + '</h2><div class="tiny faint">' + U.escapeHtml(f.FacultyCode) + '</div></div></div>' +
        '<div class="row" style="flex-wrap:wrap;gap:6px 14px;font-size:11px;color:var(--muted)">' +
          metric(agreements.size, 'Agreements') + metric(activities.length, 'Activities') +
          metric(assigned.length - activities.length, 'Proposals') + '</div>' +
        '<div class="row" style="flex-wrap:wrap;gap:6px 14px;font-size:11px;color:var(--muted)">' +
          metric(statuses.filter(s => ['ONGOING', 'IN_PROGRESS', 'AT_RISK'].includes(s)).length, 'Ongoing') +
          metric(statuses.filter(s => s === 'COMPLETED').length, 'Completed') +
          metric(statuses.filter(s => s === 'OVERDUE').length, 'Overdue') + '</div>' +
        '<div class="row" style="border-top:1px solid var(--border);padding-top:9px">' +
          '<button class="link-btn" data-act="open-faculty-activities" data-id="' + U.attr(f.FacultyID) +
          '" type="button">' + U.escapeHtml(T.t('View activities')) + '</button></div></article>';
    }).join('');
    const searchLabel = U.attr(T.t('Search faculty or institute…'));
    return '<div class="page">' +
      pageHead({ title: 'Faculties & Institutes', sub: 'Track collaboration and activity progress across UniSZA faculties and institutes.' }) +
      demoBanner(state) +
      '<div class="toolbar"><input class="input" data-act="filter-search" id="filter-search" aria-label="' + searchLabel +
        '" placeholder="' + searchLabel + '" value="' + U.attr(search) + '" style="width:min(360px,100%)"></div>' +
      (cards ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px">' + cards + '</div>'
        : '<div class="register">' + UI.empty({ icon: 'building', title: 'No faculties or institutes match' }) + '</div>') +
    '</div>';
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Views = Views;
})();
