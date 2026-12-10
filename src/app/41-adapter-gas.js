/* ==========================================================================
   41 — Google Apps Script adapter
   Thin promise wrapper over google.script.run. Identity is resolved on the
   server from the authenticated Google session, or from a partner token issued
   by ExternalAuth.gs. The browser never sends its own role, faculty or agency
   as proof of access, and every request goes through the allowlisted dispatcher.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const T = window.SCCC.T;
  const TOKEN_KEY = 'sccc.auth.token.v1';

  function hasRunner() {
    return typeof google !== 'undefined' && google.script && google.script.run;
  }

  function readToken() {
    try { return window.localStorage.getItem(TOKEN_KEY) || null; } catch (err) { return null; }
  }

  function writeToken(value) {
    try {
      if (value) window.localStorage.setItem(TOKEN_KEY, String(value));
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch (err) { /* Private browsing can block storage; the session simply ends. */ }
  }

  function call(fnName, payload) {
    return new Promise(function (resolve, reject) {
      if (!hasRunner()) {
        reject(new Error('Google Apps Script runner is not available. Open the dashboard from its deployed web app URL.'));
        return;
      }
      let settled = false;
      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error('The server did not respond in time. Check your connection and retry.'));
      }, 45000);

      const runner = google.script.run
        .withSuccessHandler(function (result) {
          if (settled) return;
          settled = true; clearTimeout(timer);
          if (result && result.ok === false) {
            const err = new Error(T.server(result.code, result.error || 'Request rejected by the server.'));
            err.code = result.code || null;
            // A token the server no longer accepts must never be reused.
            if (err.code === 'IDENTITY_UNAVAILABLE' || err.code === 'NOT_REGISTERED') writeToken(null);
            reject(err);
            return;
          }
          resolve(result);
        })
        .withFailureHandler(function (err) {
          if (settled) return;
          settled = true; clearTimeout(timer);
          reject(new Error(err && err.message ? err.message : 'Server error.'));
        });

      try {
        runner.apiCall(fnName, payload === undefined ? null : payload, readToken());
      } catch (err) {
        settled = true; clearTimeout(timer);
        reject(err);
      }
    });
  }

  const Gas = {};

  Gas.kind = 'live';
  Gas.available = hasRunner;

  Gas.bootstrap = function () { return call('apiBootstrap'); };
  Gas.revision = function () { return call('apiGetRevision'); };

  Gas.saveAgency = function (session, record) { return call('apiSaveAgency', record); };
  Gas.archiveAgency = function (session, id) { return call('apiArchiveAgency', id); };
  Gas.saveCollaboration = function (session, record) { return call('apiSaveCollaboration', record); };
  Gas.proposalTargets = function (session, agencyID) { return call('apiProposalTargets', agencyID); };
  Gas.saveActivity = function (session, record) { return call('apiSaveActivity', record); };
  Gas.saveMilestone = function (session, record) { return call('apiSaveMilestone', record); };
  Gas.deleteMilestone = function (session, id) { return call('apiDeleteMilestone', id); };
  Gas.deleteActivity = function (session, id) { return call('apiDeleteActivity', id); };
  Gas.saveDocument = function (session, record) { return call('apiSaveDocument', record); };
  Gas.submitReport = function (session, payload) { return call('apiSubmitReport', payload); };
  Gas.saveUser = function (session, record) { return call('apiSaveUser', record); };
  Gas.deleteUser = function (session, id) { return call('apiDeleteUser', id); };
  Gas.saveFaculty = function (session, record) { return call('apiSaveFaculty', record); };
  Gas.saveSettings = function (session, patch) { return call('apiSaveSettings', patch); };
  Gas.reclassifyAgencies = function () { return call('apiReclassifyAgencies'); };

  /* ------------------------------------------------------- partner sign-in */
  Gas.hasToken = function () { return !!readToken(); };

  Gas.signInStart = function (email) { return call('apiSignInStart', { email: email }); };

  Gas.signInVerify = function (email, code) {
    return call('apiSignInVerify', { email: email, code: code }).then(function (result) {
      if (result && result.token) writeToken(result.token);
      return result;
    });
  };

  Gas.redeemInvite = function (code) {
    return call('apiRedeemInviteCode', { code: code }).then(function (result) {
      if (result && result.token) writeToken(result.token);
      return result;
    });
  };

  Gas.issueInvite = function (userID) { return call('apiIssueInviteCode', { UserID: userID }); };

  Gas.signOut = function () {
    const token = readToken();
    writeToken(null);
    if (!token) return Promise.resolve({ ok: true, signedOut: true });
    return call('apiSignOut', { token: token }).catch(function () { return { ok: true, signedOut: true }; });
  };

  Gas.setDemoOverlay = function () { return Promise.resolve({ demoOverlay: false }); };

  Gas.reset = function () {
    return Promise.reject(new Error('Demonstration data reset is disabled for the live database. Use the spreadsheet revision history instead.'));
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.gasAdapter = Gas;
  window.SCCC.U = U;
})();
