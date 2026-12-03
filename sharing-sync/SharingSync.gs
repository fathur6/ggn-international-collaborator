/**
 * Standalone, PPS-owned project. Deploy no web app or API executable.
 *
 * RETIRED for the current owner-execution design (see docs/DEPLOYMENT.md).
 * The dashboard no longer depends on per-person workbook permissions, so this
 * project should not be installed. Keep the code only as a rollback path if the
 * web app is ever redeployed in user-execution mode. Run removeSharingSync()
 * from the editor to delete its trigger.
 */
const SHARING_HEADERS = ['Email', 'Status', 'Detail', 'CheckedAt'];
const SHARING_TAB = 'SharingAccess';
const INSTITUTIONAL_EMAIL = /^[a-z0-9][a-z0-9._+%-]*@unisza\.edu\.my$/;
const LEDGER_PREFIX = 'SHARING_GRANT:';
const TARGETS_PROPERTY = 'SHARING_TARGETS';
const PERMISSION_FIELDS = 'id,type,role,emailAddress,deleted,expirationTime,permissionDetails(inherited)';

function previewSharingSync() {
  const result = runSharingSync_(true);
  console.info(JSON.stringify(result));
  return result;
}

function installSharingSync() {
  runSharingSync_(true);
  const triggers = ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === 'syncSharingAccess');
  if (triggers.length === 1) return 'Sharing sync is already installed.';
  if (triggers.length > 1) throw new Error('Remove duplicate syncSharingAccess triggers before installing.');
  ScriptApp.newTrigger('syncSharingAccess').timeBased().everyMinutes(5).create();
  return 'Sharing sync scheduled every five minutes.';
}

function syncSharingAccess() {
  return runSharingSync_(false);
}

/**
 * Deletes the automation trigger. Run this once in the PPS project to retire the
 * sync; existing Drive permissions are intentionally left untouched so PPS can
 * review them manually.
 */
function removeSharingSync() {
  const triggers = ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === 'syncSharingAccess');
  triggers.forEach(trigger => ScriptApp.deleteTrigger(trigger));
  return triggers.length + ' sharing sync trigger(s) removed.';
}

function runSharingSync_(preview) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('Sharing sync is already running.');
  try {
    return reconcileSharing_(preview);
  } finally {
    lock.releaseLock();
  }
}

function reconcileSharing_(preview) {
  const props = PropertiesService.getScriptProperties();
  const owner = normaliseSharingEmail_(Session.getEffectiveUser().getEmail());
  const sheetId = (props.getProperty('SPREADSHEET_ID') || '').trim();
  const folderId = (props.getProperty('DRIVE_FOLDER_ID') || '').trim();
  if (!INSTITUTIONAL_EMAIL.test(owner) || !sheetId) throw new Error('Use the PPS owner account and set SPREADSHEET_ID.');

  const targets = [{ id: sheetId, label: 'Sheet', role: 'writer', mimeType: 'application/vnd.google-apps.spreadsheet' }];
  if (folderId) targets.push({ id: folderId, label: 'Drive folder', role: 'reader', mimeType: 'application/vnd.google-apps.folder' });
  const bound = JSON.parse(props.getProperty(TARGETS_PROPERTY) || 'null');
  // Adding the first folder is allowed. Removing or replacing a bound target would strand its grants.
  if (bound && (bound.sheetId !== sheetId || (bound.folderId && bound.folderId !== folderId))) {
    throw new Error('Sharing targets changed. Reconcile the original grants before changing the configuration.');
  }
  targets.forEach(target => verifySharingTarget_(target, owner));

  const book = SpreadsheetApp.openById(sheetId);
  const checkedAt = new Date().toISOString();
  let eligible;
  try {
    const output = book.getSheetByName(SHARING_TAB);
    if (output && output.getLastRow() && output.getRange(1, 1, 1, SHARING_HEADERS.length).getValues()[0].join('|') !== SHARING_HEADERS.join('|')) {
      throw new Error('The SharingAccess worksheet has unexpected headers.');
    }
    eligible = eligibleSharingUsers_(book);
    if (!eligible.has(owner)) throw new Error('The workbook owner must be an active UniSZA Super Administrator.');

    const ledger = readSharingLedger_(props, targets);
    targets.forEach(target => { target.permissions = listSharingPermissions_(target.id); });
    verifyWorkbookSharing_(targets[0], eligible, ledger);

    const result = { additions: [], removals: [], preserved: [], statuses: [] };
    if (!preview) props.setProperty(TARGETS_PROPERTY, JSON.stringify({ sheetId, folderId }));
    const revokeFailed = revokeManagedSharing_(targets, ledger, eligible, props, preview, result);
    if (!preview && !revokeFailed) {
      // Recheck after offboarding so a retained manual editor cannot alter the access registry.
      targets[0].permissions = listSharingPermissions_(sheetId);
      eligible = eligibleSharingUsers_(book);
      if (!eligible.has(owner)) throw new Error('The workbook owner must be an active UniSZA Super Administrator.');
      verifyWorkbookSharing_(targets[0], eligible, []);
    }

    for (const email of eligible) {
      const issues = [];
      const additionsBefore = result.additions.length;
      if (revokeFailed) issues.push('PPS must resolve an offboarding failure before new shares can be granted.');
      for (const target of targets) {
        if (revokeFailed) break;
        const existing = target.permissions.filter(permission => permission.type === 'user' && normaliseSharingEmail_(permission.emailAddress) === email);
        if (existing.some(permission => sufficientSharingRole_(permission, target.role))) {
          result.preserved.push({ email, resource: target.label });
          continue;
        }
        if (existing.length) {
          issues.push(target.label + ' has an existing permission. PPS must review it for the required access.');
          continue;
        }
        const grant = { fileId: target.id, role: target.role, email };
        result.additions.push({ email, resource: target.label });
        if (preview) continue;
        try {
          const permission = Drive.Permissions.create(
            { type: 'user', role: target.role, emailAddress: email },
            target.id,
            { fields: 'id', supportsAllDrives: true, sendNotificationEmail: false }
          );
          if (!permission.id) throw new Error('Drive returned no permission ID.');
          grant.permissionId = permission.id;
          try {
            props.setProperty(sharingGrantKey_(grant), JSON.stringify(grant));
          } catch (error) {
            Drive.Permissions.remove(target.id, permission.id, { supportsAllDrives: true });
            throw error;
          }
        } catch (error) {
          console.error('Sharing grant failed for ' + target.label + ': ' + error.message);
          issues.push(target.label + ' sharing failed. PPS can check the automation execution log.');
        }
      }
      result.statuses.push([
        email,
        issues.length ? 'Failed' : (preview && result.additions.length > additionsBefore ? 'Pending' : 'Granted'),
        issues.join(' ') || (folderId ? 'Sheet Editor and folder Viewer access.' : 'Sheet Editor access.'),
        checkedAt
      ]);
    }
    if (!preview) {
      const failed = revokeFailed || result.statuses.some(row => row[1] === 'Failed');
      writeSharingStatus_(book, failed ? 'Failed' : 'Granted',
        failed ? 'Some permissions need PPS review.' : (folderId ? 'Sheet and designated Drive folder' : 'Sheet only. A Drive folder has yet to be configured.'),
        checkedAt, result.statuses);
    }
    return result;
  } catch (error) {
    if (!preview && error.message !== 'The SharingAccess worksheet has unexpected headers.') {
      writeSharingStatus_(book, 'Failed', 'Sharing sync stopped. PPS can check the automation execution log.', checkedAt, []);
    }
    throw error;
  }
}

function normaliseSharingEmail_(value) {
  return String(value || '').trim().toLowerCase();
}

function verifySharingTarget_(target, owner) {
  const file = Drive.Files.get(target.id, { fields: 'mimeType,trashed,ownedByMe,owners(emailAddress),capabilities(canShare)', supportsAllDrives: true });
  if (file.trashed || file.mimeType !== target.mimeType || !file.ownedByMe || !file.capabilities || !file.capabilities.canShare ||
      !(file.owners || []).some(account => normaliseSharingEmail_(account.emailAddress) === owner)) {
    throw new Error(target.label + ' must be owned by the PPS account running the automation and allow sharing.');
  }
}

function eligibleSharingUsers_(book) {
  const sheet = book.getSheetByName('Users');
  if (!sheet) throw new Error('The Users worksheet is missing.');
  const [headers, ...rows] = sheet.getDataRange().getValues();
  const [emailColumn, roleColumn, statusColumn] = ['Email', 'Role', 'Status'].map(name => {
    if (headers.filter(header => header === name).length !== 1) throw new Error('Invalid Users header: ' + name);
    return headers.indexOf(name);
  });
  const seen = new Set();
  const eligible = new Set();
  rows.forEach(row => {
    const email = normaliseSharingEmail_(row[emailColumn]);
    if (!email) return;
    if (seen.has(email)) throw new Error('Duplicate email in Users.');
    seen.add(email);
    if (row[roleColumn] === 'SUPER_ADMIN' && row[statusColumn] === 'ACTIVE' && INSTITUTIONAL_EMAIL.test(email)) eligible.add(email);
  });
  return eligible;
}

function listSharingPermissions_(id) {
  const permissions = [];
  let pageToken;
  do {
    const page = Drive.Permissions.list(id, { fields: 'nextPageToken,permissions(' + PERMISSION_FIELDS + ')', pageSize: 100, pageToken, supportsAllDrives: true });
    permissions.push(...(page.permissions || []).filter(permission => !permission.deleted));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return permissions;
}

function readSharingLedger_(props, targets) {
  return Object.entries(props.getProperties()).filter(([key]) => key.startsWith(LEDGER_PREFIX)).map(([key, value]) => {
    const grant = JSON.parse(value);
    if (!grant.permissionId || !INSTITUTIONAL_EMAIL.test(grant.email) || key !== sharingGrantKey_(grant) ||
        !targets.some(target => target.id === grant.fileId && target.role === grant.role)) {
      throw new Error('Unexpected entry in the private sharing ledger.');
    }
    return grant;
  });
}

function sharingGrantKey_(grant) {
  return LEDGER_PREFIX + grant.fileId + ':' + grant.email;
}

function isManagedPermission_(permission, grant) {
  return permission.type === 'user' && permission.id === grant.permissionId &&
    normaliseSharingEmail_(permission.emailAddress) === grant.email &&
    permission.role === grant.role && !permission.expirationTime &&
    !(permission.permissionDetails || []).some(detail => detail.inherited);
}

function verifyWorkbookSharing_(target, eligible, ledger) {
  for (const permission of target.permissions) {
    if (permission.type !== 'user') throw new Error('The workbook must use Restricted sharing with individual accounts.');
    if (permission.role === 'owner' || permission.role === 'reader' || permission.role === 'commenter') continue;
    if (permission.role === 'writer' && (eligible.has(normaliseSharingEmail_(permission.emailAddress)) ||
        ledger.some(grant => grant.fileId === target.id && isManagedPermission_(permission, grant)))) continue;
    throw new Error('A workbook editor is outside the active UniSZA Super Administrator registry. PPS must review direct sharing.');
  }
}

function sufficientSharingRole_(permission, requested) {
  if (permission.expirationTime && Date.parse(permission.expirationTime) <= Date.now()) return false;
  return permission.role === 'owner' || permission.role === 'writer' ||
    (requested === 'reader' && ['reader', 'commenter'].includes(permission.role));
}

function revokeManagedSharing_(targets, ledger, eligible, props, preview, result) {
  let failed = false;
  for (const grant of ledger) {
    const target = targets.find(entry => entry.id === grant.fileId);
    const permission = target.permissions.find(entry => isManagedPermission_(entry, grant));
    if (permission && eligible.has(grant.email)) continue;
    if (permission) {
      result.removals.push({ email: grant.email, resource: target.label });
      if (!preview) {
        try {
          Drive.Permissions.remove(target.id, permission.id, { supportsAllDrives: true });
        } catch (error) {
          console.error('Revoking access failed for ' + target.label + ': ' + error.message);
          failed = true;
          continue;
        }
      }
    }
    if (!preview) props.deleteProperty(sharingGrantKey_(grant));
  }
  return failed;
}

function writeSharingStatus_(book, status, detail, checkedAt, statuses) {
  const sheet = book.getSheetByName(SHARING_TAB) || book.insertSheet(SHARING_TAB);
  const rows = [SHARING_HEADERS, ['', status, detail, checkedAt], ...statuses];
  const needed = Math.max(rows.length, sheet.getLastRow());
  if (needed > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), needed - sheet.getMaxRows());
  while (rows.length < needed) rows.push(['', '', '', '']);
  sheet.getRange(1, 1, needed, SHARING_HEADERS.length).setValues(rows);
  SpreadsheetApp.flush();
}
