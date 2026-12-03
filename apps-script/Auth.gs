/**
 * Auth.gs — identity resolution.
 *
 * The Users worksheet is an authorisation registry, never an authentication
 * provider. Identity comes only from the Google session established by the
 * deployment. Anything supplied by the browser (email, role, agency, faculty)
 * is ignored.
 *
 * Execution modes
 *  - Owner execution (current, recommended): the web app runs as the PPS
 *    account, so the workbook is never shared person by person. Viewers need no
 *    Drive permission; the Users registry is the only access gate.
 *  - User execution (legacy): every viewer must also hold Drive permission on
 *    the workbook, which exposes the whole sheet to anyone who can edit it.
 *
 * In owner execution the viewer's email is still resolved from the Google
 * session. Apps Script returns it for accounts inside the owner's Workspace
 * domain and an empty string for everyone else, so a blank identity is denied
 * rather than defaulted to the owner.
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
 * The deployment owner's account, when configured. It runs the app and owns the
 * workbook, so it must never be usable as a dashboard viewer: otherwise a
 * deployment that fails to disclose the viewer would silently grant the owner's
 * full access to whoever is looking at the screen.
 */
function ownerViewerEmail_() {
  return String(getProp_('OWNER_VIEWER_EMAIL') || '').trim().toLowerCase();
}

/**
 * What the runtime can see about the caller. Kept in one place so session
 * resolution, diagnostics and tests agree.
 */
function viewerIdentity_() {
  var active = '';
  var effective = '';
  try { active = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (err) { active = ''; }
  try { effective = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (err) { effective = ''; }
  return {
    email: active,
    effectiveEmail: effective,
    sameAccountAsEffective: !!active && active === effective
  };
}

var __SESSION_CACHE = null;

/**
 * Bearer-token context for this execution. apiCall() sets these before it
 * dispatches, so an anonymous external partner can still resolve a session.
 */
var __REQUEST_TOKEN = null;
var __EXTERNAL_SESSION = null;

/**
 * Session for a browser that the platform cannot identify. Returns null when the
 * token is missing, expired, revoked or no longer backed by an eligible account.
 */
function externalSession_() {
  if (__EXTERNAL_SESSION) return __EXTERNAL_SESSION;
  if (!__REQUEST_TOKEN) return null;
  __EXTERNAL_SESSION = resolveExternalToken_(__REQUEST_TOKEN);
  return __EXTERNAL_SESSION;
}

/**
 * Resolves the authenticated session or throws.
 * Cached for the duration of one execution.
 *
 * allowOwnerViewer is reserved for in-editor setup, where the effective account
 * is legitimately the owner. Every web-app entry point must leave it unset.
 */
function getSession_(recordLogin, allowOwnerViewer) {
  if (__SESSION_CACHE) return __SESSION_CACHE;

  var identity = viewerIdentity_();
  var email = identity.email;

  if (email) {
    var ownerEmail = ownerViewerEmail_();
    if (!allowOwnerViewer && ownerEmail && email === ownerEmail) {
      throw authError_(
        'This is the account that owns the deployment. Sign in with your own account to use the dashboard.',
        'OWNER_ACCOUNT'
      );
    }
  } else {
    // External partners are anonymous to the platform; their signed-in email is
    // proven by the token issued through ExternalAuth.gs.
    var external = externalSession_();
    if (external) {
      __SESSION_CACHE = external.session;
      if (recordLogin !== false) touchLastLogin_(external.user, external.session.email);
      return __SESSION_CACHE;
    }
    throw authError_(
      'The dashboard could not verify your Google account. Sign in with your UniSZA Google account, or use the partner sign-in option if PPS registered you with an external address.',
      'IDENTITY_UNAVAILABLE'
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

/**
 * One-time owner guard bootstrap.
 *
 * Records the account that runs the deployment so it can never be used as a
 * dashboard viewer. It only writes when the setting is absent, it derives the
 * value from the effective account instead of trusting a caller argument, and
 * it grants nothing — so the worst a stray call can do is record the wrong
 * account, which an administrator corrects in Script Properties.
 */
function bootstrapOwnerGuard_() {
  var existing = ownerViewerEmail_();
  if (existing) return { ok: true, alreadyConfigured: true };
  var effective = '';
  try { effective = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (err) { effective = ''; }
  if (!effective) throw new Error('The effective account is unavailable; set OWNER_VIEWER_EMAIL manually.');
  setProp_('OWNER_VIEWER_EMAIL', effective);
  return { ok: true, ownerEmail: effective };
}

/**
 * Public, read-only diagnostic for deployment troubleshooting.
 * Returns only what the runtime can see about the caller, never the effective
 * (owner) address, so it cannot be used to enumerate accounts.
 */
function apiIdentityDiagnostic() {
  try {
    var identity = viewerIdentity_();
    var ownerEmail = ownerViewerEmail_();
    return ok_({
      identityAvailable: !!identity.email,
      email: identity.email || '',
      sameAccountAsEffective: identity.sameAccountAsEffective,
      ownerGuardConfigured: !!ownerEmail,
      ownerAccountRefused: !!ownerEmail && identity.email === ownerEmail
    });
  } catch (err) {
    return fail_(err);
  }
}
