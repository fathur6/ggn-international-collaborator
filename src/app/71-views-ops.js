/* ==========================================================================
   71 — Views: timeline, analytics, notifications, users, settings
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
  const Views = window.SCCC.Views;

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
      '<span><strong>' + U.escapeHtml(T.t('Demonstration data.')) + '</strong> ' + U.escapeHtml(T.t('Records marked DEMO are fictional and stored only in this browser.')) + '</span></div>';
  }

  /**
   * Every collaboration lands in exactly one agreement bucket, so the donut
   * always reconciles with the register count.
   */
  function agreementMix(ctx) {
    const collabs = ctx.collaborations || [];
    const signed = c => !!(C.AGREEMENT_STATUS[c.AgreementStatus] || {}).signed;
    const verified = c => c.VerificationStatus === 'VERIFIED';
    const isExploratory = c => c.AgreementType === 'EXPLORATORY' || c.AgreementStatus === 'EXPLORATORY';
    const closed = c => ['EXPIRED', 'TERMINATED', 'ARCHIVED'].indexOf(c.AgreementStatus) !== -1;

    const buckets = [
      { label: 'Verified MoU', color: '#157f4a', test: c => c.AgreementType === 'MOU' && signed(c) && verified(c) },
      { label: 'Reported MoU', color: '#1d4ed8', test: c => c.AgreementType === 'MOU' && signed(c) && !verified(c) },
      { label: 'Verified LoI', color: '#0f766e', test: c => c.AgreementType === 'LOI' && signed(c) && verified(c) },
      { label: 'Reported LoI', color: '#6532c9', test: c => c.AgreementType === 'LOI' && signed(c) && !verified(c) },
      { label: 'Drafting / pending', color: '#b45309', test: c => !isExploratory(c) && !signed(c) && !closed(c) },
      { label: 'Exploratory', color: '#94a3b8', test: c => isExploratory(c) && !closed(c) },
      { label: 'Expired / closed', color: '#64748b', test: c => closed(c) }
    ];

    const counts = buckets.map(b => ({ label: b.label, color: b.color, value: collabs.filter(b.test).length }));
    const assigned = counts.reduce((acc, b) => acc + b.value, 0);
    const unassigned = collabs.length - assigned;
    if (unassigned > 0) counts.push({ label: 'Other', color: '#cbd5e1', value: unassigned });
    return counts.filter(b => b.value > 0);
  }

  /* ============================================================== TIMELINE */
  Views.timeline = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const zoom = state.timelineZoom || 'monthly';
    const filtered = Kit.applyFilters(state);
    const win = Kit.timelineWindow(ctx);
    const now = win.today;

    if (zoom === 'monthly') win.start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    if (zoom === 'quarterly') win.start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    if (zoom === 'annual') win.start = new Date(now.getFullYear(), now.getMonth() - 8, 1);
    win.end = zoom === 'monthly' ? new Date(now.getFullYear(), now.getMonth() + 4, 1)
      : zoom === 'quarterly' ? new Date(now.getFullYear(), now.getMonth() + 8, 1)
        : new Date(now.getFullYear(), now.getMonth() + 16, 1);

    const px = zoom === 'monthly' ? 5.2 : zoom === 'quarterly' ? 2.5 : 1.2;

    const items = [];
    filtered.collabs.forEach(collab => {
      const acts = filtered.activityByCollab.get(collab.CollaborationID) || [];
      if (!acts.length) return;
      const agency = D.agency(collab.AgencyID, ctx);
      items.push({
        type: 'group',
        title: collab.CollaborationTitle,
        meta: [(agency ? agency.ShortName : ''), (C.AGREEMENT_TYPES[collab.AgreementType] || {}).label, collab.ExpiryDate ? 'expires ' + U.fmtDate(collab.ExpiryDate) : 'no expiry recorded'].join(' · '),
        expiry: collab.ExpiryDate
      });
      acts.forEach(act => items.push({
        type: 'activity', activity: act, ctx: ctx,
        milestones: (ctx.milestones || []).filter(m => m.ActivityID === act.ActivityID)
      }));
    });

    return '<div class="page">' +
      pageHead({
        title: 'Timeline',
        sub: 'MoU/LoI validity, activity schedules, milestones and live progress. Overdue status is recalculated on every render.',
        actions: '<div class="seg">' +
          [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['annual', 'Annual']].map(([v, label]) =>
            '<button class="' + (zoom === v ? 'is-active' : '') + '" data-act="timeline-zoom" data-zoom="' + v + '" type="button">' + label + '</button>').join('') +
          '</div><button class="btn" data-act="export-timeline" type="button">' + C.icon('download', 15) + ' Export</button>'
      }) +
      demoBanner(state) +
      '<div class="toolbar">' +
        '<span class="toolbar__label">Legend</span>' +
        Object.keys(C.STATUS_COLOR).filter(s => ['NOT_STARTED', 'IN_PROGRESS', 'AT_RISK', 'OVERDUE', 'ON_HOLD', 'COMPLETED'].indexOf(s) !== -1).map(s =>
          '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:' + C.STATUS_COLOR[s] + '"></span>' + C.ACTIVITY_STATUS[s].label + '</span>').join('') +
        '<span class="toolbar__spacer"></span>' +
        '<span class="tiny faint">Today ' + U.fmtDate(now) + '</span>' +
      '</div>' +
      (items.length ? Kit.ganttMarkup(items, { start: win.start, end: win.end, today: now, pxPerDay: px, ctx: ctx, labelWidth: 300 })
        : '<div class="card">' + UI.empty({ icon: 'gantt', title: 'Nothing scheduled in this window', text: 'Records without planned dates are listed with "Not yet scheduled" in the register.' }) + '</div>') +
    '</div>';
  };

  /* =============================================================== REPORTS */
  Views.reports = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const k = D.globalKPIs(state.data);
    const faculty = D.facultyDistribution(state.data);
    const trend = D.monthlyTrend(state.data, 12);
    const countries = D.countryDistribution(state.data);
    const perf = D.agreementPerformance(state.data);
    const settings = D.settings(state.data);
    const now = new Date();

    const reporting = (ctx.activities || []).filter(a => !D.isPotential(a)).map(a => {
      const collab = ctx.collaborations.find(c => c.CollaborationID === a.CollaborationID);
      const report = D.latestReport(a.ActivityID, ctx.reports);
      const age = report ? U.dayDiff(now, report.ReportDate) : null;
      return { act: a, collab: collab, report: report, age: age, status: D.effectiveStatus(a) };
    }).filter(r => r.status !== 'NOT_STARTED')
      .sort((a, b) => (b.age === null ? 9999 : b.age) - (a.age === null ? 9999 : a.age));

    const rows = faculty.map(f => {
      const acts = (ctx.activities || []).filter(a => a.FacultyID === f.faculty.FacultyID && !D.isPotential(a));
      const overdue = acts.filter(a => D.effectiveStatus(a, now) === 'OVERDUE').length;
      const completed = acts.filter(a => D.effectiveStatus(a, now) === 'COMPLETED').length;
      const prog = acts.filter(a => U.pct(a.ProgressPercentage) !== null);
      return '<tr><td><div class="row" style="gap:7px"><span class="badge" style="background:var(--brand-tint);color:var(--brand-ink)">' + U.escapeHtml(f.code) + '</span>' +
        '<span class="tiny truncate" style="max-width:120px" title="' + U.attr(f.name) + '">' + U.escapeHtml(f.name) + '</span></div></td>' +
        '<td class="tiny mono">' + f.collabs + '</td><td class="tiny mono">' + acts.length + '</td>' +
        '<td class="tiny mono">' + completed + '</td><td class="tiny mono" style="color:' + (overdue ? 'var(--st-overdue)' : 'inherit') + '">' + overdue + '</td>' +
        '<td>' + (function () {
          if (!prog.length) return '<span class="tiny faint">No progress</span>';
          const pct = Math.round(U.sum(prog, a => U.pct(a.ProgressPercentage)) / prog.length);
          return '<span class="progress" style="width:100%" title="' + pct + '% average implementation progress">' +
            '<span class="progress__fill" data-status="' + (overdue ? 'AT_RISK' : 'IN_PROGRESS') + '" style="width:' + pct + '%"></span></span>';
        })() + '</td></tr>';
    }).join('');

    const compliance = reporting.map(r => ({
      activity: r.act.ActivityTitle,
      collaboration: r.collab ? r.collab.CollaborationTitle : '',
      faculty: D.facultyCode(r.act.FacultyID, ctx) || 'Unassigned',
      lastReport: r.report ? U.fmtDate(r.report.ReportDate) : '',
      age: r.age === null ? null : r.age,
      status: r.age === null ? 'MISSING' : r.age > settings.ReportFreshnessDays ? 'OUTDATED' : 'CURRENT'
    }));

    return '<div class="page">' +
      pageHead({
        title: 'Reports & Analytics',
        sub: 'Analytical view of agreement verification, implementation delivery and reporting compliance. Every table exports to CSV within your permissions.',
        actions: '<button class="btn" data-act="print" type="button">' + C.icon('printer', 15) + ' Print</button>' +
          '<button class="btn btn--primary" data-act="export-analytics" type="button">' + C.icon('download', 15) + ' Export analytics</button>'
      }) +
      demoBanner(state) +

      '<div class="report-grid">' +
        '<div class="card span-8"><div class="card__head"><div><div class="card__title">Implementation and reporting trend</div>' +
          '<div class="card__sub">Activities started, activities completed and reports submitted</div></div></div>' +
          '<div class="card__body">' + Charts.line(trend, [
            { key: 'completed', label: 'Completed', color: '#157f4a' },
            { key: 'reports', label: 'Reports', color: '#1d4ed8' },
            { key: 'started', label: 'Started', color: '#b45309' }
          ], { height: 200 }) + '</div></div>' +

        '<div class="card span-4"><div class="card__head"><div class="card__title">Agreement mix</div></div>' +
          '<div class="card__body">' + Charts.donut(agreementMix(ctx), { centerLabel: 'Agreements' }) + '</div></div>' +

        '<div class="card span-6"><div class="card__head"><div class="card__title">Faculty delivery scorecard</div>' +
          '<div class="card__actions"><button class="btn btn--ghost btn--sm" data-act="export-faculty" type="button">' + C.icon('download', 13) + ' CSV</button></div></div>' +
          '<div class="card__body card__body--flush">' +
            (faculty.length ? '<table class="rtable" style="min-width:0"><thead><tr><th>' + U.escapeHtml(T.t('FACULTY')) + '</th><th>' + U.escapeHtml(T.t('AGREEMENTS')) + '</th><th>' + U.escapeHtml(T.t('ACTIVITIES')) + '</th><th>' + U.escapeHtml(T.t('DONE')) + '</th><th>' + U.escapeHtml(T.t('OVERDUE')) + '</th><th>' + U.escapeHtml(T.t('PROGRESS')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>'
              : UI.empty({ icon: 'chart', title: 'No faculty activity yet' })) +
          '</div></div>' +

        '<div class="card span-6"><div class="card__head"><div class="card__title">Collaboration by country</div></div>' +
          '<div class="card__body">' + Charts.hbars(countries.map((c, i) => ({
            label: c.country.length > 12 ? c.country.slice(0, 11) + '…' : c.country,
            value: c.count, display: c.count, color: C.CHART_COLORS[i % C.CHART_COLORS.length]
          })), { labelWidth: 96, emptyText: 'No countries recorded' }) + '</div></div>' +

        '<div class="card span-12"><div class="card__head"><div><div class="card__title">Reporting compliance</div>' +
          '<div class="card__sub">Activities with a report older than ' + settings.ReportFreshnessDays + ' days, or with no report at all.</div></div>' +
          '<div class="card__actions"><span class="badge" data-status="OVERDUE">' + compliance.filter(c => c.status === 'MISSING').length + ' missing</span>' +
          '<span class="badge" data-status="AT_RISK">' + compliance.filter(c => c.status === 'OUTDATED').length + ' outdated</span>' +
          '<button class="btn btn--ghost btn--sm" data-act="export-compliance" type="button">' + C.icon('download', 13) + ' CSV</button></div></div>' +
          '<div class="card__body card__body--flush">' +
            (compliance.length ? '<table class="rtable" style="min-width:820px"><thead><tr><th>' + U.escapeHtml(T.t('ACTIVITY')) + '</th><th>' + U.escapeHtml(T.t('COLLABORATION')) + '</th><th>' + U.escapeHtml(T.t('FACULTY')) + '</th><th>' + U.escapeHtml(T.t('LAST REPORT')) + '</th><th>' + U.escapeHtml(T.t('AGE')) + '</th><th>' + U.escapeHtml(T.t('STATUS')) + '</th><th></th></tr></thead><tbody>' +
              compliance.map(c => '<tr><td><div class="dlist__title" style="white-space:normal">' + U.escapeHtml(c.activity) + '</div></td>' +
                '<td class="tiny muted">' + U.escapeHtml(c.collaboration) + '</td>' +
                '<td class="tiny mono">' + U.escapeHtml(c.faculty) + '</td>' +
                '<td class="tiny">' + (c.lastReport || '<span class="faint">None</span>') + '</td>' +
                '<td class="tiny mono">' + (c.age === null ? '—' : c.age + 'd') + '</td>' +
                '<td>' + (c.status === 'MISSING' ? '<span class="badge" data-status="OVERDUE">Missing</span>' : c.status === 'OUTDATED' ? '<span class="badge" data-status="AT_RISK">Outdated</span>' : '<span class="badge" data-status="COMPLETED">Current</span>') + '</td>' +
                '<td class="tiny faint">' + U.escapeHtml(D.facultyCode(c.faculty, ctx) || '') + '</td></tr>').join('') +
              '</tbody></table>' : UI.empty({ icon: 'file', title: 'No reporting obligations yet' })) +
          '</div></div>' +

        '<div class="card span-6"><div class="card__head"><div class="card__title">MoU vs LoI performance</div></div>' +
          '<div class="card__body"><div class="dlist">' +
            perf.map(p => '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml((C.AGREEMENT_TYPES[p.type] || {}).label) + '</div>' +
              '<div class="dlist__sub">' + p.count + ' agreements · ' + p.activities + ' activities · ' + p.implementation + ' implementation</div></div>' +
              '<div class="dlist__side"><span class="tiny mono">' + (p.avgProgress === null ? 'n/a' : p.avgProgress + '%') + '</span>' + UI.badge(p.overdue ? 'AT_RISK' : 'COMPLETED', { label: p.overdue + ' overdue' }) + '</div></div>').join('') +
          '</div><div class="note note--info" style="margin-top:10px">Completion rates exclude activities without a recorded progress value; they are never estimated from missing data.</div></div></div>' +

        '<div class="card span-6"><div class="card__head"><div class="card__title">Verification exposure</div></div>' +
          '<div class="card__body"><div class="dlist">' +
            ['VERIFIED', 'PENDING_VERIFICATION', 'UNVERIFIED'].map(v => {
              const n = (ctx.collaborations || []).filter(c => c.VerificationStatus === v).length;
              return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + C.VERIFICATION[v].label + '</div>' +
                '<div class="dlist__sub">' + (v === 'PENDING_VERIFICATION' ? 'Official instruments must be checked by PPS' : v === 'VERIFIED' ? 'Checked against the signed instrument' : 'No instrument available or reviewed') + '</div></div>' +
                '<div class="dlist__side"><span class="mono" style="font-weight:650">' + n + '</span>' + UI.badge(v) + '</div></div>';
            }).join('') + '</div></div></div>' +
      '</div>' +
    '</div>';
  };

  /* =========================================================== NOTIFICATIONS */
  Views.notifications = function (state) {
    const all = D.notifications(state.session, state.data);
    const readMap = state.prefs.notifRead || {};
    const unread = all.filter(n => !readMap[n.id]);
    const filter = state.notifFilter || 'all';
    const list = filter === 'unread' ? unread : all;
    const groups = { danger: [], risk: [], info: [] };
    list.forEach(n => { (groups[n.severity] || groups.info).push(n); });

    const card = n => {
      const read = !!readMap[n.id];
      return '<button class="notif' + (read ? '' : ' is-unread') + '" type="button" data-act="open-notification" data-id="' + U.attr(n.id) + '" data-route="' + U.attr(n.route) + '">' +
        '<span class="notif__icon" data-tone="' + U.attr(n.severity) + '">' + C.icon(n.icon || 'bell', 15) + '</span>' +
        '<span class="notif__body"><span class="notif__title">' + U.escapeHtml(n.title) + '</span>' +
        '<span class="notif__text">' + U.escapeHtml(n.text) + '</span>' +
        '<span class="notif__meta">' + (n.meta || []).filter(Boolean).map(m => '<span>' + U.escapeHtml(m) + '</span>').join('<span>·</span>') + '</span></span>' +
        '<span class="notif__side">' + (read ? '' : '<span class="badge" style="background:var(--brand-tint);color:var(--brand)">New</span>') + C.icon('chevronRight', 15) + '</span>' +
      '</button>';
    };

    const section = (title, items, severity) => !items.length ? '' :
      '<div style="margin-bottom:16px"><div class="row" style="margin-bottom:8px"><h3 style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)">' + U.escapeHtml(title) + '</h3>' +
      '<span class="badge">' + items.length + '</span></div><div class="notif-group">' + items.map(card).join('') + '</div></div>';

    return '<div class="page">' +
      pageHead({
        title: 'Notifications',
        sub: unread.length + ' unread alert(s) derived from live records: deadlines, overdue activities, expiring agreements and missing reports.',
        actions: '<div class="seg">' +
          '<button class="' + (filter === 'all' ? 'is-active' : '') + '" data-act="notif-filter" data-value="all" type="button">All (' + all.length + ')</button>' +
          '<button class="' + (filter === 'unread' ? 'is-active' : '') + '" data-act="notif-filter" data-value="unread" type="button">Unread (' + unread.length + ')</button>' +
          '</div><button class="btn" data-act="mark-all-read" type="button">' + C.icon('check', 15) + ' Mark all read</button>'
      }) +
      demoBanner(state) +
      (list.length ? section('Critical', groups.danger, 'danger') + section('Attention', groups.risk, 'risk') + section('Information', groups.info, 'info')
        : '<div class="register">' + UI.empty({ icon: 'checkCircle', title: 'You are up to date', text: 'No notifications match the current filter. Thresholds can be adjusted in Settings.' }) + '</div>') +
    '</div>';
  };

  /* ================================================================ USERS */
  Views.users = function (state) {
    const ctx = D.contextData(state.session, state.data);
    const users = U.sortBy(ctx.users || [], u => u.Role + u.FullName, 'asc');
    const canManage = P.has(state.session, 'user.manage');

    const rows = users.map(user => {
      const faculty = D.faculty(user.FacultyID, ctx);
      const agency = D.agency(user.AgencyID, ctx);
      return '<tr>' +
        '<td><div class="row" style="gap:8px">' + UI.avatar(user.FullName, { size: 'sm' }) +
          '<div><div style="font-size:12px;font-weight:580">' + U.escapeHtml(user.FullName) + '</div>' +
          '<div class="tiny faint">' + U.escapeHtml(user.Email) + '</div></div></div></td>' +
        '<td><span class="badge" style="background:var(--surface-3);color:var(--text-2)">' + U.escapeHtml(C.roleLabel(user.Role)) + '</span></td>' +
        '<td class="tiny">' + U.escapeHtml(faculty ? faculty.FacultyCode + ' — ' + faculty.FacultyName : (agency ? agency.ShortName || agency.AgencyName : 'Institution-wide')) + '</td>' +
        '<td>' + UI.badge(user.Status || 'ACTIVE') + '</td>' +
        '<td class="tiny faint">' + (user.LastLogin ? U.fmtDateTime(user.LastLogin) : U.escapeHtml(T.t('Never'))) + '</td>' +
        '<td><div class="row" style="gap:2px">' +
          (canManage && (state.signInRoles || []).indexOf(user.Role) !== -1 ? '<button class="link-btn" data-act="issue-invite" data-id="' + U.attr(user.UserID) + '" type="button">Access code</button>' : '') +
          (canManage ? '<button class="link-btn" data-act="edit-user" data-id="' + U.attr(user.UserID) + '" type="button">' + U.escapeHtml(T.t('Edit')) + '</button>' : '') +
          (canManage && user.UserID !== state.session.userID ? '<button class="link-btn link-btn--muted" data-act="delete-user" data-id="' + U.attr(user.UserID) + '" type="button">' + U.escapeHtml(T.t('Delete')) + '</button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');

    const roleCards = Object.keys(C.ROLES).map(role => {
      const meta = C.ROLES[role];
      const count = users.filter(u => u.Role === role).length;
      return '<div class="card" style="padding:13px;display:grid;gap:6px">' +
        '<div class="row"><span class="badge" style="background:var(--surface-3);color:var(--text-2)">' + U.escapeHtml(C.roleLabel(role)) + '</span>' +
        '<span class="mono" style="margin-left:auto;font-weight:650">' + count + '</span></div>' +
        '<p class="tiny muted" style="line-height:1.5">' + U.escapeHtml(T.t(meta.description)) + '</p>' +
        '<div class="row row--wrap" style="gap:3px">' + P.capabilitiesFor(role).slice(0, 5).map(c => '<span class="badge" style="font-size:9px;height:17px">' + U.escapeHtml(c) + '</span>').join('') +
        (P.capabilitiesFor(role).length > 5 ? '<span class="badge" style="font-size:9px;height:17px">+' + (P.capabilitiesFor(role).length - 5) + '</span>' : '') + '</div>' +
      '</div>';
    }).join('');

    return '<div class="page">' +
      pageHead({
        title: 'Users & Roles',
        sub: 'The Users worksheet is an authorisation registry keyed by institutional email, not an authentication provider. In the live deployment identity is resolved server-side from the Google session.',
        actions: canManage ? '<button class="btn btn--primary" data-act="new-user" type="button">' + C.icon('plus', 15) + ' ' + U.escapeHtml(T.t('Add user')) + '</button>' : ''
      }) +
      demoBanner(state) +
      (state.source === 'demo' ? '<div class="note note--warn" style="margin-bottom:14px"><div class="note__title">' + C.icon('shield', 13) + ' Demonstration role switching</div>' +
        'Switching the active user in demo mode is a UI convenience for validating workflows. It is not authentication and does not exist in the live deployment.</div>' : '') +
      '<div class="note note--info" style="margin-bottom:14px"><div class="note__title">' + C.icon('info', 13) + ' ' + U.escapeHtml(T.t('How identities work')) + '</div>' +
        U.escapeHtml(T.t('Each user is stored once, keyed by their institutional email. PPS can add or delete faculty users; deleting an account unlinks its live assignments but keeps every report and audit entry attributed to that email.')) + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:14px">' + roleCards + '</div>' +
      '<div class="register"><div class="register__scroll"><table class="rtable" style="min-width:820px"><thead><tr>' +
        '<th>' + U.escapeHtml(T.t('USER')) + '</th><th>' + U.escapeHtml(T.t('ROLE')) + '</th><th>' + U.escapeHtml(T.t('SCOPE')) + '</th><th>' + U.escapeHtml(T.t('STATUS')) + '</th><th>' + U.escapeHtml(T.t('LAST LOGIN')) + '</th><th></th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="6">' + UI.empty({ icon: 'users', title: 'No users registered' }) + '</td></tr>') + '</tbody></table></div></div>' +
    '</div>';
  };

  /* ============================================================= SETTINGS */
  Views.settings = function (state) {
    const settings = D.settings(state.data);
    const canManage = P.has(state.session, 'settings.manage');
    const isDemo = state.source === 'demo';
    const audit = (state.data.auditLogs || []).slice(0, 25);

    const numberField = (name, label, value, hint) => '<div class="form-row"><label>' + U.escapeHtml(label) + '</label>' +
      '<input class="input" type="number" name="' + name + '" value="' + U.attr(value) + '" min="0">' +
      (hint ? '<span class="form-hint">' + U.escapeHtml(hint) + '</span>' : '') + '</div>';

    const thresholdPreview = (function () {
      const ctx = D.contextData(state.session, state.data);
      return ctx.collaborations.slice(0, 6).map(c => {
        const h = D.health(c, ctx, settings);
        return '<div class="dlist__row"><div class="dlist__main"><div class="dlist__title">' + U.escapeHtml(c.CollaborationTitle) + '</div>' +
          '<div class="dlist__sub">' + U.escapeHtml(h.reason) + '</div></div><div class="dlist__side">' + Kit.healthInline(h) + '</div></div>';
      }).join('');
    })();

    return '<div class="page">' +
      pageHead({
        title: 'Settings',
        sub: 'Interface preferences, synchronisation, health scoring and notification thresholds. Institutional settings are stored in the Settings worksheet.',
        actions: ''
      }) +
      demoBanner(state) +

      '<div class="dash-grid">' +
        '<div class="stack">' +

          '<div class="card"><div class="card__head"><div><div class="card__title">Appearance and interface</div>' +
            '<div class="card__sub">Stored locally as interface preferences only — never production records.</div></div></div>' +
            '<div class="card__body"><div class="form-grid">' +
              '<div class="form-row"><label>Theme</label><select class="select" data-act="pref-theme">' +
                '<option value="light"' + (state.prefs.theme !== 'dark' ? ' selected' : '') + '>Light</option>' +
                '<option value="dark"' + (state.prefs.theme === 'dark' ? ' selected' : '') + '>Dark</option></select></div>' +
              '<div class="form-row"><label>Sidebar</label><select class="select" data-act="pref-sidebar">' +
                '<option value="expanded"' + (!state.prefs.sidebarCollapsed ? ' selected' : '') + '>Expanded</option>' +
                '<option value="collapsed"' + (state.prefs.sidebarCollapsed ? ' selected' : '') + '>Collapsed</option></select></div>' +
              '<div class="form-row"><label>Polling interval (seconds)</label><select class="select" data-act="pref-poll">' +
                [30, 45, 60, 120, 0].map(v => '<option value="' + v + '"' + (Number(state.prefs.pollSeconds) === v ? ' selected' : '') + '>' + (v === 0 ? 'Paused' : v + 's') + '</option>').join('') +
                '</select><span class="form-hint">Paused automatically while the tab is hidden. This is polling, not WebSocket push.</span></div>' +
            '</div></div></div>' +

          '<div class="card"><div class="card__head"><div><div class="card__title">Health scoring &amp; verification thresholds</div>' +
            '<div class="card__sub">Weights must total 100. Classifications are recalculated immediately for every collaboration.</div></div>' +
            (canManage ? '<div class="card__actions"><button class="btn btn--primary btn--sm" data-act="save-settings" type="button">' + C.icon('check', 13) + ' Save</button></div>' : '') +
            '</div><div class="card__body"><div class="form-grid" id="settings-health">' +
              numberField('HealthWeightCompletion', 'Weight · activity completion', settings.HealthWeightCompletion, 'Average recorded progress') +
              numberField('HealthWeightOverdue', 'Weight · overdue exposure', settings.HealthWeightOverdue, 'Penalty for past target dates') +
              numberField('HealthWeightReporting', 'Weight · reporting compliance', settings.HealthWeightReporting, 'Recency of progress reports') +
              numberField('HealthWeightValidity', 'Weight · validity remaining', settings.HealthWeightValidity, 'Time left before expiry') +
              numberField('HealthWeightActivities', 'Weight · implementation readiness', settings.HealthWeightActivities, 'Approved activities exist') +
              numberField('HealthThresholdHealthy', 'Healthy threshold (score ≥)', settings.HealthThresholdHealthy) +
              numberField('HealthThresholdAttention', 'Attention threshold (score ≥)', settings.HealthThresholdAttention) +
              numberField('HealthThresholdCritical', 'Critical threshold (score ≥)', settings.HealthThresholdCritical) +
              numberField('HealthInactiveDays', 'Inactive after (days without update)', settings.HealthInactiveDays) +
              numberField('ReportFreshnessDays', 'Report freshness (days)', settings.ReportFreshnessDays) +
              numberField('ExpiryWarningDays', 'Expiry warning (days)', settings.ExpiryWarningDays) +
              numberField('DeadlineWarningDays', 'Deadline warning (days)', settings.DeadlineWarningDays) +
            '</div>' +
            (canManage ? '' : '<div class="note" style="margin-top:12px">Read-only: your role cannot change institutional settings.</div>') +
            '</div></div>' +

          '<div class="card"><div class="card__head"><div><div class="card__title">Health classification explained</div>' +
            '<div class="card__sub">Live preview of why each collaboration is flagged</div></div></div>' +
            '<div class="card__body" style="padding:4px 16px 8px"><div class="dlist">' + (thresholdPreview || UI.empty({ title: 'No collaborations to assess' })) + '</div></div></div>' +

          '<div class="card"><div class="card__head"><div><div class="card__title">Audit log</div>' +
            '<div class="card__sub">Every authorised mutation is appended with user, timestamp and before/after values.</div></div></div>' +
            '<div class="card__body card__body--flush">' +
              (audit.length ? '<table class="rtable" style="min-width:0"><thead><tr><th>' + U.escapeHtml(T.t('WHEN')) + '</th><th>' + U.escapeHtml(T.t('USER')) + '</th><th>' + U.escapeHtml(T.t('ACTION')) + '</th><th>' + U.escapeHtml(T.t('ENTITY')) + '</th></tr></thead><tbody>' +
                audit.map(l => '<tr><td class="tiny faint nowrap">' + U.fmtDateTime(l.Timestamp) + '</td>' +
                  '<td class="tiny">' + U.escapeHtml((D.user(l.UserID, D.contextData(state.session, state.data)) || {}).FullName || l.UserEmail || '—') + '</td>' +
                  '<td><span class="badge" style="background:var(--surface-3);color:var(--text-2)">' + U.escapeHtml(l.Action) + '</span></td>' +
                  '<td class="tiny mono faint">' + U.escapeHtml(l.EntityType + ' · ' + (l.EntityID || '')) + '</td></tr>').join('') +
                '</tbody></table>' : UI.empty({ icon: 'shield', title: 'No audit entries in this view', text: 'Audit history is visible to super administrators only.' })) +
            '</div></div>' +
        '</div>' +

        '<div class="stack">' +
          (canManage && !isDemo ? '<div class="card"><div class="card__head"><div><div class="card__title">Maintenance</div>' +
            '<div class="card__sub">One-off clean-up for data that predates the current categories.</div></div></div>' +
            '<div class="card__body" style="display:grid;gap:10px">' +
              '<p class="tiny muted" style="line-height:1.5">Folds older agency types (government, industry, foundation, association, institute) into University, NGO and Other Agency. Safe to run more than once; a second run reports zero changes.</p>' +
              '<button class="btn" data-act="reclassify-agencies" type="button">' + C.icon('refresh', 15) + ' ' + U.escapeHtml(T.t('Reclassify agency categories')) + '</button>' +
              '<span class="tiny faint" id="reclassify-result"></span>' +
            '</div></div>' : '') +
          '<div class="card"><div class="card__head"><div class="card__title">Data source</div></div><div class="card__body" style="display:grid;gap:10px">' +
            '<div class="row"><span class="badge" style="background:var(--brand-tint);color:var(--brand-ink)">' + (isDemo ? 'Local demonstration' : 'Google Sheets (live)') + '</span>' +
            '<span class="tiny faint">' + (isDemo ? 'localStorage' : 'SpreadsheetApp') + '</span></div>' +
            '<div class="meta"><span class="meta__label">Revision</span><span class="meta__value mono">' + state.revision + '</span></div>' +
            '<div class="meta"><span class="meta__label">Last synchronised</span><span class="meta__value">' + (state.lastSyncAt ? U.fmtDateTime(state.lastSyncAt) : '—') + '</span></div>' +
            (isDemo ? '<div class="form-row"><label>Additional demo examples</label><select class="select" data-act="pref-demo-data">' +
              '<option value="on"' + (state.prefs.demoData ? ' selected' : '') + '>Include additional synthetic examples</option>' +
              '<option value="off"' + (!state.prefs.demoData ? ' selected' : '') + '>Core synthetic examples only</option></select>' +
              '<span class="form-hint">Fictional records are tagged DEMO and never written to the institutional spreadsheet.</span></div>' +
              '<button class="btn btn--danger" data-act="reset-demo" type="button">' + C.icon('refresh', 15) + ' Reset demonstration data</button>' : '') +
          '</div></div>' +

          '<div class="card"><div class="card__head"><div class="card__title">Your access</div></div><div class="card__body" style="display:grid;gap:8px">' +
            '<div class="meta"><span class="meta__label">Signed in as</span><span class="meta__value">' + U.escapeHtml(state.session ? state.session.fullName : '—') + '</span></div>' +
            '<div class="meta"><span class="meta__label">Role</span><span class="meta__value">' + U.escapeHtml(C.roleLabel(state.session && state.session.role)) + '</span></div>' +
            '<div class="meta"><span class="meta__label">Scope</span><span class="meta__value">' +
              U.escapeHtml(state.session && state.session.role === 'AGENCY_VIEWER' ? ((D.agency(state.session.agencyID, D.contextData(state.session, state.data)) || {}).AgencyName || 'Agency') :
                state.session && state.session.facultyID ? ((D.faculty(state.session.facultyID, D.contextData(state.session, state.data)) || {}).FacultyName || 'Faculty') : 'Institution-wide') +
            '</span></div>' +
            '<div class="row row--wrap" style="gap:4px;margin-top:4px">' + (state.session ? state.session.capabilities : []).map(c => '<span class="badge" style="font-size:9px;height:17px">' + U.escapeHtml(c) + '</span>').join('') + '</div>' +
          '</div></div>' +

          '<div class="card"><div class="card__head"><div class="card__title">System</div></div><div class="card__body" style="display:grid;gap:8px">' +
            '<div class="meta"><span class="meta__label">Application</span><span class="meta__value">' + U.escapeHtml(C.APP.name) + '</span></div>' +
            '<div class="meta"><span class="meta__label">Version</span><span class="meta__value mono">' + C.APP.version + '</span></div>' +
            '<div class="meta"><span class="meta__label">Institution</span><span class="meta__value">' + U.escapeHtml(C.APP.institution) + '</span></div>' +
            '<div class="note note--info" style="margin-top:2px">Production authentication, record-level access control and audit retention are enforced server-side in Google Apps Script. See README → Production readiness.</div>' +
          '</div></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Views = Views;
})();
