/* ==========================================================================
   55 — Store
   Single source of truth for the UI. Talks to an adapter (demo or live),
   keeps preferences, and broadcasts change events to the router/views.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const P = window.SCCC.Permissions;
  const D = window.SCCC.Derive;
  const T = window.SCCC.T;

  const listeners = [];
  let adapter = null;
  let pollTimer = null;

  const Store = {
    state: {
      ready: false,
      loading: true,
      error: null,
      errorCode: null,
      source: 'demo',
      session: null,
      signIn: { step: 'email', email: '', busy: false, notice: null, error: null },
      data: { agencies: [], collaborations: [], faculties: [], users: [], collabAssignments: [], activityAssignments: [], activities: [], milestones: [], reports: [], documents: [], auditLogs: [], settings: {} },
      revision: 0,
      signInRoles: [],
      updatedAt: null,
      lastSyncAt: null,
      syncStatus: 'idle',
      demoUsers: [],
      demoOverlay: false,
      route: { name: 'executive', params: {}, query: {} },
      view: 'table',
      filters: {
        search: '',
        type: 'ALL',
        status: 'ALL',
        faculty: 'ALL',
        country: 'ALL',
        classification: 'ALL',
        agencyType: 'ALL',
        health: 'ALL',
        kpi: null,
        ids: null
      },
      expanded: {},
      prefs: {
        theme: 'light',
        sidebarCollapsed: false,
        demoUserID: null,
        demoData: true,
        pollSeconds: 45,
        density: 'comfortable',
        locale: 'en',
        notifRead: {}
      }
    },

    on(fn) { listeners.push(fn); return function () { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },

    emit(reason) {
      listeners.slice().forEach(fn => { try { fn(reason); } catch (err) { console.error(err); } });
    },

    init(selectedAdapter) {
      adapter = selectedAdapter;
      this.state.source = adapter.kind;
      this.state.prefs = this.loadPrefs();
      T.set(this.state.prefs.locale);
      this.applyTheme();
      return this;
    },

    can(cap) { return P.has(this.state.session, cap); },

    ctx() { return D.contextData(this.state.session, this.state.data); },

    settings() { return D.settings(this.state.data); },

    hasAccessError() {
      return ['IDENTITY_UNAVAILABLE', 'OWNER_ACCOUNT', 'UNIDENTIFIED', 'UNAUTHENTICATED', 'NOT_REGISTERED', 'INACTIVE', 'INVALID_ROLE', 'EXTERNAL_DISABLED', 'FORBIDDEN']
        .includes(this.state.errorCode);
    },

    recordSyncError(err) {
      this.state.error = err.message || 'Unable to load records.';
      this.state.errorCode = err.code || null;
      this.state.syncStatus = 'error';
      if (this.hasAccessError()) {
        this.state.session = null;
        this.state.data = {};
        this.state.revision = 0;
        this.state.lastSyncAt = null;
      }
    },

    /* --------------------------------------------------------- preferences */
    loadPrefs() {
      const defaults = this.state.prefs;
      try {
        const raw = window.localStorage.getItem(C.APP.prefsKey);
        if (!raw) return defaults;
        return Object.assign({}, defaults, JSON.parse(raw));
      } catch (err) { return defaults; }
    },

    savePrefs(patch) {
      this.state.prefs = Object.assign({}, this.state.prefs, patch || {});
      try { window.localStorage.setItem(C.APP.prefsKey, JSON.stringify(this.state.prefs)); } catch (err) { /* ignore */ }
    },

    applyTheme() {
      const theme = this.state.prefs.theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', theme);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'dark' ? '#08101c' : '#f4f6f9');
    },

    toggleTheme() {
      this.savePrefs({ theme: this.state.prefs.theme === 'dark' ? 'light' : 'dark' });
      this.applyTheme();
      this.emit('theme');
    },

    /* ------------------------------------------------------------- loading */
    async load(opts) {
      const options = opts || {};
      if (!adapter) throw new Error('No data adapter configured.');
      if (!options.silent) {
        this.state.loading = !this.state.ready;
        this.state.error = null;
        this.state.errorCode = null;
        this.emit('loading');
      }
      this.state.syncStatus = 'syncing';
      try {
        let payload = await adapter.bootstrap({ userID: this.state.prefs.demoUserID });
        if (!payload.session && this.state.source === 'demo' && this.state.prefs.demoUserID) {
          // The remembered demo identity no longer exists (deleted user); fall back
          // to the default demonstration account and forget the stale preference.
          this.savePrefs({ demoUserID: null });
          payload = await adapter.bootstrap({});
        }
        this.state.session = payload.session;
        this.state.data = payload.data;
        this.state.revision = payload.revision;
        this.state.signInRoles = payload.signInRoles || [];
        this.state.updatedAt = payload.updatedAt;
        this.state.demoUsers = payload.demoUsers || [];
        this.state.demoOverlay = !!payload.demoOverlay;
        if (!this.state.prefs.demoUserID && payload.session) {
          this.savePrefs({ demoUserID: payload.session.userID });
        }
        if (payload.session && payload.session.role === 'AGENCY_VIEWER') {
          this.state.filters = Object.assign({}, this.state.filters, { type: 'ALL', classification: 'ALL', health: 'ALL', kpi: null, ids: null });
        }
        this.state.ready = true;
        this.state.loading = false;
        this.state.error = null;
        this.state.errorCode = null;
        this.state.syncStatus = 'ok';
        this.state.lastSyncAt = U.nowIso();
        this.restartPolling();
        this.emit('loaded');
        return payload;
      } catch (err) {
        this.recordSyncError(err);
        this.state.loading = false;
        this.emit('error');
        throw err;
      }
    },

    async setUser(userID) {
      if (this.state.source !== 'demo') return;
      this.savePrefs({ demoUserID: userID });
      this.state.filters = Object.assign({}, this.state.filters, { kpi: null, ids: null });
      this.state.expanded = {};
      await this.load();
    },

    /* ------------------------------------------------------ partner sign-in */
    signInStart(email) { return adapter.signInStart(email); },
    signInVerify(email, code) { return adapter.signInVerify(email, code); },
    redeemInvite(code) { return adapter.redeemInvite(code); },
    issueInvite(userID) { return adapter.issueInvite(userID); },
    signOut() { return adapter.signOut(); },

    restartPolling() {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (this.state.source !== 'live' && !this.state.ready) return;
      const interval = Number(this.state.prefs.pollSeconds);
      const seconds = Number.isFinite(interval) ? interval : 45;
      if (seconds < 10) return;
      pollTimer = setInterval(() => { this.poll().catch(() => {}); }, seconds * 1000);
    },

    async poll() {
      if (!adapter || document.hidden || this.state.syncStatus === 'syncing' || Number(this.state.prefs.pollSeconds) === 0) return;
      try {
        const info = await adapter.revision();
        if (info && (!this.state.session || Number(info.revision) !== Number(this.state.revision))) {
          await this.load({ silent: true });
          this.emit('remote-change');
        } else {
          this.state.lastSyncAt = U.nowIso();
          this.state.syncStatus = 'ok';
          this.emit('sync');
        }
      } catch (err) {
        this.recordSyncError(err);
        this.emit('sync');
      }
    },

    async manualRefresh() {
      this.state.syncStatus = 'syncing';
      this.emit('sync');
      await this.load({ silent: true });
    },

    /* ------------------------------------------------------------ mutations */
    async saveAgency(record) {
      const res = await adapter.saveAgency(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async archiveAgency(id) {
      const res = await adapter.archiveAgency(this.state.session, id);
      await this.load({ silent: true });
      return res;
    },

    async saveCollaboration(record) {
      const res = await adapter.saveCollaboration(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async saveActivity(record) {
      const res = await adapter.saveActivity(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async deleteActivity(id) {
      const res = await adapter.deleteActivity(this.state.session, id);
      await this.load({ silent: true });
      return res;
    },

    async saveDocument(record) {
      const res = await adapter.saveDocument(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async saveMilestone(record) {
      const res = await adapter.saveMilestone(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async deleteMilestone(id) {
      const res = await adapter.deleteMilestone(this.state.session, id);
      await this.load({ silent: true });
      return res;
    },

    async submitReport(payload) {
      const res = await adapter.submitReport(this.state.session, payload);
      await this.load({ silent: true });
      return res;
    },

    async saveUser(record) {
      const res = await adapter.saveUser(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async deleteUser(userID) {
      const res = await adapter.deleteUser(this.state.session, userID);
      await this.load({ silent: true });
      return res;
    },

    async saveFaculty(record) {
      const res = await adapter.saveFaculty(this.state.session, record);
      await this.load({ silent: true });
      return res;
    },

    async saveSettings(patch) {
      const res = await adapter.saveSettings(this.state.session, patch);
      await this.load({ silent: true });
      return res;
    },

    async proposalTargets(agencyID) {
      return adapter.proposalTargets(this.state.session, agencyID);
    },

    async reclassifyAgencies() {
      const res = await adapter.reclassifyAgencies(this.state.session);
      await this.load({ silent: true });
      return res;
    },

    async setDemoOverlay(enabled) {
      if (this.state.source !== 'demo') return null;
      const res = await adapter.setDemoOverlay(enabled);
      await this.load({ silent: true });
      return res;
    },

    async resetDemo() {
      const res = await adapter.reset({ keepDemoOff: !this.state.prefs.demoData });
      this.state.expanded = {};
      this.state.filters = Object.assign({}, this.state.filters, { kpi: null, ids: null, search: '' });
      await this.load();
      return res;
    },

    /* --------------------------------------------------------------- filters */
    setFilters(patch, opts) {
      this.state.filters = Object.assign({}, this.state.filters, patch);
      if (!opts || !opts.silent) this.emit('filters');
    },

    clearFilters(opts) {
      this.state.filters = {
        search: '', type: 'ALL', status: 'ALL', faculty: 'ALL', country: 'ALL',
        classification: 'ALL', health: 'ALL', kpi: null, ids: null
      };
      if (!opts || !opts.silent) this.emit('filters');
    },

    toggleExpanded(collabID) {
      const expanded = Object.assign({}, this.state.expanded);
      expanded[collabID] = !expanded[collabID];
      this.state.expanded = expanded;
      this.emit('expand');
    },

    setView(view) {
      this.state.view = view;
      this.emit('view');
    },

    markNotificationRead(id, read) {
      const notifRead = Object.assign({}, this.state.prefs.notifRead);
      if (read === false) delete notifRead[id]; else notifRead[id] = U.nowIso();
      this.savePrefs({ notifRead });
      this.emit('notifications');
    },

    markAllNotificationsRead(ids) {
      const notifRead = Object.assign({}, this.state.prefs.notifRead);
      (ids || []).forEach(id => { notifRead[id] = U.nowIso(); });
      this.savePrefs({ notifRead });
      this.emit('notifications');
    }
  };

  Store.Permissions = P;
  Store.Derive = D;

  window.SCCC = window.SCCC || {};
  window.SCCC.Store = Store;
})();
