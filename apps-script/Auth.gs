/**
 * Auth.gs — identity resolution.
 *
 * The Users worksheet is an authorisation registry, never an authentication
 * provider. Identity comes only from the Google session established by the
 * deployment. Anything supplied by the browser (email, role, agency, faculty)
 * is ignored.
 */

function authError_(message, code) {
  var err = new Error(message);
  err.code = code || 'UNAUTHENTICATED';
  return err;
}

function getActiveEmail_() {
  var email = '';
  try {
    email = Session.getActiveUser().getEmail() || '';
  } catch (err) {
    email = '';
  }
  return String(email).trim().toLowerCase();
}

/**
 * Resolves the authenticated session or throws.
 * Cached for the duration of one execution.
 */
var __SESSION_CACHE = null;

function getSession_(recordLogin) {
  if (__SESSION_CACHE) return __SESSION_CACHE;

  var email = getActiveEmail_();
  if (!email) {
    throw authError_(
      'Your identity could not be verified. The web app must be deployed with "Execute as: User accessing the web app" and you must be signed in to a Google account. If you are an external partner, ask PPS to verify external access before trying again.',
      'UNIDENTIFIED'
    );
  }

  var users = readObjects_('users');
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].Email || '').trim().toLowerCase() === email) { user = users[i]; break; }
  }

  if (!user) {
    throw authError_(
      'The Google account ' + email + ' is not registered in the Users worksheet. Ask the NC Office or PPS administrator to register it.',
      'NOT_REGISTERED'
    );
  }
  if (user.Status && user.Status !== 'ACTIVE') {
    throw authError_('This account is not active. Contact the administrator.', 'INACTIVE');
  }
  if (CONFIG.ROLES.indexOf(user.Role) === -1) {
    throw authError_('This account has an invalid role assignment and was denied access.', 'INVALID_ROLE');
  }
  if (user.Role === 'AGENCY_VIEWER' && !externalAccessEnabled_()) {
    throw authError_(
      'External agency access is currently disabled. PPS must verify partner identity and enable EXTERNAL_ACCESS_ENABLED in Script Properties before external accounts can sign in.',
      'EXTERNAL_DISABLED'
    );
  }

  var session = Perm.buildSession(user);
  __SESSION_CACHE = session;
  if (recordLogin !== false) touchLastLogin_(user, email);
  return session;
}

function touchLastLogin_(user, email) {
  try {
    var last = user.LastLogin ? new Date(user.LastLogin).getTime() : 0;
    if (last && (Date.now() - last) < 3600000) return;
    updateObject_('users', user.UserID, { LastLogin: nowIso_() });
  } catch (err) {
    // Never block a read because a convenience timestamp failed.
    console.warn('LastLogin update skipped: ' + err.message);
  }
}

function requireCapability_(capability) {
  var session = getSession_();
  Perm.assertCapability(session, capability);
  return session;
}

function requireSuperAdmin_() {
  return requireCapability_('settings.manage');
}

/**
 * Minimal data context required by the permission rules.
 * Kept in one place so every API handler evaluates the same relationships.
 */
function permissionContext_() {
  return {
    collaborations: readObjects_('collaborations'),
    activities: readObjects_('activities'),
    collabAssignments: readObjects_('collabAssignments'),
    activityAssignments: readObjects_('activityAssignments')
  };
}
