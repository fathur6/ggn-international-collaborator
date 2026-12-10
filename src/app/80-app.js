/* ==========================================================================
   80 — Application shell, router and event delegation
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const D = window.SCCC.Derive;
  const P = window.SCCC.Permissions;
  const UI = window.SCCC.UI;
  const Views = window.SCCC.Views;
  const Forms = window.SCCC.Forms;
  const Kit = window.SCCC.Kit;
  const Store = window.SCCC.Store;
  const T = window.SCCC.T;

  const App = {};
  let searchTimer = null;

  /* --------------------------------------------------------------- routing */
  function parseQuery(qs) {
    const out = {};
    (qs || '').split('&').forEach(pair => {
      if (!pair) return;
      const [k, v] = pair.split('=');
      out[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return out;
  }

  function parseRoute() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const parts = path.split('/').filter(Boolean);
    if (!parts.length) return { name: 'executive', params: {}, query: {} };
    if (parts[0] === 'collaboration') {
      return { name: 'collaboration', params: { id: parts[1] }, query: parseQuery(qs) };
    }
    return { name: parts[0], params: {}, query: parseQuery(qs) };
  }

  const TITLES = {
    executive: 'Executive Dashboard',
    register: 'MoU & LoI Register',
    agencies: 'Partners',
    faculties: 'Faculties',
    activities: 'Activities',
    timeline: 'Timeline',
    reports: 'Reports & Analytics',
    notifications: 'Notifications',
    users: 'Users & Roles',
    masterdata: 'Master Data',
    settings: 'Settings',
    audit: 'Audit Logs',
    collaboration: 'Collaboration'
  };

  function navigate(hash) {
    if (location.hash === hash) { App.render(); return; }
    location.hash = hash;
  }

  /* ------------------------------------------------------------- navigation */
  function navMarkup(state) {
    return '<div class="sidebar__brand">' +
        '<img class="brand-logo" src="__BRAND_MARK__" alt="SCCC — Strategic Collaboration Command Centre">' +
      '</div>' +
      '<nav class="nav">' +
        C.NAV.map(group => {
          const items = group.items.filter(item =>
            (!item.cap || P.has(state.session, item.cap)) && (!item.internalOnly || P.isInternal(state.session)));
          if (!items.length) return '';
          return '<div class="nav-group"><div class="nav-group__label">' + U.escapeHtml(T.t(group.group)) + '</div>' +
            items.map(item => {
              const active = isActiveRoute(state.route, item.id);
              const badge = item.badge === 'notifications' ? notificationCount(state) : 0;
              return '<a class="nav-item' + (active ? ' is-active' : '') + '" href="' + item.route + '" data-nav="' + item.id + '" title="' + U.attr(T.t(item.label)) + '">' +
                C.icon(item.icon, 18) + '<span class="nav-item__label">' + U.escapeHtml(T.t(item.label)) + '</span>' +
                (badge ? '<span class="nav-item__count">' + badge + '</span>' : '') + '</a>';
            }).join('') + '</div>';
        }).join('') +
      '</nav>' +
      '<div class="sidebar-signoff">' +
        '<img class="signoff-logo" src="__BRAND_LOGO__" alt="UniSZA Graduate School">' +
      '</div>' +
      '<div class="sidebar-rule"></div>' +
      '<div class="sidebar__footer">' +
        '<div class="sync-card">' +
          '<div class="sync-card__row"><span class="sync-dot ' + (state.syncStatus === 'error' ? 'is-error' : state.syncStatus === 'syncing' ? 'is-busy' : '') + '"></span>' +
          '<span>' + (state.syncStatus === 'error' ? 'Sync failed' : state.syncStatus === 'syncing' ? 'Syncing…' : state.source === 'demo' ? 'Local demo data' : 'Connected') + '</span></div>' +
          '<div class="sync-card__time">Rev ' + state.revision + ' · ' + (state.lastSyncAt ? U.fmtTime(state.lastSyncAt) : '—') + '</div>' +
        '</div>' +
      '</div>';
  }

  function isActiveRoute(route, id) {
    if (id === 'register') return route.name === 'register' || route.name === 'collaboration';
    if (id === 'executive') return route.name === 'executive';
    return route.name === id;
  }

  function notificationCount(state) {
    try {
      const notifs = D.notifications(state.session, state.data);
      const read = state.prefs.notifRead || {};
      return notifs.filter(n => !read[n.id]).length;
    } catch (err) { return 0; }
  }

  function topbarMarkup(state) {
    const session = state.session;
    const unread = notificationCount(state);
    return '<button class="icon-btn topbar__menu" data-act="toggle-nav" type="button" aria-label="Toggle navigation" id="nav-toggle">' + C.icon('menu', 18) + '</button>' +
      '<div class="topbar__search"><label class="sr-only" for="global-search">Search records</label>' + C.icon('search', 17) +
        '<input id="global-search" type="search" placeholder="' + U.attr(T.t('Search collaboration, agency or activity…')) + '" value="' + U.attr(state.filters.search || '') + '">' +
        '<kbd>/</kbd></div>' +
      '<div class="topbar__right">' +
        '<div class="lang-switch" role="group" aria-label="' + U.attr(T.t('Language')) + '">' +
          T.languages.map(function (language) {
            const active = T.current() === language.id;
            return '<button class="lang-switch__item' + (active ? ' is-active' : '') + '" type="button" data-act="set-locale" data-id="' + language.id + '" aria-pressed="' + active + '">' + language.label + '</button>';
          }).join('') +
        '</div>' +
        '<button class="icon-btn" data-act="open-notifications" type="button" aria-label="' + U.attr(T.t('Notifications')) + '">' + C.icon('bell', 18) +
          (unread ? '<span class="icon-btn__dot">' + (unread > 9 ? '9+' : unread) + '</span>' : '') + '</button>' +
        '<button class="icon-btn" data-act="toggle-theme" type="button" aria-label="' + U.attr(T.t('Toggle colour theme')) + '">' + C.icon(state.prefs.theme === 'dark' ? 'sun' : 'moon', 17) + '</button>' +
        (session ? '<div class="role-switch" data-act="role-menu" role="button" tabindex="0" aria-label="' +
          (state.source === 'demo' ? 'Switch demonstration user' : T.t('Account menu')) + '" id="role-switch">' +
          UI.avatar(session.fullName, { size: 'sm' }) +
          '<span class="role-switch__meta"><span class="role-switch__name">' + U.escapeHtml(session.fullName) + '</span>' +
          '<span class="role-switch__role">' + U.escapeHtml(C.roleLabel(session.role)) + '</span></span>' +
          C.icon('chevronDown', 14) + '</div>' : '') +
        '<button class="icon-btn topbar__collapse" data-act="collapse-sidebar" type="button" aria-label="' + U.attr(T.t('Collapse sidebar')) + '" id="collapse-btn">' + C.icon('menu', 17) + '</button>' +
      '</div>';
  }

  /* ---------------------------------------------------------------- render */
  App.render = function (opts) {
    const options = opts || {};
    const state = Store.state;
    const shell = document.getElementById('app');
    if (!shell) return;

    shell.classList.toggle('is-collapsed', !!state.prefs.sidebarCollapsed);
    if (!state.prefs.sidebarCollapsed) shell.classList.remove('is-nav-open');

    document.getElementById('sidebar').innerHTML = navMarkup(state);
    document.getElementById('topbar').innerHTML = topbarMarkup(state);

    const view = document.getElementById('view');
    const activeId = document.activeElement && document.activeElement.id;
    const caret = document.activeElement && document.activeElement.selectionStart;

    if (!state.ready && state.loading) {
      view.innerHTML = '<div class="page"><div class="skeleton" style="height:26px;width:280px;margin-bottom:14px"></div>' +
        '<div class="kpi-grid">' + Array.from({ length: 6 }).map(() => '<div class="skeleton" style="height:96px"></div>').join('') + '</div>' +
        '<div class="skeleton" style="height:340px"></div></div>';
    } else if (!state.session) {
      const accessDenied = Store.hasAccessError();
      if (accessDenied && state.source === 'live' && state.errorCode === 'IDENTITY_UNAVAILABLE') {
        view.innerHTML = Views.signIn(state);
      } else {
        view.innerHTML = '<div class="page">' + UI.empty({
          icon: accessDenied ? 'shield' : 'alertCircle',
          title: accessDenied ? 'No authorised access' : 'Could not load records',
          text: state.error || 'Check your connection and retry.',
          action: '<button class="btn" data-act="refresh" type="button">Retry</button>'
        }) + '</div>';
      }
    } else {
      const route = state.route;
      let html = '';
      try {
        if (route.name === 'collaboration') html = Views.detail(state, route.params.id, route.query.tab, route.query);
        else if (route.name === 'register') html = Views.register(state);
        else if (route.name === 'agencies') html = Views.agencies(state);
        else if (route.name === 'faculties') html = Views.faculties(state);
        else if (route.name === 'activities') html = Views.activities(state);
        else if (route.name === 'timeline') html = Views.timeline(state);
        else if (route.name === 'reports') html = Views.reports(state);
        else if (route.name === 'notifications') html = Views.notifications(state);
        else if (route.name === 'users') html = Views.users(state);
        else if (route.name === 'masterdata') html = Views.masterData(state);
        else if (route.name === 'audit') html = Views.audit(state);
        else if (route.name === 'settings') html = Views.settings(state);
        else html = Views.executive(state);
      } catch (err) {
        console.error(err);
        html = '<div class="page"><div class="note note--danger"><div class="note__title">This view could not be rendered</div>' +
          U.escapeHtml(err.message) + '</div></div>';
      }
      view.innerHTML = html;
    }

    if (activeId && !options.noFocus) {
      const el = document.getElementById(activeId);
      if (el && typeof el.focus === 'function') {
        try {
          el.focus();
          if (caret !== null && caret !== undefined && el.setSelectionRange) el.setSelectionRange(caret, caret);
        } catch (err) { /* ignore */ }
      }
    }

    const navToggle = document.getElementById('nav-toggle');
    if (navToggle) navToggle.style.display = window.innerWidth <= 900 ? 'grid' : 'none';

    centreGanttOnToday();

    document.title = (route0Title(state)) + ' · ' + C.APP.short;
  };

  /**
   * A data-wide Gantt can start years before today. On first paint of a route,
   * bring the current-date line into view without fighting later user scrolling.
   */
  function centreGanttOnToday() {
    const scrollers = document.querySelectorAll('.gantt__scroller');
    Array.prototype.forEach.call(scrollers, scroller => {
      if (scroller.scrollLeft > 4) return;
      const today = scroller.querySelector('.gantt__today');
      if (!today) return;
      const scrollerRect = scroller.getBoundingClientRect();
      const todayRect = today.getBoundingClientRect();
      const offset = todayRect.left - scrollerRect.left;
      const target = scroller.scrollLeft + offset - scroller.clientWidth * 0.32;
      scroller.scrollLeft = Math.max(0, target);
    });
  }

  function route0Title(state) {
    if (state.route.name === 'collaboration') return 'Collaboration';
    return TITLES[state.route.name] || 'Dashboard';
  }

  /* --------------------------------------------------------------- exports */
  const Exports = {};

  function csvSafe(rows) { return rows; }

  function currentFiltered() { return Kit.applyFilters(Store.state); }

  Exports.register = function () {
    const state = Store.state;
    const filtered = currentFiltered();
    const ctx = filtered.ctx;
    const rows = [];
    filtered.collabs.forEach(collab => {
      const agency = D.agency(collab.AgencyID, ctx);
      const acts = D.collabActivities(collab.CollaborationID, ctx);
      const implementation = acts.filter(D.isImplementation);
      const health = D.health(collab, ctx, D.settings(state.data));
      const base = {
        Agency: agency ? agency.AgencyName : '',
        Country: agency ? agency.Country : '',
        AgencyType: agency ? T.t((C.AGENCY_TYPES[C.agencyType(agency.AgencyType)] || {}).label || '') : '',
        Collaboration: collab.CollaborationTitle,
        Type: (C.AGREEMENT_TYPES[collab.AgreementType] || {}).label,
        AgreementStatus: C.statusLabel(collab.AgreementStatus),
        Verification: C.statusLabel(collab.VerificationStatus),
        Reference: collab.ReferenceNumber || '',
        EngagementDate: collab.EngagementDate || '',
        SigningDate: collab.SigningDate || '',
        ExpiryDate: collab.ExpiryDate || '',
        Faculties: D.collabFaculties(collab.CollaborationID, ctx).map(f => f.FacultyCode).join('; '),
        PICs: D.collabPICs(collab.CollaborationID, ctx).map(u => u.FullName).join('; '),
        Activities: acts.length,
        ImplementationActivities: implementation.length,
        Progress: D.collabProgress(collab.CollaborationID, ctx) === null ? '' : D.collabProgress(collab.CollaborationID, ctx) + '%',
        Health: (C.HEALTH[health.classification] || {}).label,
        Visibility: collab.Visibility
      };
      if (acts.length) {
        acts.forEach(a => rows.push(Object.assign({}, base, {
          Activity: a.ActivityTitle,
          Classification: (C.ACTIVITY_CLASSIFICATION[a.ActivityClassification] || {}).label,
          ActivityStatus: C.statusLabel(D.effectiveStatus(a)),
          ActivityProgress: a.ProgressPercentage === null ? '' : a.ProgressPercentage + '%',
          Target: a.TargetCompletionDate || '',
          PIC: D.activityPICs(a.ActivityID, ctx).map(u => u.FullName).join('; ')
        })));
      } else {
        rows.push(Object.assign({}, base, { Activity: '', Classification: '', ActivityStatus: '', ActivityProgress: '', Target: '', PIC: '' }));
      }
    });
    const headers = [
      { key: 'Agency', label: 'Agency' }, { key: 'Country', label: 'Country' }, { key: 'AgencyType', label: 'Agency type' },
      { key: 'Collaboration', label: 'Collaboration' }, { key: 'Type', label: 'Type' }, { key: 'AgreementStatus', label: 'Agreement status' },
      { key: 'Verification', label: 'Verification' }, { key: 'Reference', label: 'Reference' }, { key: 'EngagementDate', label: 'Engagement date' },
      { key: 'SigningDate', label: 'Signing date' }, { key: 'ExpiryDate', label: 'Expiry date' }, { key: 'Faculties', label: 'Faculties' },
      { key: 'PICs', label: 'PICs' }, { key: 'Activities', label: 'Activities' }, { key: 'ImplementationActivities', label: 'Implementation activities' },
      { key: 'Progress', label: 'Progress' }, { key: 'Health', label: 'Health' }, { key: 'Visibility', label: 'Visibility' },
      { key: 'Activity', label: 'Activity' }, { key: 'Classification', label: 'Classification' }, { key: 'ActivityStatus', label: 'Activity status' },
      { key: 'ActivityProgress', label: 'Activity progress' }, { key: 'Target', label: 'Target completion' }, { key: 'PIC', label: 'Activity PIC' }
    ];
    download('sccc-register-' + U.today() + '.csv', U.toCsv(headers, csvSafe(rows)));
  };

  Exports.activities = function () {
    const state = Store.state;
    const filtered = currentFiltered();
    const ctx = filtered.ctx;
    const rows = filtered.activities.filter(a => a.ActivityClassification !== 'POTENTIAL_AREA').map(a => {
      const collab = ctx.collaborations.find(c => c.CollaborationID === a.CollaborationID);
      const report = D.latestReport(a.ActivityID, ctx.reports);
      return {
        Activity: a.ActivityTitle,
        Collaboration: collab ? collab.CollaborationTitle : '',
        Agency: collab ? ((D.agency(collab.AgencyID, ctx) || {}).AgencyName || '') : '',
        Classification: (C.ACTIVITY_CLASSIFICATION[a.ActivityClassification] || {}).label,
        Category: C.ACTIVITY_CATEGORIES[a.ActivityCategory] || a.ActivityCategory || '',
        Faculty: D.facultyCode(a.FacultyID, ctx) || '',
        PICs: D.activityPICs(a.ActivityID, ctx).map(u => u.FullName).join('; '),
        Status: C.statusLabel(D.effectiveStatus(a)),
        Progress: a.ProgressPercentage === null ? '' : a.ProgressPercentage + '%',
        Start: a.PlannedStartDate || '',
        Target: a.TargetCompletionDate || '',
        ActualCompletion: a.ActualCompletionDate || '',
        LatestReport: report ? report.ReportDate : '',
        ReportAgeDays: report ? U.dayDiff(new Date(), report.ReportDate) : ''
      };
    });
    download('sccc-activities-' + U.today() + '.csv', U.toCsv([
      { key: 'Activity', label: 'Activity' }, { key: 'Collaboration', label: 'Collaboration' }, { key: 'Agency', label: 'Agency' },
      { key: 'Classification', label: 'Classification' }, { key: 'Category', label: 'Category' }, { key: 'Faculty', label: 'Faculty' },
      { key: 'PICs', label: 'PICs' }, { key: 'Status', label: 'Status' }, { key: 'Progress', label: 'Progress' },
      { key: 'Start', label: 'Planned start' }, { key: 'Target', label: 'Target completion' }, { key: 'ActualCompletion', label: 'Actual completion' },
      { key: 'LatestReport', label: 'Latest report' }, { key: 'ReportAgeDays', label: 'Report age (days)' }
    ], rows));
  };

  Exports.executive = function () {
    const state = Store.state;
    const data = Views.executiveData(state);
    const k = D.globalKPIs(data);
    const faculty = D.facultyDistribution(data);
    const rows = [
      { Metric: 'Partner institutions', Value: k.agencies },
      { Metric: 'Verified MoUs', Value: k.verifiedMoU },
      { Metric: 'Reported MoUs (pending verification)', Value: k.reportedMoU },
      { Metric: 'Verified LoIs', Value: k.verifiedLoI },
      { Metric: 'Reported LoIs (pending verification)', Value: k.reportedLoI },
      { Metric: 'Exploratory collaborations', Value: k.exploratory },
      { Metric: 'Agreements awaiting verification', Value: k.awaitingVerification },
      { Metric: 'Signed agreements without implementation activity', Value: k.withoutImplementation },
      { Metric: 'Ongoing activities', Value: k.ongoing },
      { Metric: 'Completed activities', Value: k.completed },
      { Metric: 'Overdue activities', Value: k.overdue },
      { Metric: 'Activities without assigned PIC', Value: k.withoutPic },
      { Metric: 'Activities without timeline', Value: k.withoutTimeline },
      { Metric: 'Agreements approaching expiry', Value: k.expiring },
      { Metric: 'Activities with outdated reports', Value: k.outdatedReports },
      { Metric: 'Average activity completion (%)', Value: k.completionRate === null ? 'n/a' : k.completionRate },
      { Metric: 'Reporting compliance (%)', Value: k.reportingCompliance === null ? 'n/a' : k.reportingCompliance }
    ];
    faculty.forEach(f => rows.push({
      Metric: 'Faculty ' + f.code + ' — agreements', Value: f.collabs
    }));
    download('sccc-executive-summary-' + U.today() + '.csv', U.toCsv([
      { key: 'Metric', label: 'Metric' }, { key: 'Value', label: 'Value' }
    ], rows));
  };

  Exports.analytics = function () {
    const state = Store.state;
    const ctx = D.contextData(state.session, state.data);
    const faculty = D.facultyDistribution(state.data);
    const rows = faculty.map(f => ({
      Faculty: f.code, Name: f.name, Agreements: f.collabs, Activities: f.activities,
      Completed: f.completed, Overdue: f.overdue, Progress: f.progress === null ? '' : f.progress + '%'
    }));
    download('sccc-faculty-analytics-' + U.today() + '.csv', U.toCsv([
      { key: 'Faculty', label: 'Faculty' }, { key: 'Name', label: 'Faculty name' }, { key: 'Agreements', label: 'Agreements' },
      { key: 'Activities', label: 'Activities' }, { key: 'Completed', label: 'Completed' }, { key: 'Overdue', label: 'Overdue' },
      { key: 'Progress', label: 'Average progress' }
    ], rows));
  };

  Exports.compliance = function () {
    const state = Store.state;
    const filtered = currentFiltered();
    const ctx = filtered.ctx;
    const now = new Date();
    const rows = filtered.activities.filter(a => !D.isPotential(a)).map(a => {
      const collab = ctx.collaborations.find(c => c.CollaborationID === a.CollaborationID);
      const report = D.latestReport(a.ActivityID, ctx.reports);
      return {
        Activity: a.ActivityTitle,
        Collaboration: collab ? collab.CollaborationTitle : '',
        Faculty: D.facultyCode(a.FacultyID, ctx) || '',
        LatestReport: report ? report.ReportDate : '',
        AgeDays: report ? U.dayDiff(now, report.ReportDate) : '',
        Status: D.effectiveStatus(a)
      };
    });
    download('sccc-reporting-compliance-' + U.today() + '.csv', U.toCsv([
      { key: 'Activity', label: 'Activity' }, { key: 'Collaboration', label: 'Collaboration' }, { key: 'Faculty', label: 'Faculty' },
      { key: 'LatestReport', label: 'Latest report' }, { key: 'AgeDays', label: 'Report age (days)' }, { key: 'Status', label: 'Activity status' }
    ], rows));
  };

  Exports.timeline = function () {
    const filtered = currentFiltered();
    const ctx = filtered.ctx;
    const rows = filtered.activities.map(a => ({
      Activity: a.ActivityTitle,
      Collaboration: (ctx.collaborations.find(c => c.CollaborationID === a.CollaborationID) || {}).CollaborationTitle || '',
      Status: C.statusLabel(D.effectiveStatus(a)),
      PlannedStart: a.PlannedStartDate || '',
      Target: a.TargetCompletionDate || '',
      ActualStart: a.ActualStartDate || '',
      ActualCompletion: a.ActualCompletionDate || '',
      Progress: a.ProgressPercentage === null ? '' : a.ProgressPercentage + '%'
    }));
    download('sccc-timeline-' + U.today() + '.csv', U.toCsv([
      { key: 'Activity', label: 'Activity' }, { key: 'Collaboration', label: 'Collaboration' }, { key: 'Status', label: 'Status' },
      { key: 'PlannedStart', label: 'Planned start' }, { key: 'Target', label: 'Target completion' },
      { key: 'ActualStart', label: 'Actual start' }, { key: 'ActualCompletion', label: 'Actual completion' }, { key: 'Progress', label: 'Progress' }
    ], rows));
  };

  Exports.detail = function (collabID) {
    const state = Store.state;
    const ctx = D.contextData(state.session, state.data);
    const collab = ctx.collaborations.find(c => c.CollaborationID === collabID);
    if (!collab) return;
    const agency = D.agency(collab.AgencyID, ctx);
    const acts = D.collabActivities(collab.CollaborationID, ctx);
    const rows = acts.map(a => ({
      Activity: a.ActivityTitle,
      Classification: (C.ACTIVITY_CLASSIFICATION[a.ActivityClassification] || {}).label,
      Faculty: D.facultyCode(a.FacultyID, ctx) || '',
      Status: C.statusLabel(D.effectiveStatus(a)),
      Progress: a.ProgressPercentage === null ? '' : a.ProgressPercentage + '%',
      Target: a.TargetCompletionDate || '',
      LatestReport: (D.latestReport(a.ActivityID, ctx.reports) || {}).ReportDate || ''
    }));
    download('sccc-collaboration-' + U.slug(agency ? agency.ShortName || agency.AgencyName : collab.CollaborationID) + '.csv', U.toCsv([
      { key: 'Activity', label: 'Activity' }, { key: 'Classification', label: 'Classification' }, { key: 'Faculty', label: 'Faculty' },
      { key: 'Status', label: 'Status' }, { key: 'Progress', label: 'Progress' }, { key: 'Target', label: 'Target completion' },
      { key: 'LatestReport', label: 'Latest report' }
    ], rows));
  };

  function download(filename, content) {
    if (!content) { UI.toast('Nothing to export', 'No records in the current selection.', 'warn'); return; }
    const ok = U.download(filename, content);
    UI.toast(ok ? 'Export ready' : 'Export failed', ok ? filename + ' · permission-scoped' : 'Your browser blocked the download.', ok ? 'success' : 'error');
  }

  /* ----------------------------------------------------------------- menus */
  function openRoleMenu(anchor) {
    const state = Store.state;
    const root = document.getElementById('menu-root');
    root.innerHTML = '';
    const menu = document.createElement('div');
    menu.className = 'menu';
    const users = state.source === 'demo' ? (state.demoUsers || []) : [];
    menu.innerHTML = '<div class="menu__label">' + (state.source === 'demo' ? 'Demonstration role switcher' : T.t('Signed in')) + '</div>' +
      (users.length ? users.map(u => {
        const active = state.session && state.session.userID === u.UserID;
        const agency = u.AgencyID ? D.agency(u.AgencyID, D.contextData(state.session, state.data)) : null;
        return '<button class="menu__item' + (active ? ' is-active' : '') + '" data-act="switch-user" data-id="' + U.attr(u.UserID) + '" type="button">' +
          UI.avatar(u.FullName, { size: 'sm' }) +
          '<span style="min-width:0;flex:1"><span style="display:block;font-size:11.5px;font-weight:580">' + U.escapeHtml(u.FullName) + '</span>' +
          '<span style="display:block;font-size:9.5px;color:var(--muted)">' + U.escapeHtml(C.roleLabel(u.Role) + (u.FacultyID ? ' · ' + (D.faculty(u.FacultyID, D.contextData(state.session, state.data)) || {}).FacultyCode : agency ? ' · ' + agency.ShortName : '')) + '</span></span>' +
          (active ? C.icon('check', 14) : '') + '</button>';
      }).join('') : '<div class="menu__item" style="cursor:default;color:var(--muted)">' + U.escapeHtml(T.t('Identity is resolved by Google')) + '</div>') +
      (state.source === 'demo' ? '<div class="menu__sep"></div><div class="menu__item" style="cursor:default;color:var(--faint);font-size:10.5px;line-height:1.4">Role switching is a demonstration aid, not authentication.</div>' : '') +
      '<div class="menu__sep"></div>' +
      '<button class="menu__item" data-act="goto-settings" type="button">' + C.icon('settings', 15) + ' ' + U.escapeHtml(T.t('Settings')) + '</button>' +
      (state.session && state.session.authMethod === 'token'
        ? '<button class="menu__item" data-act="signin-signout" type="button">' + U.escapeHtml(T.t('Sign out of this device')) + '</button>'
        : '');

    root.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.top = (rect.bottom + 8 + window.scrollY) + 'px';
    menu.style.left = Math.max(12, Math.min(rect.right - 250, window.innerWidth - 262)) + 'px';
    menu.style.position = 'absolute';
    requestAnimationFrame(() => menu.classList.add('is-open'));

    function close(e) {
      if (e && (menu.contains(e.target) || anchor.contains(e.target))) return;
      menu.classList.remove('is-open');
      setTimeout(() => menu.remove(), 150);
      document.removeEventListener('click', close, true);
    }
    setTimeout(() => document.addEventListener('click', close, true), 10);
  }

  function openNotificationPanel() {
    const state = Store.state;
    const notifs = D.notifications(state.session, state.data).slice(0, 6);
    const read = state.prefs.notifRead || {};
    const ctl = UI.modal({
      title: 'Notifications',
      sub: 'Derived from live records · thresholds configurable in Settings',
      body: notifs.length ? '<div class="notif-group">' + notifs.map(n =>
        '<button class="notif' + (read[n.id] ? '' : ' is-unread') + '" type="button" data-act="open-notification" data-id="' + U.attr(n.id) + '" data-route="' + U.attr(n.route) + '">' +
        '<span class="notif__icon" data-tone="' + U.attr(n.severity) + '">' + C.icon(n.icon || 'bell', 15) + '</span>' +
        '<span class="notif__body"><span class="notif__title">' + U.escapeHtml(n.title) + '</span>' +
        '<span class="notif__text">' + U.escapeHtml(n.text) + '</span>' +
        '<span class="notif__meta">' + (n.meta || []).filter(Boolean).join(' · ') + '</span></span>' +
        '<span class="notif__side">' + C.icon('chevronRight', 15) + '</span></button>').join('') + '</div>'
        : '<div class="note note--ok"><div class="note__title">You are up to date</div>No outstanding alerts within the current thresholds.</div>',
      footer: '<button class="btn" data-act="close-modal" type="button">Close</button><span class="spacer"></span>' +
        '<button class="btn btn--primary" data-open-notification-centre type="button">Open notification centre</button>'
    });
    ctl.el.querySelector('[data-act=close-modal]').addEventListener('click', ctl.close);
    ctl.el.querySelector('[data-open-notification-centre]').addEventListener('click', () => { ctl.close(); navigate('#/notifications'); });
  }

  /* --------------------------------------------------------------- actions */
  const ACTIONS = {
    'toggle-nav': () => {
      const app = document.getElementById('app');
      app.classList.toggle('is-nav-open');
    },
    'collapse-sidebar': () => {
      Store.savePrefs({ sidebarCollapsed: !Store.state.prefs.sidebarCollapsed });
      App.render();
    },
    'toggle-theme': () => Store.toggleTheme(),
    'role-menu': el => openRoleMenu(el),
    'switch-user': el => {
      Store.setUser(el.getAttribute('data-id')).then(() => UI.toast('Role switched', C.roleLabel(Store.state.session.role))).catch(err => UI.toast('Switch failed', err.message, 'error'));
    },
    'open-notifications': () => openNotificationPanel(),
    'refresh': async () => {
      try { await Store.manualRefresh(); UI.toast('Synchronised', 'Records refreshed from ' + (Store.state.source === 'demo' ? 'browser storage' : 'Google Sheets') + '.'); }
      catch (err) { App.render(); UI.toast('Sync failed', err.message, 'error'); }
    },
    'goto-register': () => navigate('#/register'),
    'goto-agencies': () => navigate('#/agencies'),
    'agency-category': el => {
      const type = el.getAttribute('data-type');
      const current = Store.state.filters.agencyType || 'ALL';
      Store.state.filters.agencyType = current === type ? 'ALL' : type;
      App.render();
    },
    'goto-activities': () => navigate('#/activities'),
    'goto-timeline': () => navigate('#/timeline'),
    'goto-reports': () => navigate('#/reports'),
    'goto-settings': () => navigate('#/settings'),
    'goto-notifications': () => navigate('#/notifications'),

    'exec-reset': () => { Store.state.execFilters = {}; App.render(); },
    'exec-timeline': el => { Store.state.execTimeline = el.getAttribute('data-value'); App.render(); },
    'new-faculty': () => Forms.faculty(null),
    'edit-faculty': el => Forms.faculty(el.getAttribute('data-id')),
    'export-audit': () => {
      const rows = Views.auditRows(Store.state);
      if (!rows.length) { UI.toast('Nothing to export', 'No audit events are loaded.', 'warn'); return; }
      U.download('sccc-audit-' + U.today() + '.csv', U.toCsv([
        { key: 'Timestamp', label: 'Timestamp' }, { key: 'User', label: 'User' }, { key: 'Action', label: 'Action' },
        { key: 'EntityType', label: 'Entity type' }, { key: 'EntityID', label: 'Entity ID' },
        { key: 'Previous', label: 'Previous value' }, { key: 'New', label: 'New value' }
      ], rows));
      UI.toast('Export ready', 'Audit log CSV');
    },
    'set-view': el => { Store.setView(el.getAttribute('data-view')); App.render(); },
    'timeline-zoom': el => { Store.state.timelineZoom = el.getAttribute('data-zoom'); App.render(); },
    'toggle-row': el => {
      const id = el.getAttribute('data-id');
      Store.toggleExpanded(id);
      App.render();
    },
    'open-collab': el => navigate('#/collaboration/' + el.getAttribute('data-id')),
    'detail-tab': el => {
      const tab = el.getAttribute('data-tab');
      navigate('#/collaboration/' + el.getAttribute('data-id') + '?tab=' + tab);
    },
    'open-activity': el => {
      const id = el.getAttribute('data-id');
      const act = (Store.state.data.activities || []).find(a => a.ActivityID === id);
      if (act) navigate('#/collaboration/' + act.CollaborationID + '?tab=activities&highlight=' + id);
    },
    'edit-collab': el => Forms.collaboration(el.getAttribute('data-id')),
    'new-collab': () => Forms.collaboration(null),
    'new-collab-for': el => Forms.collaboration(null, { agencyID: el.getAttribute('data-id') }),
    'propose-activity': async el => {
      const agencyID = el.getAttribute('data-id');
      let targets = [];
      try {
        const res = await Store.proposalTargets(agencyID);
        targets = (res && res.targets) || [];
      } catch (err) {
        UI.toast(T.t('Unable to load collaborations'), err && err.message ? err.message : '', 'error');
        return;
      }
      const canStart = P.has(Store.state.session, 'collab.create');
      const options = targets.map(target =>
        '<option value="' + U.attr(target.CollaborationID) + '">' + U.escapeHtml(target.CollaborationTitle) +
        ' — ' + U.escapeHtml(C.statusLabel(target.AgreementStatus)) + '</option>').join('');
      const ctl = UI.modal({
        title: T.t('Propose activity'),
        sub: targets.length ? T.t('Choose the signed instrument this activity belongs to.')
          : T.t('This partner has no signed instrument yet.'),
        body: targets.length
          ? '<div class="form-row"><label for="proposal-target">' + U.escapeHtml(T.t('Signed instrument')) + '</label>' +
            '<select class="select" id="proposal-target">' + options + '</select>' +
            '<span class="form-hint">' + U.escapeHtml(T.t('The activity is recorded under your faculty; the instrument itself stays with its owners.')) + '</span></div>'
          : '<p class="tiny muted" style="line-height:1.5">' + U.escapeHtml(T.t('Start a collaboration with this partner first, then propose the activity under it.')) + '</p>',
        footer: '<button class="btn" data-act="cancel" type="button">' + U.escapeHtml(T.t('Cancel')) + '</button><span class="spacer"></span>' +
          (targets.length
            ? '<button class="btn btn--primary" id="proposal-continue" type="button">' + U.escapeHtml(T.t('Continue')) + '</button>'
            : (canStart ? '<button class="btn btn--primary" id="proposal-start" type="button">' + U.escapeHtml(T.t('Start collaboration')) + '</button>' : ''))
      });
      ctl.el.querySelector('[data-act=cancel]').addEventListener('click', ctl.close);
      const continueBtn = ctl.el.querySelector('#proposal-continue');
      if (continueBtn) continueBtn.addEventListener('click', () => {
        const id = ctl.el.querySelector('#proposal-target').value;
        const target = targets.filter(t => t.CollaborationID === id)[0];
        ctl.close();
        setTimeout(() => Forms.activity(id, null, { collab: target }), 180);
      });
      const startBtn = ctl.el.querySelector('#proposal-start');
      if (startBtn) startBtn.addEventListener('click', () => {
        ctl.close();
        setTimeout(() => Forms.collaboration(null, { agencyID: agencyID }), 180);
      });
    },
    'reclassify-agencies': async () => {
      const ok = await UI.confirm({
        title: T.t('Reclassify agency categories'),
        message: T.t('Older agency types are rewritten as University, NGO or Other Agency. Nothing is deleted; running it again changes nothing.'),
        confirmLabel: T.t('Reclassify')
      });
      if (!ok) return;
      try {
        const res = await Store.reclassifyAgencies();
        const count = res && typeof res.updated === 'number' ? res.updated : 0;
        UI.toast(T.t('Agency categories updated'), T.t('{count} record(s) changed.', { count: count }));
        const slot = document.getElementById('reclassify-result');
        if (slot) slot.textContent = T.t('{count} record(s) changed.', { count: count });
      } catch (err) {
        UI.toast(T.t('Reclassification failed'), err && err.message ? err.message : '', 'error');
      }
    },
    'edit-agency': el => Forms.agency(el.getAttribute('data-id')),
    'new-agency': () => Forms.agency(null),
    'edit-activity': el => Forms.activity(null, el.getAttribute('data-id')),
    'new-activity': el => Forms.activity(el.getAttribute('data-id'), null),
    'report-activity': el => Forms.report(el.getAttribute('data-id')),
    'new-milestone': el => Forms.milestone(el.getAttribute('data-id'), null),
    'edit-milestone': el => Forms.milestone(el.getAttribute('data-activity'), el.getAttribute('data-id')),
    'new-user': () => Forms.user(null),
    'edit-user': el => Forms.user(el.getAttribute('data-id')),
    'delete-user': async el => {
      const id = el.getAttribute('data-id');
      const user = (Store.state.data.users || []).find(u => u.UserID === id);
      const ok = await UI.confirm({
        title: 'Delete user',
        danger: true,
        confirmLabel: 'Delete user',
        message: 'The account is removed from the authorisation registry. Reports and audit entries stay attributed to this email; live activity assignments are unlinked.',
        detail: user ? user.FullName + ' · ' + user.Email + ' · ' + C.roleLabel(user.Role) : id
      });
      if (!ok) return;
      try {
        const res = await Store.deleteUser(id);
        UI.toast('User deleted', (res && res.removedAssignments ? res.removedAssignments + ' assignment(s) unlinked' : 'Account removed'));
      } catch (err) { UI.toast('Delete failed', err.message, 'error'); }
    },
    'new-document': el => Forms.document(el.getAttribute('data-id')),
    'filter-agency': el => {
      const id = el.getAttribute('data-id');
      const agency = D.agency(id, D.contextData(Store.state.session, Store.state.data));
      Store.setFilters({ search: agency ? agency.AgencyName : '', kpi: null }, { silent: true });
      navigate('#/register');
      App.render();
    },
    'open-faculty-activities': el => {
      if (!P.isInternal(Store.state.session) || !P.has(Store.state.session, 'activity.view')) return;
      Store.clearFilters({ silent: true });
      Store.setFilters({ faculty: el.getAttribute('data-id') }, { silent: true });
      navigate('#/activities');
    },
    'filter-type': el => { Store.setFilters({ type: el.getAttribute('data-value'), kpi: null }); App.render(); },
    'clear-filters': () => { Store.clearFilters(); Store.state.filters.highlight = null; App.render(); },
    'drill': el => {
      const kind = el.getAttribute('data-kind');
      const key = el.getAttribute('data-key');
      const label = el.getAttribute('data-label');
      const k = D.globalKPIs(Views.executiveData(Store.state));
      const ids = (k.ids && k.ids[key]) || [];
      Store.clearFilters({ silent: true });
      Store.setFilters({ kpi: { kind: kind, key: key, label: label, ids: ids } }, { silent: true });
      if (kind === 'agency') navigate('#/agencies');
      else if (kind === 'collab') navigate('#/register');
      else navigate('#/activities');
    },
    'notif-filter': el => { Store.state.notifFilter = el.getAttribute('data-value'); App.render(); },
    'open-notification': el => {
      const id = el.getAttribute('data-id');
      const route = el.getAttribute('data-route');
      Store.markNotificationRead(id, true);
      const overlay = document.querySelector('.overlay');
      if (overlay) { const modal = document.querySelector('.modal'); if (modal) { modal.classList.remove('is-open'); overlay.classList.remove('is-open'); setTimeout(() => { overlay.remove(); if (modal) modal.remove(); }, 200); document.body.style.overflow = ''; } }
      navigate(route);
    },
    'mark-all-read': () => {
      const notifs = D.notifications(Store.state.session, Store.state.data).map(n => n.id);
      Store.markAllNotificationsRead(notifs);
      App.render();
      UI.toast('Notifications cleared', notifs.length + ' alert(s) marked as read.');
    },
    'print': () => window.print(),
    'export-csv': () => {
      const route = Store.state.route.name;
      if (route === 'activities') Exports.activities();
      else if (route === 'timeline') Exports.timeline();
      else if (route === 'reports') Exports.compliance();
      else if (route === 'collaboration') Exports.detail(Store.state.route.params.id);
      else Exports.register();
    },
    'export-executive': () => Exports.executive(),
    'export-analytics': () => Exports.analytics(),
    'export-faculty': () => Exports.analytics(),
    'export-compliance': () => Exports.compliance(),
    'export-timeline': () => Exports.timeline(),
    'export-detail': el => Exports.detail(el.getAttribute('data-id')),
    'archive-agency': async el => {
      const id = el.getAttribute('data-id');
      const agency = (Store.state.data.agencies || []).find(a => a.AgencyID === id);
      const archiving = (agency.Status || 'ACTIVE') !== 'ARCHIVED';
      const ok = await UI.confirm({
        title: archiving ? 'Archive agency' : 'Restore agency',
        danger: archiving,
        confirmLabel: archiving ? 'Archive agency' : 'Restore agency',
        message: archiving
          ? 'The institution remains linked to its collaborations, activities and reports, but is hidden from active lists and new agreements.'
          : 'The institution will be available again for new agreements.',
        detail: agency ? agency.AgencyName : ''
      });
      if (!ok) return;
      try { await Store.archiveAgency(id); UI.toast(archiving ? 'Agency archived' : 'Agency restored'); } catch (err) { UI.toast('Action failed', err.message, 'error'); }
    },
    'verify-collab': async el => {
      const id = el.getAttribute('data-id');
      const ok = await UI.confirm({
        title: 'Mark instrument verified',
        confirmLabel: 'Confirm verification',
        message: 'Confirm that the signed instrument has been physically or digitally inspected by PPS and matches the recorded signing date and scope. This changes institutional KPI counts.',
      });
      if (!ok) return;
      try {
        const collab = (Store.state.data.collaborations || []).find(c => c.CollaborationID === id);
        await Store.saveCollaboration(Object.assign({}, collab, {
          VerificationStatus: 'VERIFIED',
          AgreementStatus: collab.AgreementStatus === 'REPORTED_SIGNED' ? 'VERIFIED_SIGNED' : collab.AgreementStatus,
          FacultyIDs: D.collabAssignments(id, D.contextData(Store.state.session, Store.state.data)).map(a => a.FacultyID)
        }));
        UI.toast('Instrument verified', 'KPI counts recalculated.');
      } catch (err) { UI.toast('Verification failed', err.message, 'error'); }
    },
    'save-settings': async () => {
      const form = document.getElementById('settings-health');
      if (!form) return;
      const values = UI.formValues(form);
      const numbers = {};
      Object.keys(values).forEach(k => { numbers[k] = values[k] === null ? null : Number(values[k]); });
      try {
        await Store.saveSettings(numbers);
        UI.toast('Settings saved', 'Health scoring and thresholds recalculated.');
      } catch (err) { UI.toast('Save failed', err.message, 'error'); }
    },
    'reset-demo': async () => {
      const ok = await UI.confirm({
        title: 'Reset demonstration data', danger: true, confirmLabel: 'Reset data',
        message: 'All local edits will be discarded and the seeded dataset restored. This does not touch the institutional Google Sheet.',
      });
      if (!ok) return;
      try { await Store.resetDemo(); UI.toast('Demonstration data reset', 'Seeded records restored.'); } catch (err) { UI.toast('Reset failed', err.message, 'error'); }
    },
    'cal-prev': () => { const d = Store.state.calendarMonth ? new Date(Store.state.calendarMonth) : new Date(); Store.state.calendarMonth = new Date(d.getFullYear(), d.getMonth() - 1, 1); App.render(); },
    'cal-next': () => { const d = Store.state.calendarMonth ? new Date(Store.state.calendarMonth) : new Date(); Store.state.calendarMonth = new Date(d.getFullYear(), d.getMonth() + 1, 1); App.render(); },
    'cal-today': () => { Store.state.calendarMonth = new Date(); App.render(); },

    /* ------------------------------------------------------------- locale */
    'set-locale': el => {
      T.set(el.getAttribute('data-id'));
      Store.savePrefs({ locale: T.current() });
      App.render();
    },

    /* ----------------------------------------------------- partner sign-in */
    'signin-start': async () => {
      const input = document.getElementById('signin-email');
      const email = ((input && input.value) || '').trim();
      if (!email) {
        Store.state.signIn = { step: 'email', email: '', busy: false, notice: null, error: 'Enter the email address PPS registered for you.' };
        App.render();
        return;
      }
      Store.state.signIn = { step: 'email', email: email, busy: true, notice: null, error: null };
      App.render();
      try {
        await Store.signInStart(email);
        Store.state.signIn = { step: 'code', email: email, busy: false, notice: 'If that address is registered with PPS, a code is on its way.', error: null };
      } catch (err) {
        Store.state.signIn = { step: 'email', email: email, busy: false, notice: null, error: err.message };
      }
      App.render();
    },
    'signin-verify': async () => {
      const input = document.getElementById('signin-code');
      const code = ((input && input.value) || '').replace(/\D/g, '');
      const email = (Store.state.signIn && Store.state.signIn.email) || '';
      if (!/^\d{6}$/.test(code)) {
        Store.state.signIn = Object.assign({}, Store.state.signIn, { busy: false, error: 'Enter the six-digit code exactly as it appears in the email.' });
        App.render();
        return;
      }
      Store.state.signIn = Object.assign({}, Store.state.signIn, { busy: true, notice: null, error: null });
      App.render();
      try {
        await Store.signInVerify(email, code);
        await Store.load();
        Store.state.signIn = { step: 'email', email: '', busy: false, notice: null, error: null };
        App.render();
        UI.toast('Signed in', 'Partner access confirmed.');
      } catch (err) {
        Store.state.signIn = Object.assign({}, Store.state.signIn, { busy: false, error: err.message });
        App.render();
      }
    },
    'signin-redeem': async () => {
      const input = document.getElementById('signin-invite-code');
      const code = ((input && input.value) || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
        Store.state.signIn = Object.assign({}, Store.state.signIn, { busy: false, error: 'Enter the code exactly as PPS sent it, including the dash.' });
        App.render();
        return;
      }
      Store.state.signIn = Object.assign({}, Store.state.signIn, { busy: true, notice: null, error: null });
      App.render();
      try {
        await Store.redeemInvite(code);
        await Store.load();
        Store.state.signIn = { step: 'email', email: '', busy: false, notice: null, error: null };
        App.render();
        UI.toast('Signed in', 'Partner access confirmed.');
      } catch (err) {
        Store.state.signIn = Object.assign({}, Store.state.signIn, { busy: false, error: err.message });
        App.render();
      }
    },
    'signin-email': () => {
      Store.state.signIn = Object.assign({}, Store.state.signIn, { step: 'email', email: '', busy: false, notice: null, error: null });
      App.render();
      const input = document.getElementById('signin-email');
      if (input) input.focus();
    },
    'signin-invite': () => {
      Store.state.signIn = Object.assign({}, Store.state.signIn, { step: 'invite', busy: false, notice: null, error: null });
      App.render();
    },
    'signin-signout': async () => {
      try { await Store.signOut(); } catch (err) { /* the token is already discarded locally */ }
      Store.state.session = null;
      Store.state.error = null;
      Store.state.errorCode = null;
      Store.state.signIn = { step: 'email', email: '', busy: false, notice: null, error: null };
      try { await Store.load(); } catch (err) { /* the sign-in screen takes over */ }
      App.render();
    },
    'issue-invite': async el => {
      const id = el.getAttribute('data-id');
      try {
        const result = await Store.issueInvite(id);
        const ctl = UI.modal({
          title: 'Partner invitation code',
          sub: result.email,
          body: '<p class="tiny muted" style="margin:0 0 12px">Share this code with the partner through a trusted channel. It can be used once, expires in seven days, and only ever resolves to this account.</p>' +
            '<div class="mono" style="font-size:22px;letter-spacing:.14em;text-align:center;padding:16px;border:1px dashed var(--border);border-radius:10px">' + U.escapeHtml(result.code) + '</div>',
          footer: '<button class="btn" data-act="close-modal" type="button">Close</button>'
        });
        ctl.el.querySelector('[data-act=close-modal]').addEventListener('click', ctl.close);
      } catch (err) {
        UI.toast('Could not issue a code', err.message, 'error');
      }
    }
  };

  /* ------------------------------------------------------------ delegation */
  function handleClick(event) {
    const nav = event.target.closest('[data-nav]');
    if (nav) {
      event.preventDefault();
      navigate(nav.getAttribute('href'));
      return;
    }
    const el = event.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (!ACTIONS[act]) return;
    if (el.tagName === 'A') event.preventDefault();
    if (['filter-search', 'filter-status', 'filter-faculty', 'filter-country', 'pref-theme', 'pref-sidebar', 'pref-poll', 'pref-demo-data'].indexOf(act) !== -1) return;
    event.preventDefault();
    // Any menu action closes its menu, so stale check marks never linger.
    if (el.closest('.menu')) {
      const root = document.getElementById('menu-root');
      if (root) root.innerHTML = '';
    }
    try { ACTIONS[act](el, event); } catch (err) { console.error(err); UI.toast('Action failed', err.message, 'error'); }
  }

  function handleInput(event) {
    const el = event.target;
    if (el.id === 'global-search') {
      const value = el.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        Store.setFilters({ search: value }, { silent: true });
        Store.emit('filters');
      }, 260);
      return;
    }
    if (el.getAttribute('data-act') === 'filter-search') {
      const value = el.value;
      Store.setFilters({ search: value }, { silent: true });
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => App.render(), 220);
      return;
    }
    if (el.id === 'audit-search') {
      const value = el.value;
      Store.state.auditFilter = Object.assign({ search: '', action: 'ALL' }, Store.state.auditFilter, { search: value });
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => App.render(), 220);
    }
  }

  function handleChange(event) {
    const el = event.target;
    const act = el.getAttribute('data-act');
    if (act === 'exec-filter') {
      const name = el.getAttribute('data-name');
      Store.state.execFilters = Object.assign({}, Store.state.execFilters || {}, { [name]: el.value });
      App.render();
    }
    else if (act === 'audit-action') {
      Store.state.auditFilter = Object.assign({ search: '', action: 'ALL' }, Store.state.auditFilter, { action: el.value });
      App.render();
    }
    else if (act === 'filter-status') { Store.setFilters({ status: el.value }); App.render(); }
    else if (act === 'filter-faculty') { Store.setFilters({ faculty: el.value }); App.render(); }
    else if (act === 'filter-country') { Store.setFilters({ country: el.value }); App.render(); }
    else if (act === 'pref-theme') { Store.savePrefs({ theme: el.value }); Store.applyTheme(); App.render(); }
    else if (act === 'pref-sidebar') { Store.savePrefs({ sidebarCollapsed: el.value === 'collapsed' }); App.render(); }
    else if (act === 'pref-poll') { Store.savePrefs({ pollSeconds: Number(el.value) }); Store.restartPolling(); UI.toast('Polling updated', el.value === '0' ? 'Background refresh paused.' : 'Every ' + el.value + ' seconds while visible.'); }
    else if (act === 'pref-demo-data') {
      const on = el.value === 'on';
      Store.savePrefs({ demoData: on });
      Store.setDemoOverlay(on).then(() => UI.toast('Dataset updated', on ? 'Fictional demo records included.' : 'Only core synthetic examples are shown.')).catch(err => UI.toast('Update failed', err.message, 'error'));
    }
  }

  function handleKeydown(event) {
    const tag = (event.target.tagName || '').toLowerCase();
    if (event.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
      const search = document.getElementById('global-search');
      if (search) { event.preventDefault(); search.focus(); }
    }
    if (event.key === 'Escape') {
      const app = document.getElementById('app');
      if (app.classList.contains('is-nav-open')) app.classList.remove('is-nav-open');
    }
  }

  /* ------------------------------------------------------------------ boot */
  App.start = async function () {
    const adapter = (window.SCCC.gasAdapter && window.SCCC.gasAdapter.available()) ? window.SCCC.gasAdapter : window.SCCC.demoAdapter;
    Store.init(adapter).state.route = parseRoute();

    window.addEventListener('hashchange', () => {
      Store.state.route = parseRoute();
      if (Store.state.route.query.tab === undefined && Store.state.route.name === 'collaboration') Store.state.route.query.tab = 'overview';
      App.render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('resize', U.debounce(() => {
      const navToggle = document.getElementById('nav-toggle');
      if (navToggle) navToggle.style.display = window.innerWidth <= 900 ? 'grid' : 'none';
    }, 200));

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) Store.poll().catch(() => {});
    });

    Store.on(reason => {
      if (['loaded', 'filters', 'view', 'theme', 'expand', 'remote-change', 'notifications', 'sync'].indexOf(reason) !== -1) App.render();
    });

    App.render();
    try {
      await Store.load();
    } catch (err) {
      App.render();
      UI.toast('Could not load records', err.message, 'error');
      return;
    }
    Store.state.route = parseRoute();
    App.render();
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.App = App;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.start());
  else App.start();
})();
