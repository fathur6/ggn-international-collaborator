/* ==========================================================================
   65 — View kit
   Shared rendering and filtering primitives used by every page.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const D = window.SCCC.Derive;
  const P = window.SCCC.Permissions;
  const UI = window.SCCC.UI;
  const Charts = window.SCCC.Charts;
  const T = window.SCCC.T;

  const Kit = {};

  /* ------------------------------------------------------------------ text */
  Kit.esc = U.escapeHtml;
  Kit.labelStatus = C.statusLabel;

  Kit.display = function (value, emptyText) {
    if (value === null || value === undefined || value === '') {
      return '<span class="faint" style="font-style:italic">' + U.escapeHtml(emptyText || 'Not recorded') + '</span>';
    }
    return U.escapeHtml(value);
  };

  Kit.relativeUpdate = function (stamp) {
    if (!stamp) return 'No updates recorded';
    return U.relative(stamp);
  };

  /* --------------------------------------------------------------- filtering */
  Kit.timelineWindow = function (ctx) {
    const dates = [];
    (ctx.activities || []).forEach(a => {
      [a.PlannedStartDate, a.ActualStartDate, a.TargetCompletionDate, a.ActualCompletionDate].forEach(d => {
        const pd = U.parseDate(d); if (pd) dates.push(pd);
      });
    });
    (ctx.collaborations || []).forEach(c => {
      [c.SigningDate, c.EffectiveDate, c.ExpiryDate].forEach(d => { const pd = U.parseDate(d); if (pd) dates.push(pd); });
    });
    const today = U.startOfDay(new Date());
    let min = dates.length ? new Date(Math.min.apply(null, dates.map(d => d.getTime()))) : U.addDays(today, -180);
    let max = dates.length ? new Date(Math.max.apply(null, dates.map(d => d.getTime()))) : U.addDays(today, 365);
    min = new Date(min.getFullYear(), min.getMonth(), 1);
    max = new Date(max.getFullYear(), max.getMonth() + 1, 1);
    if (min > today) min = U.addDays(today, -60);
    if (max < today) max = U.addDays(today, 60);
    // Pad the window by 20 days on each side so edge bars are never clipped.
    const padDays = 20;
    return { start: U.addDays(min, -padDays), end: U.addDays(max, padDays), today: today };
  };

  Kit.applyFilters = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const f = state.filters || {};
    const now = new Date();

    let collabs = ctx.collaborations.slice();
    if (f.type && f.type !== 'ALL') collabs = collabs.filter(c => c.AgreementType === f.type);
    if (f.country && f.country !== 'ALL') collabs = collabs.filter(c => {
      const ag = D.agency(c.AgencyID, ctx); return ag && ag.Country === f.country;
    });
    const faculty = f.faculty && f.faculty !== 'ALL' ? f.faculty : null;
    if (faculty) {
      const facultyActivityCollabs = new Set(ctx.activities.filter(a => a.FacultyID === faculty).map(a => a.CollaborationID));
      collabs = collabs.filter(c => facultyActivityCollabs.has(c.CollaborationID) ||
        D.collabAssignments(c.CollaborationID, ctx).some(a => a.FacultyID === faculty));
    }
    if (f.health && f.health !== 'ALL') collabs = collabs.filter(c => D.health(c, ctx, D.settings(ctx), now).classification === f.health);
    if (f.kpi && f.kpi.kind === 'collab' && f.kpi.ids) collabs = collabs.filter(c => f.kpi.ids.indexOf(c.CollaborationID) !== -1);
    if (f.search) {
      const q = f.search;
      collabs = collabs.filter(c => {
        const ag = D.agency(c.AgencyID, ctx);
        const haystack = [c.CollaborationTitle, c.ReferenceNumber, ag && ag.AgencyName, ag && ag.ShortName, ag && ag.Country,
          ...D.collabFaculties(c.CollaborationID, ctx).map(x => x.FacultyCode + ' ' + x.FacultyName),
          ...D.collabPICs(c.CollaborationID, ctx).map(x => x.FullName),
          ...D.collabActivities(c.CollaborationID, ctx).map(x => x.ActivityTitle)].join(' ');
        return U.contains(haystack, q);
      });
    }

    const collabIDs = new Set(collabs.map(c => c.CollaborationID));
    let activities = ctx.activities.filter(a => collabIDs.has(a.CollaborationID) && (!faculty || a.FacultyID === faculty));
    if (f.status && f.status !== 'ALL') activities = activities.filter(a => D.effectiveStatus(a, now) === f.status);
    if (f.classification && f.classification !== 'ALL') activities = activities.filter(a => a.ActivityClassification === f.classification);
    if (f.kpi && f.kpi.kind === 'activity' && f.kpi.ids) activities = activities.filter(a => f.kpi.ids.indexOf(a.ActivityID) !== -1);

    const activityFilterActive = (f.status && f.status !== 'ALL') || (f.classification && f.classification !== 'ALL') || (f.kpi && f.kpi.kind === 'activity');
    const activityByCollab = new Map();
    activities.forEach(a => {
      if (!activityByCollab.has(a.CollaborationID)) activityByCollab.set(a.CollaborationID, []);
      activityByCollab.get(a.CollaborationID).push(a);
    });

    if (activityFilterActive) {
      const keep = new Set(activities.map(a => a.CollaborationID));
      collabs = collabs.filter(c => keep.has(c.CollaborationID));
    }

    return {
      collabs: U.sortBy(collabs, c => {
        const ag = D.agency(c.AgencyID, ctx);
        return (ag ? ag.AgencyName : '') + '|' + c.CollaborationTitle;
      }, 'asc'),
      activityByCollab: activityByCollab,
      activities: activities,
      ctx: ctx,
      activityFilterActive: activityFilterActive,
      total: collabs.length
    };
  };

  Kit.activeFilterCount = function (filters) {
    let n = 0;
    ['type', 'status', 'faculty', 'country', 'classification', 'health'].forEach(k => {
      if (filters[k] && filters[k] !== 'ALL') n++;
    });
    if (filters.search) n++;
    if (filters.kpi) n++;
    return n;
  };

  /* --------------------------------------------------------------- KPI card */
  Kit.kpiCard = function (opts) {
    const o = opts || {};
    const tone = o.tone ? ' data-tone="' + o.tone + '"' : '';
    const value = o.value === null || o.value === undefined ? '—' : o.value;
    const attrs = o.drill
      ? ' data-act="drill" data-key="' + U.attr(o.drill.key || '') + '" data-kind="' + U.attr(o.drill.kind || 'collab') + '" data-label="' + U.attr(o.label) + '"'
      : '';
    return '<button class="kpi' + (o.drill ? '' : ' is-quiet') + '" type="button"' + attrs + ' title="' + U.attr(o.title || o.label) + '">' +
      '<span class="kpi__top"><span class="kpi__label">' + U.escapeHtml(o.label) + '</span>' +
      (o.icon ? '<span class="kpi__icon"' + tone + '>' + C.icon(o.icon, 13) + '</span>' : '') + '</span>' +
      '<span class="kpi__value">' + U.escapeHtml(String(value)) + (o.suffix ? '<small>' + U.escapeHtml(o.suffix) + '</small>' : '') + '</span>' +
      '<span class="kpi__foot">' + (o.note ? '<span>' + U.escapeHtml(o.note) + '</span>' : '') +
      (o.spark ? Charts.spark(o.spark, { color: o.sparkColor }) : '') + '</span>' +
    '</button>';
  };

  /* ------------------------------------------------------------ table cells */
  Kit.agencyCell = function (agency, collab) {
    if (!agency) return '<span class="faint">Agency not recorded</span>';
    return '<div class="agency-cell">' + UI.agencyLogo(agency) +
      '<div style="min-width:0">' +
        '<div class="agency-cell__name">' + U.escapeHtml(agency.AgencyName) + '</div>' +
        '<div class="agency-cell__meta">' +
          (UI.flag(agency.Country) ? '<span class="agency-cell__flag">' + UI.flag(agency.Country) + '</span>' : '') +
          '<span>' + U.escapeHtml(agency.Country || 'Country not recorded') + '</span>' +
          '<span>·</span><span>' + U.escapeHtml((C.AGENCY_TYPES[C.agencyType(agency.AgencyType)] || {}).label || 'Agency') + '</span>' +
          (agency.Status === 'ARCHIVED' ? ' <span class="badge" data-status="ARCHIVED">Archived</span>' : '') +
          (collab ? UI.demoChip(collab) : '') +
        '</div>' +
      '</div></div>';
  };

  Kit.picCell = function (collab, activity, ctx) {
    const facultyIDs = activity ? (activity.FacultyID ? [activity.FacultyID] : []) : D.collabAssignments(collab.CollaborationID, ctx).map(a => a.FacultyID);
    const faculties = U.unique(facultyIDs).map(id => D.faculty(id, ctx)).filter(Boolean);
    const pics = activity ? D.activityPICs(activity.ActivityID, ctx) : D.collabPICs(collab.CollaborationID, ctx);
    const facultyHtml = faculties.length
      ? faculties.slice(0, 3).map(f => '<span class="badge" style="background:var(--surface-3);color:var(--text-2)" title="' + U.attr(f.FacultyName) + '">' + U.escapeHtml(f.FacultyCode || f.FacultyName) + '</span>').join('') +
        (faculties.length > 3 ? '<span class="badge">+' + (faculties.length - 3) + '</span>' : '')
      : '<span class="pic-cell__warn">' + C.icon('alertCircle', 12) + ' Faculty not assigned</span>';

    return '<div class="pic-cell">' +
      '<div class="pic-cell__faculty">' + facultyHtml + '</div>' +
      '<div class="pic-cell__person">' + UI.avatarStack(pics, 2) +
        (pics.length ? '<span title="' + U.attr(pics.map(p => p.FullName).join(', ')) + '">' + U.escapeHtml(pics[0].FullName) + (pics.length > 1 ? ' +' + (pics.length - 1) : '') + '</span>' : '') +
      '</div>' +
    '</div>';
  };

  Kit.healthInline = function (health) {
    const meta = C.HEALTH[health.classification] || { label: health.classification, tone: 'muted' };
    return '<span class="badge" data-status="' + U.attr(health.classification) + '" title="' + U.attr(health.reason) + '">' +
      '<span class="badge__dot"></span>' + U.escapeHtml(meta.label) + '</span>';
  };

  /* ----------------------------------------------------------------- gantt */
  Kit.ganttMarkup = function (items, opts) {
    const options = opts || {};
    const start = options.start; const end = options.end;
    const span = Math.max(end - start, 1);
    const day = 86400000;
    const pxPerDay = options.pxPerDay || Math.max(1.2, Math.min(12, 980 / (span / day)));
    const days = Math.ceil(span / day);
    const trackWidth = Math.round(days * pxPerDay);
    const labelWidth = options.labelWidth || 260;

    const months = [];
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor < end) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      const s = Math.max(cursor, start);
      const e = Math.min(next, end);
      const left = ((s - start) / span) * trackWidth;
      const width = Math.max(((e - s) / span) * trackWidth, 1);
      months.push({
        label: U.MONTHS_SHORT[cursor.getMonth()] + (cursor.getMonth() === 0 ? ' ' + cursor.getFullYear() : ''),
        left: left, width: width,
        sub: ''
      });
      cursor = next;
    }

    const head = '<div class="gantt__head">' +
      '<div class="gantt__head-left" style="width:' + labelWidth + 'px"><div style="padding:0 10px 6px"><span class="tiny faint">' + U.escapeHtml(options.labelHeading || 'Collaboration / activity') + '</span></div></div>' +
      '<div class="gantt__head-scale" style="width:' + trackWidth + 'px">' +
        months.map(m => '<div class="gantt__month" style="left:' + m.left + 'px;width:' + m.width + 'px">' + U.escapeHtml(m.label) + '</div>' +
          (m.sub ? '<div class="gantt__sub" style="left:' + m.left + 'px;width:' + (m.width / 2) + 'px">' + m.sub + '</div>' +
            '<div class="gantt__sub" style="left:' + (m.left + m.width / 2) + 'px;width:' + (m.width / 2) + 'px"></div>' : '')).join('') +
      '</div>' +
    '</div>';

    const rows = items.map(item => {
      if (item.type === 'group') {
        return '<div class="gantt__row is-group">' +
          '<div class="gantt__label" style="width:' + labelWidth + 'px">' +
            '<div style="min-width:0"><div class="gantt__label-title">' + U.escapeHtml(item.title) + '</div>' +
            '<div class="gantt__label-meta">' + U.escapeHtml(item.meta || '') + '</div></div>' +
          '</div>' +
          '<div class="gantt__track" style="width:' + trackWidth + 'px">' +
            '<div class="gantt__grid">' + gridLines(start, end, trackWidth, pxPerDay) + '</div>' +
            (item.expiry ? '<div class="gantt__expiry" style="left:' + offsetPx(U.parseDate(item.expiry), start, span, trackWidth) + 'px" title="Agreement expiry ' + U.attr(U.fmtDate(item.expiry)) + '"></div>' : '') +
          '</div>' +
        '</div>';
      }
      const act = item.activity;
      const plannedStart = U.parseDate(act.PlannedStartDate || act.ActualStartDate);
      const target = U.parseDate(act.TargetCompletionDate || act.ActualCompletionDate);
      const status = D.effectiveStatus(act);
      const progress = U.pct(act.ProgressPercentage);
      let bar = '';
      if (plannedStart || target) {
        const s = plannedStart || target;
        const e = target || plannedStart;
        const left = offsetPx(s, start, span, trackWidth);
        const width = Math.max(offsetPx(e, start, span, trackWidth) - left, 4);
        const instantaneous = width < 14;
        const tip = U.attr(act.ActivityTitle + ' · ' + U.fmtDate(s) + (instantaneous ? '' : ' → ' + U.fmtDate(e)));
        bar = instantaneous
          ? '<div class="gantt__point" data-status="' + U.attr(status) + '" data-act="open-activity" data-id="' + U.attr(act.ActivityID) + '" style="left:' + left + 'px" title="' + tip + '"></div>' +
            '<div class="gantt__bar-label" style="left:' + (left + 10) + 'px">' + U.fmtShort(s) + (progress === null ? '' : ' · ' + progress + '%') + '</div>'
          : '<div class="gantt__bar" data-status="' + U.attr(status) + '" data-act="open-activity" data-id="' + U.attr(act.ActivityID) + '" style="left:' + left + 'px;width:' + width + 'px" title="' + tip + '">' +
              '<div class="gantt__bar-fill" style="width:' + (progress === null ? 100 : progress) + '%;opacity:' + (progress === null ? 0.22 : 0.9) + '"></div>' +
            '</div>' +
            '<div class="gantt__bar-label" style="left:' + (left + width + 6) + 'px">' + (progress === null ? 'no progress' : progress + '%') + '</div>';
      }
      const unscheduled = (!plannedStart && !target)
        ? '<div class="gantt__bar-label" style="left:8px;color:var(--faint);font-style:italic">Not yet scheduled</div>'
        : '';
      const milestones = (item.milestones || []).map(ms => {
        const d = U.parseDate(ms.ActualDate || ms.TargetDate);
        if (!d) return '';
        const msStatus = ms.MilestoneStatus === 'COMPLETED' ? 'COMPLETED' : (U.parseDate(ms.TargetDate) < new Date() && ms.MilestoneStatus !== 'COMPLETED' ? 'OVERDUE' : (ms.MilestoneStatus || 'NOT_STARTED'));
        return '<div class="gantt__milestone" data-ms="' + U.attr(msStatus) + '" style="left:' + offsetPx(d, start, span, trackWidth) + 'px" title="' + U.attr(ms.MilestoneTitle + ' · ' + U.fmtDate(d) + ' · ' + C.statusLabel(msStatus)) + '"></div>';
      }).join('');

      return '<div class="gantt__row">' +
        '<div class="gantt__label" style="width:' + labelWidth + 'px">' +
          '<span class="badge" data-status="' + U.attr(status) + '" style="flex:0 0 auto">' + U.escapeHtml((C.ACTIVITY_STATUS[status] || {}).label || status) + '</span>' +
          '<div style="min-width:0"><div class="gantt__label-title">' + U.escapeHtml(act.ActivityTitle) + '</div>' +
          '<div class="gantt__label-meta">' + U.escapeHtml([D.facultyCode(act.FacultyID, options.ctx) || 'Unassigned', act.ActivityClassification === 'IMPLEMENTATION' ? 'Implementation' : (C.ACTIVITY_CLASSIFICATION[act.ActivityClassification] || {}).short || ''].filter(Boolean).join(' · ')) + '</div></div>' +
        '</div>' +
        '<div class="gantt__track" style="width:' + trackWidth + 'px">' +
          '<div class="gantt__grid">' + gridLines(start, end, trackWidth, pxPerDay) + '</div>' +
          unscheduled + bar + milestones +
        '</div>' +
      '</div>';
    }).join('');

    const today = U.startOfDay(options.today || new Date());
    const todayLine = today >= start && today < end
      ? '<div class="gantt__today" style="left:' + (labelWidth + offsetPx(today, start, span, trackWidth)) + 'px"></div>'
      : '';

    return '<div class="gantt"><div class="gantt__scroller"><div class="gantt__inner" data-label-width="' + labelWidth + '">' +
      head + '<div class="gantt__rows" style="position:relative">' + todayLine + rows + '</div>' +
    '</div></div></div>';
  };

  function offsetPx(date, start, span, trackWidth) {
    if (!date) return 0;
    return Math.round(((date - start) / span) * trackWidth);
  }

  function gridLines(start, end, trackWidth, pxPerDay) {
    const span = end - start;
    const monthLines = [];
    let cursor = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    while (cursor < end) {
      const left = Math.round(((cursor - start) / span) * trackWidth);
      monthLines.push('<div class="gantt__gridline" style="left:' + left + 'px"></div>');
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return monthLines.join('');
  }

  /* -------------------------------------------------------------- calendar */
  Kit.calendarMarkup = function (monthDate, events, opts) {
    const options = opts || {};
    const monthStart = U.startOfMonth(monthDate);
    const monthEnd = U.endOfMonth(monthDate);
    const gridStart = U.addDays(monthStart, -((monthStart.getDay() + 6) % 7));
    const cells = [];
    let cursor = gridStart;
    const todayIso = U.today();

    for (let i = 0; i < 42; i++) {
      const iso = U.toIsoDate(cursor);
      const dayEvents = events.filter(e => e.date === iso);
      const isOut = cursor < monthStart || cursor > monthEnd;
      cells.push('<div class="calendar__cell' + (isOut ? ' is-out' : '') + (iso === todayIso ? ' is-today' : '') + '">' +
        '<div class="calendar__day">' + cursor.getDate() + (iso === todayIso ? '<span class="badge badge--demo" style="background:var(--brand-tint);color:var(--brand)">Today</span>' : '') + '</div>' +
        dayEvents.slice(0, 3).map(e => '<div class="calendar__event" data-status="' + U.attr(e.status) + '" data-act="open-activity" data-id="' + U.attr(e.id) + '" title="' + U.attr(e.title + ' · ' + e.detail) + '">' + U.escapeHtml(e.title) + '</div>').join('') +
        (dayEvents.length > 3 ? '<div class="tiny faint">+' + (dayEvents.length - 3) + ' more</div>' : '') +
      '</div>');
      cursor = U.addDays(cursor, 1);
    }

    return '<div class="calendar">' +
      '<div class="calendar__head">' +
        '<button class="icon-btn" data-act="cal-prev" type="button" aria-label="Previous month">' + C.icon('chevronLeft', 16) + '</button>' +
        '<strong style="font-size:13px">' + U.escapeHtml(U.MONTHS_LONG[monthDate.getMonth()] + ' ' + monthDate.getFullYear()) + '</strong>' +
        '<button class="icon-btn" data-act="cal-next" type="button" aria-label="Next month">' + C.icon('chevronRight', 16) + '</button>' +
        '<button class="btn btn--sm" data-act="cal-today" type="button" style="margin-left:auto">Today</button>' +
        '<span class="tiny faint">' + events.length + ' scheduled item(s)</span>' +
      '</div>' +
      '<div class="calendar__grid">' +
        ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'].map(d => '<div class="calendar__dow">' + d + '</div>').join('') +
        cells.join('') +
      '</div>' +
    '</div>';
  };

  Kit.calendarEvents = function (ctx) {
    const out = [];
    (ctx.activities || []).forEach(a => {
      if (a.TargetCompletionDate) {
        const collab = (ctx.collaborations || []).find(c => c.CollaborationID === a.CollaborationID);
        out.push({
          id: a.ActivityID, date: U.toIsoDate(a.TargetCompletionDate),
          title: a.ActivityTitle.length > 42 ? a.ActivityTitle.slice(0, 40) + '…' : a.ActivityTitle,
          title2: a.ActivityTitle,
          detail: 'target completion',
          status: D.effectiveStatus(a),
          collab: collab
        });
      }
    });
    (ctx.collaborations || []).forEach(c => {
      const d = U.toIsoDate(c.ExpiryDate);
      if (d) out.push({ id: c.CollaborationID, date: d, title: 'Expiry · ' + c.CollaborationTitle.slice(0, 32), detail: 'agreement expiry', status: 'ON_HOLD', collab: c });
    });
    return out;
  };

  /* --------------------------------------------------------------- toolbar */
  Kit.filterBar = function (state, ctx, mode) {
    const f = state.filters || {};
    const faculties = (ctx.faculties || []).filter(fac => fac.Status !== 'INACTIVE');
    const countries = U.unique((ctx.agencies || []).map(a => a.Country)).sort();
    const showRecordFilters = mode !== 'agencies';

    const typeChips = [['ALL', 'All'], ['MOU', 'MoU'], ['LOI', 'LoI'], ['EXPLORATORY', 'Exploratory']]
      .map(([value, label]) => '<button class="chip' + (f.type === value ? ' is-active' : '') + '" data-act="filter-type" data-value="' + value + '" type="button">' + label + '</button>')
      .join('');

    const statusOptions = Object.keys(C.ACTIVITY_STATUS).map(k => ({ value: k, label: C.ACTIVITY_STATUS[k].label }));

    return '<div class="toolbar">' +
      '<div class="toolbar__group toolbar__group--search">' +
        '<label class="sr-only" for="filter-search">Search records</label>' +
        C.icon('search', 15) +
        '<input class="input" id="filter-search" data-act="filter-search" placeholder="Search agency, activity, PIC, reference…" value="' + U.attr(f.search || '') + '" aria-label="Search records">' +
      '</div>' +
      (showRecordFilters ? '<div class="toolbar__group">' + typeChips + '</div>' : '') +
      '<div class="toolbar__spacer"></div>' +
      '<div class="toolbar__group toolbar__group--filters">' +
        '<select class="select" data-act="filter-status" aria-label="Filter by status">' +
          '<option value="ALL">All statuses</option>' +
          statusOptions.map(o => '<option value="' + U.attr(o.value) + '"' + (f.status === o.value ? ' selected' : '') + '>' + U.escapeHtml(o.label) + '</option>').join('') +
        '</select>' +
        (showRecordFilters
          ? '<select class="select" data-act="filter-faculty" aria-label="Filter by faculty">' +
              '<option value="ALL">All faculties</option>' +
              faculties.map(fac => '<option value="' + U.attr(fac.FacultyID) + '"' + (f.faculty === fac.FacultyID ? ' selected' : '') + '>' + U.escapeHtml((fac.FacultyCode || '') + ' — ' + fac.FacultyName) + '</option>').join('') +
            '</select>' +
            '<select class="select" data-act="filter-country" aria-label="Filter by country">' +
              '<option value="ALL">All countries</option>' +
              countries.map(c => '<option value="' + U.attr(c) + '"' + (f.country === c ? ' selected' : '') + '>' + U.escapeHtml(c) + '</option>').join('') +
            '</select>'
          : '') +
        '<button class="btn btn--ghost btn--sm" data-act="clear-filters" type="button" title="Clear all filters">' + C.icon('x', 13) + ' Clear</button>' +
        (P.has(state.session, 'export.data') ? '<button class="btn btn--sm" data-act="export-csv" type="button" title="Export the current authorised view to CSV">' + C.icon('download', 13) + ' CSV</button>' : '') +
      '</div>' +
    '</div>' +
    (f.kpi ? '<div class="demo-banner" style="background:var(--brand-tint);border-color:var(--brand-tint-2);color:var(--brand-ink)">' +
      C.icon('filter', 15) + '<span>Filtered view: <strong>' + U.escapeHtml(f.kpi.label || 'KPI drill-down') + '</strong> · ' + (f.kpi.ids || []).length + ' record(s)</span>' +
      '<button class="link-btn" data-act="clear-filters" type="button">Clear</button></div>' : '');
  };

  /* ---------------------------------------------------------- register rows */
  Kit.registerMarkup = function (state, filtered) {
    const ctx = filtered.ctx;
    const win = Kit.timelineWindow(ctx);
    const now = new Date();
    const settings = D.settings(state.data);
    const canEdit = P.has(state.session, 'collab.edit');
    const canCreateActivity = P.has(state.session, 'activity.create');

    if (!filtered.collabs.length) {
      return '<div class="register">' + UI.empty({
        icon: 'search',
        title: 'No collaborations match the current filters',
        text: 'Adjust the filters or clear the search to see all records in your scope.',
        action: '<button class="btn btn--sm" data-act="clear-filters" type="button">Clear filters</button>'
      }) + '</div>';
    }

    const scaleTicks = (function () {
      const span = win.end - win.start;
      const positions = [8, 29, 50, 71, 92];
      return positions.map(pct => {
        const d = new Date(win.start.getTime() + (span * pct) / 100);
        return '<span class="mini-gantt__tick" style="left:' + pct + '%">' +
          U.escapeHtml(U.MONTHS_SHORT[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2)) + '</span>';
      }).join('');
    })();

    const rows = filtered.collabs.map(collab => {
      const agency = D.agency(collab.AgencyID, ctx);
      const acts = filtered.activityByCollab.get(collab.CollaborationID) || [];
      const expanded = !!state.expanded[collab.CollaborationID];
      const health = D.health(collab, ctx, settings, now);
      const progress = D.collabProgress(collab.CollaborationID, ctx);
      const implementation = D.collabActivities(collab.CollaborationID, ctx).filter(D.isImplementation).length;
      const latest = (function () {
        const stamps = [collab.UpdatedAt].concat(acts.map(a => a.UpdatedAt))
          .concat((ctx.reports || []).filter(r => acts.some(a => a.ActivityID === r.ActivityID)).map(r => r.CreatedAt || r.ReportDate));
        const parsed = stamps.map(U.parseDate).filter(Boolean);
        return parsed.length ? new Date(Math.max.apply(null, parsed.map(d => d.getTime()))) : null;
      })();
      const expiresIn = health.daysToExpiry;

      const overallStart = acts.map(a => U.parseDate(a.PlannedStartDate || a.ActualStartDate)).filter(Boolean);
      const overallEnd = acts.map(a => U.parseDate(a.TargetCompletionDate || a.ActualCompletionDate)).filter(Boolean);
      const pseudoActivity = {
        PlannedStartDate: overallStart.length ? new Date(Math.min.apply(null, overallStart.map(d => d.getTime()))) : collab.SigningDate,
        TargetCompletionDate: overallEnd.length ? new Date(Math.max.apply(null, overallEnd.map(d => d.getTime()))) : collab.ExpiryDate,
        ProgressPercentage: progress,
        _effectiveStatus: health.classification === 'NOT_ASSESSED' ? 'NOT_STARTED' : (progress === 100 ? 'COMPLETED' : 'IN_PROGRESS')
      };

      let row = '<tr class="collab-row' + (expanded ? ' is-expanded' : '') + '" data-act="toggle-row" data-id="' + U.attr(collab.CollaborationID) + '">' +
        '<td class="col-agency">' + Kit.agencyCell(agency, collab) + '</td>' +
        '<td class="col-activity"><div class="activity-cell">' +
          '<div class="activity-cell__title"><span class="caret' + (expanded ? ' is-open' : '') + '">' + C.icon('chevronRight', 13) + '</span>' +
            '<span>' + U.escapeHtml(collab.CollaborationTitle) + '</span></div>' +
          '<div class="activity-cell__meta">' + UI.typeBadge(collab.AgreementType) + UI.badge(collab.AgreementStatus) + UI.verificationChip(collab.VerificationStatus) +
            (collab.ReferenceNumber ? '<span class="activity-cell__ref">' + U.escapeHtml(collab.ReferenceNumber) + '</span>' : '') +
          '</div>' +
        '</div></td>' +
        '<td class="col-pic">' + Kit.picCell(collab, null, ctx) + '</td>' +
        '<td class="col-timeline">' +
          '<div class="row" style="justify-content:space-between;gap:8px;margin-bottom:5px">' +
            Kit.healthInline(health) +
            '<span class="tiny faint">' + (implementation ? implementation + ' impl.' : 'No implementation') +
              (expiresIn !== null ? ' · ' + (expiresIn < 0 ? 'expired' : expiresIn + 'd left') : '') + '</span>' +
          '</div>' +
          Charts.miniGantt(pseudoActivity, win.start, win.end, U.today()) +
          '<div class="mini-gantt__meta" style="margin-top:4px">' +
            '<span>' + U.escapeHtml(Kit.relativeUpdate(latest)) + '</span>' +
            '<span class="dotsep"></span>' +
            '<span>' + acts.length + ' ' + U.plural(acts.length, 'activity', 'activities') + '</span>' +
            '<span class="spacer"></span>' +
            '<button class="link-btn" data-act="open-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + U.escapeHtml(T.t('Open')) + '</button>' +
            (canEdit ? '<button class="link-btn link-btn--muted" data-act="edit-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + U.escapeHtml(T.t('Edit')) + '</button>' : '') +
            (canCreateActivity ? '<button class="link-btn link-btn--muted" data-act="new-activity" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + U.escapeHtml(T.t('+ Activity')) + '</button>' : '') +
          '</div>' +
        '</td>' +
      '</tr>';

      if (expanded) {
        const focusId = state.filters && state.filters.highlight;
        if (!acts.length) {
          row += '<tr class="act-row"><td colspan="4" style="padding-left:34px">' +
            '<div class="row" style="gap:8px;color:var(--muted);font-size:11.5px">' + C.icon('info', 14) +
            '<span>No approved implementation activities recorded. Potential areas and exploratory discussions are not counted as implementation.</span>' +
            (canCreateActivity ? '<button class="link-btn" data-act="new-activity" data-id="' + U.attr(collab.CollaborationID) + '" type="button">Create activity</button>' : '') +
            '</div></td></tr>';
        }
        acts.forEach(act => {
          const status = D.effectiveStatus(act, now);
          const actPics = D.activityPICs(act.ActivityID, ctx);
          const faculty = D.faculty(act.FacultyID, ctx);
          const canEditAct = P.canEditActivity(state.session, act, ctx);
          row += '<tr class="act-row' + (focusId === act.ActivityID ? ' is-selected' : '') + '">' +
            '<td class="col-agency"><span class="tiny faint mono" style="padding-left:22px">' + U.escapeHtml(act.ActivityID) + '</span></td>' +
            '<td class="col-activity"><div class="activity-cell" style="padding-left:22px">' +
              '<div class="activity-cell__title"><span style="font-size:12px">' + U.escapeHtml(act.ActivityTitle) + '</span></div>' +
              '<div class="activity-cell__meta">' + UI.classificationChip(act.ActivityClassification) + UI.badge(status) +
                '<span class="tiny faint">' + U.escapeHtml((C.ACTIVITY_CATEGORIES[act.ActivityCategory] || act.ActivityCategory || '')) + '</span>' +
                UI.demoChip(act) +
              '</div>' +
            '</div></td>' +
            '<td class="col-pic"><div class="pic-cell">' +
              '<div class="pic-cell__faculty">' + (faculty ? '<span class="badge" style="background:var(--surface-3);color:var(--text-2)" title="' + U.attr(faculty.FacultyName) + '">' + U.escapeHtml(faculty.FacultyCode) + '</span>' : '<span class="pic-cell__warn">' + C.icon('alertCircle', 12) + ' No faculty</span>') + '</div>' +
              '<div class="pic-cell__person">' + UI.avatarStack(actPics, 2) + (actPics.length ? '<span>' + U.escapeHtml(actPics[0].FullName) + '</span>' : '') + '</div>' +
            '</div></td>' +
            '<td class="col-timeline">' +
              Charts.miniGantt(Object.assign({}, act, { _effectiveStatus: status }), win.start, win.end, U.today()) +
              '<div class="mini-gantt__meta" style="margin-top:4px">' +
                '<span>' + U.escapeHtml(D.latestReport(act.ActivityID, ctx.reports) ? 'Report ' + U.fmtDate(D.latestReport(act.ActivityID, ctx.reports).ReportDate) : 'No report') + '</span>' +
                '<span class="spacer"></span>' +
                (canEditAct ? '<button class="link-btn" data-act="edit-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Update</button>' : '') +
                (P.canSubmitReport(state.session, act, ctx) ? '<button class="link-btn" data-act="report-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Report</button>' : '') +
              '</div>' +
            '</td>' +
          '</tr>';
        });
      }
      return row;
    }).join('');

    const table = '<div class="register">' +
      '<div class="register__scroll">' +
        '<table class="rtable sticky-3 rtable--frozen">' +
          '<thead><tr>' +
            '<th class="col-agency">' + U.escapeHtml(T.t('Agency')) + '</th>' +
            '<th class="col-activity">' + U.escapeHtml(T.t('Activity')) + '</th>' +
            '<th class="col-pic">' + U.escapeHtml(T.t('PIC')) + '</th>' +
            '<th class="col-timeline"><span class="th-timeline"><span class="th-timeline__label">TIMELINE</span>' +
              '<span class="mini-gantt__scale">' + scaleTicks + '</span></span></th>' +
          '</tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>' +
      Kit.mobileCards(state, filtered, win) +
    '</div>';

    return table;
  };

  Kit.mobileCards = function (state, filtered, win) {
    const ctx = filtered.ctx;
    const now = new Date();
    const settings = D.settings(state.data);
    const cards = filtered.collabs.map(collab => {
      const agency = D.agency(collab.AgencyID, ctx);
      const acts = filtered.activityByCollab.get(collab.CollaborationID) || [];
      const health = D.health(collab, ctx, settings, now);
      const progress = D.collabProgress(collab.CollaborationID, ctx);
      return '<article class="mcard">' +
        '<div class="mcard__head">' + UI.agencyLogo(agency) +
          '<div style="min-width:0"><div class="mcard__title">' + U.escapeHtml(collab.CollaborationTitle) + '</div>' +
          '<div class="tiny faint">' + U.escapeHtml((agency && agency.AgencyName) || '') + ' · ' + U.escapeHtml((agency && agency.Country) || '') + '</div></div>' +
        '</div>' +
        '<div class="row row--wrap" style="gap:5px">' + UI.typeBadge(collab.AgreementType) + UI.badge(collab.AgreementStatus) + Kit.healthInline(health) + '</div>' +
        '<div class="mcard__grid">' +
          '<div><div class="mcard__label">PIC</div><div class="mcard__value">' + Kit.picCell(collab, null, ctx) + '</div></div>' +
          '<div><div class="mcard__label">Progress</div><div class="mcard__value">' + UI.progress(progress, 'IN_PROGRESS') + '</div></div>' +
          '<div><div class="mcard__label">Activities</div><div class="mcard__value">' + acts.length + ' · ' + acts.filter(a => D.effectiveStatus(a, now) === 'COMPLETED').length + ' completed</div></div>' +
          '<div><div class="mcard__label">Latest report</div><div class="mcard__value">' + U.escapeHtml(health.latestReportDate ? U.fmtDate(health.latestReportDate) : 'None') + '</div></div>' +
        '</div>' +
        Charts.miniGantt({ PlannedStartDate: acts.length ? acts[0].PlannedStartDate : collab.SigningDate, TargetCompletionDate: collab.ExpiryDate || (acts[0] && acts[0].TargetCompletionDate), ProgressPercentage: progress, _effectiveStatus: 'IN_PROGRESS' }, win.start, win.end, U.today()) +
        '<div class="mcard__foot">' +
          '<span class="tiny faint">' + U.escapeHtml(Kit.relativeUpdate(collab.UpdatedAt)) + '</span>' +
          '<span class="mcard__acts">' +
            '<button class="btn btn--sm" data-act="open-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">' + U.escapeHtml(T.t('Open')) + '</button>' +
          '</span>' +
        '</div>' +
      '</article>';
    }).join('');
    return '<div class="mcards">' + (cards || UI.empty({ title: 'No records', text: 'No collaborations match the current filters.' })) + '</div>';
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Kit = Kit;
})();
