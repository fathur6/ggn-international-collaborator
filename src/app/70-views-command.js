/* ==========================================================================
   70 — Views: command centre, register, activities, agencies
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

  const Views = {};

  function store() { return window.SCCC.Store; }

  function pageHead(opts) {
    return '<div class="page__head">' +
      '<div><h1 class="page__title">' + U.escapeHtml(opts.title) + '</h1>' +
      (opts.sub ? '<p class="page__sub">' + U.escapeHtml(opts.sub) + '</p>' : '') + '</div>' +
      (opts.actions ? '<div class="page__actions">' + opts.actions + '</div>' : '') +
    '</div>';
  }

  function demoBanner(state) {
    if (state.source !== 'demo') return '';
    return '<div class="demo-banner">' + C.icon('info', 15) +
      '<span><strong>Demonstration data.</strong> Records marked <span class="badge badge--demo">DEMO</span> are fictional and exist only in this browser. The Türkiye 2026 records are seeded from the JAPSU report.</span>' +
      '<button class="link-btn" data-act="goto-settings" type="button">Data settings</button></div>';
  }

  function roleTitle(state) {
    const role = state.session ? state.session.role : null;
    if (role === 'FACULTY_ADMIN') return { title: 'Faculty Command Centre', sub: 'Scoped view of collaborations, activities and reporting compliance for your faculty.' };
    if (role === 'PIC') return { title: 'PIC Workspace', sub: 'Activities assigned to you, their milestones and reporting obligations.' };
    if (role === 'AGENCY_VIEWER') return { title: 'Partner Collaboration Portal', sub: 'Read-only view of collaborations between your institution and UniSZA.' };
    return { title: 'Executive Command Centre', sub: 'Institutional view of agreement verification, implementation progress and reporting compliance across UniSZA.' };
  }

  /* ============================================================ EXECUTIVE */
  Views.executive = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const k = D.globalKPIs(state.data);
    const settings = D.settings(state.data);
    const head = roleTitle(state);
    const isAgency = state.session && state.session.role === 'AGENCY_VIEWER';
    const trend = D.monthlyTrend(state.data, 12);
    const faculty = D.facultyDistribution(state.data);
    const countries = D.countryDistribution(state.data);
    const perf = D.agreementPerformance(state.data);
    const healthMap = D.healthDistribution(state.data);
    const deadlines = D.upcomingDeadlines(state.data, 6);
    const canExport = P.has(state.session, 'export.data');

    const actions = '<button class="btn" data-act="refresh" type="button">' + C.icon('refresh', 15) + ' Refresh</button>' +
      (canExport ? '<button class="btn btn--primary" data-act="export-executive" type="button">' + C.icon('download', 15) + ' Export summary</button>' : '');

    const kpiPrimary = [
      { label: 'Partner institutions', value: k.agencies, icon: 'building', note: k.agenciesTotal + ' registered', drill: { kind: 'agency', key: 'agencies' } },
      { label: 'Verified MoUs', value: k.verifiedMoU, icon: 'shield', tone: 'info', note: k.reportedMoU + ' reported, unverified', drill: { kind: 'collab', key: 'verifiedMoU' } },
      { label: 'Verified LoIs', value: k.verifiedLoI, icon: 'file', tone: 'info', note: k.reportedLoI + ' reported, unverified', drill: { kind: 'collab', key: 'verifiedLoI' } },
      { label: 'Awaiting verification', value: k.awaitingVerification, icon: 'alertCircle', tone: 'risk', note: 'Instruments to be checked by PPS', drill: { kind: 'collab', key: 'awaitingVerification' } },
      { label: 'Exploratory', value: k.exploratory, icon: 'target', tone: 'hold', note: 'Not counted as signed agreements', drill: { kind: 'collab', key: 'exploratory' } },
      { label: 'No implementation activity', value: k.withoutImplementation, icon: 'alert', tone: 'danger', note: 'Signed agreements without approved activities', drill: { kind: 'collab', key: 'withoutImplementation' } }
    ];

    const kpiImplementation = [
      { label: 'Ongoing activities', value: k.ongoing, icon: 'activity', note: 'In progress or at risk', drill: { kind: 'activity', key: 'ongoing' } },
      { label: 'Completed activities', value: k.completed, icon: 'checkCircle', note: 'Reported as delivered', drill: { kind: 'activity', key: 'completed' } },
      { label: 'Overdue activities', value: k.overdue, icon: 'clock', tone: 'danger', note: 'Past target completion date', drill: { kind: 'activity', key: 'overdue' } },
      { label: 'Without assigned PIC', value: k.withoutPic, icon: 'users', tone: 'risk', note: 'Accountability gap', drill: { kind: 'activity', key: 'withoutPic' } },
      { label: 'Without timeline', value: k.withoutTimeline, icon: 'calendar', tone: 'risk', note: 'No planned start or target date', drill: { kind: 'activity', key: 'withoutTimeline' } },
      { label: 'Outdated reports', value: k.outdatedReports, icon: 'file', tone: 'risk', note: 'No report within ' + settings.ReportFreshnessDays + ' days', drill: { kind: 'activity', key: 'outdatedReports' } },
      { label: 'Expiring soon', value: k.expiring, icon: 'alert', tone: 'risk', note: 'Within ' + settings.ExpiryWarningDays + ' days (verified)', drill: { kind: 'collab', key: 'expiring' } }
    ];

    const progressKpis = [
      { label: 'Avg. activity completion', value: k.completionRate === null ? '—' : k.completionRate + '%', note: k.completionRate === null ? 'No progress values recorded' : 'Mean of recorded progress values', icon: 'chart', drill: { kind: 'activity', key: 'withProgress' } },
      { label: 'Reporting compliance', value: k.reportingCompliance === null ? '—' : k.reportingCompliance + '%', note: 'Activities with a fresh report', icon: 'checkCircle', drill: { kind: 'activity', key: 'outdatedReports' } },
      { label: 'Verification rate', value: k.verificationRate === null ? '—' : k.verificationRate + '%', note: 'Collaborations with a verified instrument', icon: 'shield', drill: { kind: 'collab', key: 'all' } }
    ];

    const renderKpis = list => list.map(item => Kit.kpiCard({
      label: item.label, value: item.value, icon: item.icon, tone: item.tone,
      note: item.note, drill: isAgency ? null : item.drill
    })).join('');

    const facultySeries = [
      { key: 'completed', label: 'Completed', color: C.STATUS_COLOR.COMPLETED },
      { key: 'ongoing', label: 'In progress', color: C.STATUS_COLOR.IN_PROGRESS },
      { key: 'overdue', label: 'Overdue', color: C.STATUS_COLOR.OVERDUE }
    ];

    const facultyItems = faculty.map(row => {
      const acts = (state.data.activities || []).filter(a => a.FacultyID === row.faculty.FacultyID && !D.isPotential(a));
      return {
        label: row.code || row.name,
        values: {
          completed: acts.filter(a => D.effectiveStatus(a) === 'COMPLETED').length,
          ongoing: acts.filter(a => ['IN_PROGRESS', 'AT_RISK'].indexOf(D.effectiveStatus(a)) !== -1).length,
          overdue: acts.filter(a => D.effectiveStatus(a) === 'OVERDUE').length
        }
      };
    }).filter(r => r.values.completed + r.values.ongoing + r.values.overdue > 0);

    const healthItems = Object.keys(healthMap).map(key => ({
      label: (C.HEALTH[key] || {}).label || key,
      value: healthMap[key],
      color: key === 'HEALTHY' ? '#157f4a' : key === 'ATTENTION' ? '#b45309' : key === 'CRITICAL' ? '#b42318' : key === 'INACTIVE' ? '#8d9aab' : '#7c8a9c'
    }));

    const attention = ctx.collaborations.map(c => ({ collab: c, health: D.health(c, ctx, settings) }))
      .filter(x => ['CRITICAL', 'ATTENTION', 'INACTIVE'].indexOf(x.health.classification) !== -1)
      .sort((a, b) => (a.health.score === null ? 999 : a.health.score) - (b.health.score === null ? 999 : b.health.score))
      .slice(0, 5);

    return '<div class="page">' +
      pageHead({ title: head.title, sub: head.sub, actions: actions }) +
      demoBanner(state) +
      '<section class="kpi-grid" aria-label="Agreement indicators">' + renderKpis(kpiPrimary) + '</section>' +
      '<section class="kpi-grid kpi-grid--5" aria-label="Implementation and reporting indicators">' +
        renderKpis(kpiImplementation) + renderKpis(progressKpis) +
      '</section>' +

      '<div class="dash-grid" style="margin-top:14px">' +
        '<div class="card"><div class="card__head"><div><div class="card__title">Activity delivery by faculty</div>' +
          '<div class="card__sub">Completed, ongoing and overdue activities per faculty</div></div>' +
          '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="goto-reports" type="button">Analytics ' + C.icon('chevronRight', 12) + '</button></div></div>' +
          '<div class="card__body">' + (facultyItems.length ? Charts.stacked(facultyItems, facultySeries, { height: 190, ariaLabel: 'Activity delivery by faculty' }) : Charts.empty('No faculty activities recorded yet')) + '</div></div>' +

        '<div class="card"><div class="card__head"><div><div class="card__title">Collaboration distribution by country</div>' +
          '<div class="card__sub">All agreements in your scope</div></div></div>' +
          '<div class="card__body">' + Charts.donut(countries.map((c, i) => ({
            label: c.country, value: c.count, color: C.CHART_COLORS[i % C.CHART_COLORS.length]
          })), { centerLabel: 'Agreements' }) + '</div></div>' +
      '</div>' +

      '<div class="dash-grid" style="margin-top:14px">' +
        '<div class="card"><div class="card__head"><div><div class="card__title">Activity and reporting trend</div>' +
          '<div class="card__sub">Completed activities, started activities and submitted reports over 12 months</div></div></div>' +
          '<div class="card__body">' + Charts.line(trend, [
            { key: 'completed', label: 'Activities completed', color: '#157f4a' },
            { key: 'reports', label: 'Progress reports', color: '#1d4ed8' },
            { key: 'started', label: 'Activities started', color: '#b45309' }
          ], { height: 176 }) + '</div></div>' +

        '<div class="stack">' +
          '<div class="card"><div class="card__head"><div class="card__title">Collaboration health</div>' +
            '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="goto-settings" type="button">' + C.icon('sliders', 13) + ' Thresholds</button></div></div>' +
            '<div class="card__body" style="padding-top:12px">' + Charts.hbars(healthItems, { labelWidth: 82, max: ctx.collaborations.length || 1, emptyText: 'No collaborations to assess' }) + '</div></div>' +

          '<div class="card"><div class="card__head"><div class="card__title">Upcoming deadlines</div>' +
            '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="goto-timeline" type="button">Timeline ' + C.icon('chevronRight', 12) + '</button></div></div>' +
            '<div class="card__body card__body--flush" style="padding:4px 16px 8px">' +
              (deadlines.length ? '<div class="dlist">' + deadlines.map(d => {
                const st = d.status;
                return '<div class="dlist__row"><div class="dlist__main">' +
                  '<div class="dlist__title">' + U.escapeHtml(d.activity.ActivityTitle) + '</div>' +
                  '<div class="dlist__sub">' + U.escapeHtml((d.agency ? d.agency.ShortName : '') + ' · ' + U.fmtDate(d.activity.TargetCompletionDate)) + '</div>' +
                '</div><div class="dlist__side">' + UI.badge(st) +
                  '<span class="tiny ' + (d.days < 0 ? 'mono' : 'mono') + '" style="color:' + (d.days < 0 ? 'var(--st-overdue)' : 'var(--muted)') + '">' +
                  (d.days < 0 ? Math.abs(d.days) + 'd late' : d.days + 'd') + '</span></div></div>';
              }).join('') + '</div>' : UI.empty({ icon: 'calendar', title: 'No scheduled deadlines', text: 'Activities without a target completion date are excluded.' })) +
            '</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="dash-grid" style="margin-top:14px">' +
        '<div class="card"><div class="card__head"><div><div class="card__title">MoU vs LoI implementation performance</div>' +
          '<div class="card__sub">Average recorded progress and delivery status by instrument type</div></div></div>' +
          '<div class="card__body">' + (perf.some(p => p.activities) ? Charts.hbars([
            { label: 'MoU', value: perf[0].avgProgress === null ? 0 : perf[0].avgProgress, display: perf[0].avgProgress === null ? 'n/a' : perf[0].avgProgress + '%', hint: perf[0].activities + ' activities', color: C.STATUS_COLOR.IN_PROGRESS },
            { label: 'LoI', value: perf[1].avgProgress === null ? 0 : perf[1].avgProgress, display: perf[1].avgProgress === null ? 'n/a' : perf[1].avgProgress + '%', hint: perf[1].activities + ' activities', color: '#6532c9' }
          ], { labelWidth: 34, max: 100 }) : Charts.empty('No implementation activities recorded for MoU or LoI instruments')) +
          '<div class="chart-legend" style="margin-top:14px">' +
            perf.map(p => '<span class="chart-legend__item">' + (C.AGREEMENT_TYPES[p.type] || {}).label + ': <span class="chart-legend__value">' + p.count + '</span> agreements · <span class="chart-legend__value">' + p.completed + '</span> completed · <span class="chart-legend__value">' + p.overdue + '</span> overdue</span>').join('') +
          '</div></div></div>' +

        '<div class="card"><div class="card__head"><div class="card__title">Needs attention</div>' +
          '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="goto-register" type="button">Open register ' + C.icon('chevronRight', 12) + '</button></div></div>' +
          '<div class="card__body card__body--flush" style="padding:4px 16px 8px">' +
            (attention.length ? '<div class="dlist">' + attention.map(x => {
              const ag = D.agency(x.collab.AgencyID, ctx);
              return '<div class="dlist__row"><div class="dlist__main">' +
                '<div class="dlist__title">' + U.escapeHtml(x.collab.CollaborationTitle) + '</div>' +
                '<div class="dlist__sub">' + U.escapeHtml((ag ? ag.ShortName : '') + ' · ' + x.health.reason) + '</div>' +
              '</div><div class="dlist__side">' + Kit.healthInline(x.health) +
                '<button class="link-btn" data-act="open-collab" data-id="' + U.attr(x.collab.CollaborationID) + '" type="button">Open</button></div></div>';
            }).join('') + '</div>' : UI.empty({ icon: 'checkCircle', title: 'Nothing flagged', text: 'No collaboration is currently classified as critical, at risk or inactive.' })) +
          '</div></div>' +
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
        title: 'MoU & LoI Register',
        sub: filtered.total + ' collaboration(s) in your scope · agreement verification, implementation and reporting in one register.',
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
        '<td><div class="activity-cell"><div class="activity-cell__title" style="font-weight:540">' + U.escapeHtml(collab ? collab.CollaborationTitle : '—') + '</div>' +
          '<div class="tiny faint">' + U.escapeHtml(agency ? agency.AgencyName : '') + '</div></div></td>' +
        '<td>' + Kit.picCell(collab || {}, act, ctx) + '</td>' +
        '<td>' + UI.badge(status) + '</td>' +
        '<td style="min-width:120px">' + UI.progress(U.pct(act.ProgressPercentage), status) + '</td>' +
        '<td class="nowrap tiny">' + (act.TargetCompletionDate ? U.fmtDate(act.TargetCompletionDate) : '<span class="faint">Not scheduled</span>') + '</td>' +
        '<td class="nowrap tiny">' + (report ? U.fmtDate(report.ReportDate) : '<span class="faint">None</span>') + '</td>' +
        '<td><div class="row" style="gap:4px">' +
          (canEdit ? '<button class="link-btn" data-act="edit-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Update</button>' : '') +
          (P.canSubmitReport(state.session, act, ctx) ? '<button class="link-btn" data-act="report-activity" data-id="' + U.attr(act.ActivityID) + '" type="button">Report</button>' : '') +
          (collab ? '<button class="link-btn link-btn--muted" data-act="open-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">Open</button>' : '') +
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
      (acts.length ? '<div class="register"><div class="register__scroll"><table class="rtable" style="min-width:1180px"><thead><tr>' +
        '<th style="min-width:280px">ACTIVITY</th><th style="min-width:220px">COLLABORATION</th><th style="min-width:150px">PIC</th>' +
        '<th>STATUS</th><th style="min-width:130px">PROGRESS</th><th>TARGET</th><th>LAST REPORT</th><th></th>' +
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
            (collab ? '<button class="link-btn" data-act="open-collab" data-id="' + U.attr(collab.CollaborationID) + '" type="button">Open</button>' : '') + '</div></div>';
        }).join('') + '</div></div></div>' : '') +
    '</div>';
  };

  /* ============================================================== AGENCIES */
  Views.agencies = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const canManage = P.has(state.session, 'agency.manage');
    const q = (state.filters.search || '').toLowerCase();
    const agencies = U.sortBy((ctx.agencies || []).filter(a =>
      !q || U.contains([a.AgencyName, a.ShortName, a.Country, a.City, a.AgencyType].join(' '), q)
    ), a => a.AgencyName, 'asc');

    const cards = agencies.map(agency => {
      const collabs = (ctx.collaborations || []).filter(c => c.AgencyID === agency.AgencyID);
      const activities = (ctx.activities || []).filter(a => collabs.some(c => c.CollaborationID === a.CollaborationID) && !D.isPotential(a));
      const pics = U.unique(collabs.flatMap(c => D.collabPICs(c.CollaborationID, ctx).map(u => u.UserID)));
      return '<article class="card" style="padding:14px;display:grid;gap:10px">' +
        '<div class="row" style="align-items:flex-start">' + UI.agencyLogo(agency) +
          '<div style="min-width:0;flex:1"><div style="font-size:13px;font-weight:640;line-height:1.3">' + U.escapeHtml(agency.AgencyName) + '</div>' +
          '<div class="tiny faint">' + UI.flag(agency.Country) + ' ' + U.escapeHtml([agency.City, agency.Country].filter(Boolean).join(', ')) + ' · ' + U.escapeHtml((C.AGENCY_TYPES[agency.AgencyType] || {}).label || '') + '</div></div>' +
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
          '<span class="spacer"></span>' +
          (canManage ? '<button class="link-btn link-btn--muted" data-act="edit-agency" data-id="' + U.attr(agency.AgencyID) + '" type="button">Edit</button>' : '') +
          (canManage ? '<button class="link-btn link-btn--muted" data-act="archive-agency" data-id="' + U.attr(agency.AgencyID) + '" type="button">' + (agency.Status === 'ARCHIVED' ? 'Restore' : 'Archive') + '</button>' : '') +
        '</div>' +
      '</article>';
    }).join('');

    return '<div class="page">' +
      pageHead({
        title: 'Agencies',
        sub: agencies.length + ' partner institution(s). Names, categories and contacts are editable master data; relationships are held by permanent Agency IDs.',
        actions: canManage ? '<button class="btn btn--primary" data-act="new-agency" type="button">' + C.icon('plus', 15) + ' Add agency</button>' : ''
      }) +
      demoBanner(state) +
      '<div class="toolbar"><input class="input" data-act="filter-search" id="filter-search" placeholder="Search institution, country, city…" value="' + U.attr(state.filters.search || '') + '" style="width:min(360px,60vw)">' +
        '<div class="toolbar__spacer"></div><span class="tiny faint">Relational key: AgencyID</span></div>' +
      (agencies.length ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px">' + cards + '</div>'
        : '<div class="register">' + UI.empty({ icon: 'building', title: 'No agencies match', text: 'Clear the search or add a new partner institution.' }) + '</div>') +
    '</div>';
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Views = Views;
})();
