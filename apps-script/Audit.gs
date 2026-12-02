/**
 * Audit.gs — append-only mutation log.
 * Every authorised write records who changed what, with a truncated
 * before/after snapshot. Audit history is never rewritten.
 */

function audit_(session, action, entityType, entityId, previousValue, newValue) {
  var prev = previousValue === null || previousValue === undefined ? null : JSON.stringify(previousValue);
  var next = newValue === null || newValue === undefined ? null : JSON.stringify(newValue);
  try {
    appendObject_('auditLogs', {
      LogID: newId_('LOG'),
      Timestamp: nowIso_(),
      UserID: session ? session.userID : 'SYSTEM',
      UserEmail: session ? session.email : 'SYSTEM',
      Action: action,
      EntityType: entityType,
      EntityID: entityId,
      PreviousValue: prev ? prev.slice(0, 3000) : null,
      NewValue: next ? next.slice(0, 3000) : null
    });
  } catch (err) {
    // Never lose a completed write because the audit append failed; surface it loudly.
    console.error('AUDIT APPEND FAILED: ' + err.message + ' | action=' + action + ' entity=' + entityId);
  }
}

function fail_(err) {
  return {
    ok: false,
    error: err && err.message ? err.message : String(err),
    code: (err && err.code) || 'ERROR'
  };
}

function ok_(payload) {
  payload = payload || {};
  payload.ok = true;
  return payload;
}
