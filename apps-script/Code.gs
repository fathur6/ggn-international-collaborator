/**
 * Code.gs — web app entry point and bootstrap API.
 *
 * Deployment requirements (see README):
 *   Execute as     : the PPS owner account (owner execution)
 *   Who has access : Anyone with a Google account, or the UniSZA domain only
 *
 * Owner execution keeps the workbook private: viewers never need Drive
 * permission, and the Users registry plus Perm.projectData() decide what each
 * person may see. Identity still comes from the viewer's Google session.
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

function include_(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Full authorised snapshot. Authorisation is applied here, before any record
 * leaves the server; the browser never receives rows outside the session scope.
 */
function apiBootstrap() {
  try {
    var session = getSession_();
    var tables = readAllTables_();
    var data = Perm.projectData(session, tables);

    return {
      session: session,
      data: data,
      revision: getRevision_(),
      signInRoles: signInRoles_(),
      updatedAt: nowIso_(),
      serverTime: nowIso_(),
      source: 'live',
      demoOverlay: false,
      externalAccessEnabled: externalAccessEnabled_()
    };
  } catch (err) {
    return fail_(err);
  }
}

/**
 * Lightweight polling endpoint: one small Settings read, no full dataset.
 */
function apiGetRevision() {
  try {
    getSession_(false);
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
      var current = getSettings_();
      var updates = {};
      keys.forEach(function (key) {
        var value = payload[key];
        if (numericKeys.indexOf(key) === -1) {
          updates[key] = assertText_(value, key, 200);
          return;
        }
        var n = Number(value);
        if (value === null || value === '' || typeof value === 'boolean' || !isFinite(n)) {
          throw new Error('Setting ' + key + ' must be a finite number.');
        }
        updates[key] = Math.round(n * 100) / 100;
      });

      if (weights.some(function (key) { return keys.indexOf(key) !== -1; })) {
        var merged = Object.assign({}, current, updates);
        var total = weights.reduce(function (acc, key) {
          var weight = Number(merged[key]);
          if (!isFinite(weight) || weight < 0 || weight > 100) {
            throw new Error('Setting ' + key + ' must be between 0 and 100.');
          }
          return acc + weight;
        }, 0);
        if (Math.abs(total - 100) > 0.001) throw new Error('Health weights must total 100 (currently ' + total + ').');
      }

      keys.forEach(function (key) {
        var changes = { SettingValue: updates[key], UpdatedBy: session.userID, UpdatedAt: nowIso_() };
        if (getObjectById_('settings', key)) {
          updateObject_('settings', key, changes);
        } else {
          changes.SettingKey = key;
          changes.Description = 'Configured from the dashboard';
          appendObject_('settings', changes);
        }
      });

      audit_(session, 'SETTINGS_UPDATE', 'SETTINGS', 'GLOBAL', null, updates);
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ settings: getSettings_(), revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
