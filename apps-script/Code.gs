/**
 * Code.gs — web app entry point and bootstrap API.
 *
 * Deployment requirements (see README):
 *   Execute as  : User accessing the web app   ← required for identity
 *   Who has access: Anyone with a Google account (external access is gated by
 *                   the EXTERNAL_ACCESS_ENABLED script property)
 */

function doGet(e) {
  // Note: do not call setXFrameOptionsMode here. The enum only exposes ALLOWALL
  // and DEFAULT (same-origin is already the default); passing SAMEORIGIN throws
  // "Argument cannot be null: mode".
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(CONFIG.SYSTEM_SHORT + ' · ' + CONFIG.SYSTEM_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Full authorised snapshot. Authorisation is applied here, before any record
 * leaves the server; the browser never receives rows outside the session scope.
 */
function apiBootstrap() {
  var session = getSession_();
  var tables = readAllTables_();
  var data = Perm.projectData(session, tables);

  return {
    session: session,
    data: data,
    revision: getRevision_(),
    updatedAt: nowIso_(),
    serverTime: nowIso_(),
    source: 'live',
    demoOverlay: false,
    externalAccessEnabled: externalAccessEnabled_()
  };
}

/**
 * Lightweight polling endpoint: one small Settings read, no full dataset.
 */
function apiGetRevision() {
  try {
    return { ok: true, revision: getRevision_(), updatedAt: nowIso_() };
  } catch (err) {
    return fail_(err);
  }
}

function apiWhoAmI() {
  try {
    var session = getSession_();
    return ok_({ session: session, externalAccessEnabled: externalAccessEnabled_() });
  } catch (err) {
    return fail_(err);
  }
}

function apiSaveSettings(patch) {
  try {
    var session = requireCapability_('settings.manage');
    var allowed = Object.keys(CONFIG.DEFAULT_SETTINGS);
    var payload = patch || {};
    var keys = Object.keys(payload).filter(function (k) { return allowed.indexOf(k) !== -1; });
    if (!keys.length) throw new Error('No recognised settings were supplied.');

    var numericKeys = keys.filter(function (k) { return ['SystemName', 'SystemShortName'].indexOf(k) === -1; });
    var weights = ['HealthWeightCompletion', 'HealthWeightOverdue', 'HealthWeightReporting', 'HealthWeightValidity', 'HealthWeightActivities'];

    return withLock_(function () {
      var sheet = getSheet_('settings', true);
      var values = sheet.getDataRange().getValues();
      var rowIndex = {};
      for (var i = 1; i < values.length; i++) {
        var key = String(values[i][0] || '').trim();
        if (key) rowIndex[key] = i + 1;
      }

      var numericValues = {};
      numericKeys.forEach(function (k) {
        var n = Number(payload[k]);
        if (isNaN(n)) throw new Error('Setting ' + k + ' must be a number.');
        numericValues[k] = Math.round(n * 100) / 100;
      });

      var weightsInPayload = weights.filter(function (k) { return numericKeys.indexOf(k) !== -1; });
      if (weightsInPayload.length === weights.length) {
        var total = weights.reduce(function (acc, k) { return acc + numericValues[k]; }, 0);
        if (Math.abs(total - 100) > 0.01) throw new Error('Health weights must total 100 (currently ' + total + ').');
      }

      keys.forEach(function (k) {
        var value = ['SystemName', 'SystemShortName'].indexOf(k) !== -1 ? String(payload[k]) : numericValues[k];
        if (rowIndex[k]) {
          sheet.getRange(rowIndex[k], 2).setValue(value);
          sheet.getRange(rowIndex[k], 4).setValue(session.userID);
          sheet.getRange(rowIndex[k], 5).setValue(nowIso_());
        } else {
          sheet.appendRow([k, value, 'Configured from the dashboard', session.userID, nowIso_()]);
        }
      });

      invalidate_('settings');
      audit_(session, 'SETTINGS_UPDATE', 'SETTINGS', 'GLOBAL', null, numericKeys.reduce(function (acc, k) { acc[k] = payload[k]; return acc; }, {}));
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ settings: getSettings_(), revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
