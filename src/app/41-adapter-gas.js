/* ==========================================================================
   41 — Google Apps Script adapter
   Thin promise wrapper over google.script.run. Identity is resolved on the
   server from the authenticated Google session; the browser never sends its
   own role, faculty or agency as proof of access.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;

  function hasRunner() {
    return typeof google !== 'undefined' && google.script && google.script.run;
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
        reject(Object.assign(new Error('The server did not respond in time. Check your connection and retry.'), { code: 'TIMEOUT' }));
      }, 45000);

      const runner = google.script.run
        .withSuccessHandler(function (result) {
          if (settled) return;
          settled = true; clearTimeout(timer);
          if (result && result.ok === false) {
            reject(Object.assign(new Error(result.error || 'Request rejected by the server.'), { code: result.code }));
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
        runner[fnName](payload);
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
  Gas.setDemoOverlay = function () { return Promise.resolve({ demoOverlay: false }); };

  Gas.reset = function () {
    return Promise.reject(new Error('Demonstration data reset is disabled for the live database. Use the spreadsheet revision history instead.'));
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.gasAdapter = Gas;
  window.SCCC.U = U;
})();
