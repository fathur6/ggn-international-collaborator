/**
 * ExternalAuth.gs — sign-in for accounts outside the owner's Workspace domain.
 *
 * Owner execution lets the platform disclose the viewer's Google identity only
 * for accounts inside the owner's domain. Everyone else arrives anonymous, so a
 * partner proves identity with either:
 *   A. a six-digit code sent to the address registered in the Users worksheet, or
 *   B. an invitation code issued by PPS from the dashboard.
 *
 * Both paths end in a random bearer token. Rules that keep this safe:
 *  - only an ACTIVE account with a permitted role can sign in;
 *  - codes and invitations are single use, hashed at rest and short lived;
 *  - a token never carries a role: the registry is re-read on every request, so
 *    deactivating an account revokes access immediately;
 *  - AUTH_EPOCH invalidates every issued token at once.
 */

var SIGN_IN = {
  CODE_TTL_MS: 10 * 60 * 1000,
  CODE_MAX_ATTEMPTS: 5,
  CODES_PER_HOUR: 5,
  TOKEN_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  INVITE_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  // Policy: people whose scope is bounded by faculty, assignment or agency may
  // confirm an address outside the UniSZA domain. A super administrator may not:
  // that would make a mailbox an institutional administrator credential, so PPS
  // super administrators stay on Google sign-in.
  DEFAULT_ROLES: 'AGENCY_VIEWER,FACULTY_ADMIN,PIC',
  CODE_PREFIX: 'SIGNIN_CODE:',
  TOKEN_PREFIX: 'SIGNIN_TOKEN:',
  RATE_PREFIX: 'SIGNIN_RATE:',
  INVITE_PREFIX: 'SIGNIN_INVITE:'
};

/* ------------------------------------------------------------------ helpers */

function readJsonProp_(key) {
  var raw = getProp_(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (err) { return null; }
}

function deleteProp_(key) {
  PropertiesService.getScriptProperties().deleteProperty(key);
}

function normaliseSignInEmail_(value) {
  return String(value === null || value === undefined ? '' : value).trim().toLowerCase();
}

function signInRoles_() {
  return String(getProp_('EXTERNAL_SIGNIN_ROLES') || SIGN_IN.DEFAULT_ROLES)
    .split(',')
    .map(function (role) { return String(role || '').trim().toUpperCase(); })
    .filter(function (role) { return !!role; });
}

function signInDomains_() {
  return String(getProp_('EXTERNAL_EMAIL_DOMAINS') || '')
    .split(',')
    .map(function (domain) { return String(domain || '').trim().toLowerCase().replace(/^@/, ''); })
    .filter(function (domain) { return !!domain; });
}

function signInSalt_() {
  var salt = getProp_('AUTH_CODE_SALT');
  if (!salt) {
    salt = Utilities.getUuid();
    setProp_('AUTH_CODE_SALT', salt);
  }
  return salt;
}

function signInHash_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value) + '|' + signInSalt_())
    .map(function (byte) { return ('0' + (byte & 0xFF).toString(16)).slice(-2); })
    .join('');
}

/**
 * The single gate for external identity, with the reason kept separate so an
 * administrator-facing caller (invitation issuance) can say exactly what to fix.
 * The public sign-in endpoint still collapses every reason into one response.
 */
function signInBlocker_(email) {
  if (!email) return { code: 'EMAIL_REQUIRED', message: 'An email address is required.' };

  var users = readObjects_('users');
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].Email || '').trim().toLowerCase() === email) { user = users[i]; break; }
  }
  if (!user) {
    return { code: 'NOT_REGISTERED', message: email + ' is not in the Users registry.' };
  }
  if (user.Status && user.Status !== 'ACTIVE') {
    return { code: 'INACTIVE', message: 'That account is ' + user.Status + '. Set its status to Active first.' };
  }

  var role = String(user.Role || '').toUpperCase();
  var allowed = signInRoles_();
  if (allowed.indexOf(role) === -1) {
    return {
      code: 'ROLE_NOT_PERMITTED',
      message: 'Role ' + (role || '(none)') + ' cannot use partner sign-in. Allowed roles: ' + allowed.join(', ') +
        '. Change this account to External agency, or add the role to EXTERNAL_SIGNIN_ROLES.'
    };
  }

  if (role === 'AGENCY_VIEWER' && !externalAccessEnabled_()) {
    return {
      code: 'EXTERNAL_ACCESS_DISABLED',
      message: 'External access is switched off. Set EXTERNAL_ACCESS_ENABLED to true (lowercase) in Script Properties.'
    };
  }

  var domains = signInDomains_();
  if (domains.length) {
    var matched = domains.some(function (domain) {
      return email.length > domain.length + 1 && email.slice(-(domain.length + 1)) === '@' + domain;
    });
    if (!matched) {
      return {
        code: 'DOMAIN_NOT_PERMITTED',
        message: 'This address is outside the allowed partner domains (' + domains.join(', ') +
          '). Update EXTERNAL_EMAIL_DOMAINS or clear it.'
      };
    }
  }

  return null;
}

function signInUser_(email) {
  if (!email) return null;
  if (signInBlocker_(email)) return null;
  var users = readObjects_('users');
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].Email || '').trim().toLowerCase() === email) return users[i];
  }
  return null;
}

function signInRateLimit_(email) {
  var key = SIGN_IN.RATE_PREFIX + email;
  var now = Date.now();
  var record = readJsonProp_(key);
  if (!record || !record.s || (now - record.s) > 3600000) record = { s: now, n: 0 };
  record.n = Number(record.n || 0) + 1;
  setProp_(key, JSON.stringify(record));
  if (record.n > SIGN_IN.CODES_PER_HOUR) {
    throw authError_('Too many sign-in codes were requested for this address. Try again in an hour.', 'SIGNIN_RATE_LIMITED');
  }
}

function sendSignInCode_(user, code) {
  var minutes = Math.round(SIGN_IN.CODE_TTL_MS / 60000);
  MailApp.sendEmail({
    to: user.Email,
    name: CONFIG.SYSTEM_NAME,
    subject: CONFIG.SYSTEM_SHORT + ' sign-in code',
    body: 'Hello ' + (user.FullName || 'there') + ',\n\n' +
      'Your ' + CONFIG.SYSTEM_SHORT + ' sign-in code is ' + code + '.\n' +
      'It expires in ' + minutes + ' minutes and can be used once.\n\n' +
      'If you did not request this code, ignore this email and tell the PPS office.\n'
  });
}

function mintSignInToken_(email) {
  pruneSignInTokens_();
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  setProp_(SIGN_IN.TOKEN_PREFIX + token, JSON.stringify({
    e: email,
    x: Date.now() + SIGN_IN.TOKEN_TTL_MS,
    v: String(getProp_('AUTH_EPOCH') || '0')
  }));
  return token;
}

/** Keeps the property store from accumulating expired tokens. */
function pruneSignInTokens_() {
  var all = PropertiesService.getScriptProperties().getProperties();
  var now = Date.now();
  Object.keys(all).forEach(function (key) {
    if (key.indexOf(SIGN_IN.TOKEN_PREFIX) !== 0) return;
    var record = null;
    try { record = JSON.parse(all[key]); } catch (err) { record = null; }
    if (!record || !record.x || record.x < now) deleteProp_(key);
  });
}

/**
 * Resolves a bearer token to a live session. Called by getSession_() when the
 * platform cannot name the viewer, and only from there.
 */
function resolveExternalToken_(token) {
  var value = String(token || '');
  if (!/^[a-f0-9]{32,64}$/.test(value)) return null;

  var key = SIGN_IN.TOKEN_PREFIX + value;
  var record = readJsonProp_(key);
  if (!record) return null;
  if (!record.x || record.x < Date.now()) { deleteProp_(key); return null; }
  if (String(record.v) !== String(getProp_('AUTH_EPOCH') || '0')) return null;

  var user = signInUser_(normaliseSignInEmail_(record.e));
  if (!user) return null;
  var session = Perm.buildSession(user);
  session.authMethod = 'token';
  return { session: session, user: user };
}

/* ---------------------------------------------------------------------- API */

/**
 * Operator helper: proves the deployment can send mail.
 *
 * Apps Script only asks for consent for the services the executed function
 * actually reaches, so running a function like doGet never prompts for the mail
 * scope. This one sends a single message to the effective account and returns
 * the address, which makes it the reliable way to approve script.send_mail for
 * the first time. It is not part of the browser API allowlist and only ever
 * mails the account running it.
 */
function sendTestEmail() {
  var to = '';
  try { to = String(Session.getEffectiveUser().getEmail() || '').trim(); } catch (err) { to = ''; }
  if (!to) throw new Error('The effective account is unavailable.');
  MailApp.sendEmail({
    to: to,
    name: CONFIG.SYSTEM_NAME,
    subject: CONFIG.SYSTEM_SHORT + ' mail delivery test',
    body: 'Mail delivery from ' + CONFIG.SYSTEM_NAME + ' works.\n\nThis message was sent because someone ran sendTestEmail in the Apps Script editor. You can delete it.'
  });
  return { ok: true, to: to };
}

/**
 * Sends a sign-in code when the address is registered and eligible. The response
 * is deliberately identical either way so the endpoint cannot be used to test
 * which partners are registered.
 */
function apiSignInStart(input) {
  try {
    var email = assertEmail_(input && input.email, 'Email');
    signInRateLimit_(email);

    var user = signInUser_(email);
    if (user) {
      var key = SIGN_IN.CODE_PREFIX + email;
      var code = String(Math.floor(100000 + Math.random() * 900000));
      setProp_(key, JSON.stringify({
        h: signInHash_(email + '|' + code),
        x: Date.now() + SIGN_IN.CODE_TTL_MS,
        a: 0
      }));
      try {
        sendSignInCode_(user, code);
      } catch (mailError) {
        // Never leave a usable code behind when it could not be delivered.
        deleteProp_(key);
        throw mailError;
      }
      audit_({ userID: email, email: email }, 'AUTH_CODE_SENT', 'USER', email, null, null);
    }
    return ok_({ sent: true });
  } catch (err) {
    // A missing script.send_mail authorisation is an operator problem, not
    // something a partner can act on; say so plainly instead of echoing Google's
    // permission dump.
    if (/MailApp|script\.send_mail/i.test(String(err && err.message || err))) {
      return fail_(authError_(
        'Email delivery is not authorised yet. PPS must approve the "send email" permission for this script in the Apps Script editor.',
        'MAIL_NOT_AUTHORISED'
      ));
    }
    return fail_(err);
  }
}

/** Exchanges a six-digit code for a bearer token. */
function apiSignInVerify(input) {
  try {
    var email = assertEmail_(input && input.email, 'Email');
    var code = String((input && input.code) || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)) throw authError_('Enter the six-digit code from the email.', 'SIGNIN_INVALID_CODE');

    var key = SIGN_IN.CODE_PREFIX + email;
    var record = readJsonProp_(key);
    if (!record || !record.x || record.x < Date.now()) {
      deleteProp_(key);
      throw authError_('That code has expired. Request a new one.', 'SIGNIN_EXPIRED');
    }

    record.a = Number(record.a || 0) + 1;
    if (record.a > SIGN_IN.CODE_MAX_ATTEMPTS) {
      deleteProp_(key);
      throw authError_('Too many attempts for this code. Request a new one.', 'SIGNIN_TOO_MANY_ATTEMPTS');
    }

    if (record.h !== signInHash_(email + '|' + code)) {
      setProp_(key, JSON.stringify(record));
      throw authError_('That code is not correct.', 'SIGNIN_INVALID_CODE');
    }
    deleteProp_(key);

    var user = signInUser_(email);
    if (!user) throw authError_('That address is not registered for this workspace.', 'NOT_REGISTERED');

    var token = mintSignInToken_(email);
    audit_({ userID: email, email: email }, 'AUTH_SIGNIN', 'USER', email, null, { method: 'EMAIL_CODE' });
    return ok_({ token: token, session: Perm.buildSession(user) });
  } catch (err) {
    return fail_(err);
  }
}

/** Issues a single-use invitation code for one external account. */
function apiIssueInviteCode(input) {
  try {
    var session = requireCapability_('user.manage');
    var email = assertEmail_(input && (input.Email || input.UserID), 'Email');
    var blocker = signInBlocker_(email);
    if (blocker) throw authError_(blocker.message, blocker.code);
    var user = signInUser_(email);

    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var raw = '';
    for (var i = 0; i < 8; i++) raw += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    var code = raw.slice(0, 4) + '-' + raw.slice(4);

    deleteInvitesFor_(email);
    setProp_(SIGN_IN.INVITE_PREFIX + signInHash_(code), JSON.stringify({
      e: email,
      x: Date.now() + SIGN_IN.INVITE_TTL_MS,
      by: session.userID
    }));
    audit_(session, 'AUTH_INVITE_ISSUED', 'USER', email, null, null);
    return ok_({ code: code, email: email, expiresAt: new Date(Date.now() + SIGN_IN.INVITE_TTL_MS).toISOString() });
  } catch (err) {
    return fail_(err);
  }
}

/** Redeems an invitation code. The account, not the code, defines the scope. */
function apiRedeemInviteCode(input) {
  try {
    var code = String((input && input.code) || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw authError_('Enter the invitation code shown by PPS.', 'SIGNIN_INVALID_CODE');

    var key = SIGN_IN.INVITE_PREFIX + signInHash_(code);
    var record = readJsonProp_(key);
    if (!record || !record.x || record.x < Date.now()) {
      deleteProp_(key);
      throw authError_('That invitation code has expired or was already used. Ask PPS for a new one.', 'SIGNIN_EXPIRED');
    }

    var email = normaliseSignInEmail_(record.e);
    var user = signInUser_(email);
    if (!user) {
      deleteProp_(key);
      throw authError_('That account is no longer eligible. Ask PPS to review it.', 'NOT_REGISTERED');
    }

    deleteProp_(key);
    var token = mintSignInToken_(email);
    audit_({ userID: email, email: email }, 'AUTH_SIGNIN', 'USER', email, null, { method: 'INVITE_CODE' });
    return ok_({ token: token, session: Perm.buildSession(user) });
  } catch (err) {
    return fail_(err);
  }
}

function apiSignOut(input) {
  try {
    var token = String((input && input.token) || '');
    if (token) deleteProp_(SIGN_IN.TOKEN_PREFIX + token);
    return ok_({ signedOut: true });
  } catch (err) {
    return fail_(err);
  }
}

function deleteInvitesFor_(email) {
  var all = PropertiesService.getScriptProperties().getProperties();
  Object.keys(all).forEach(function (key) {
    if (key.indexOf(SIGN_IN.INVITE_PREFIX) !== 0) return;
    var record = readJsonProp_(key);
    if (record && normaliseSignInEmail_(record.e) === email) deleteProp_(key);
  });
}

/* ---------------------------------------------------------------- dispatcher */

/**
 * The only endpoint the browser calls. The map is also the allowlist, so script
 * functions that are not part of the browser API (setup, diagnostics, migrations)
 * stay out of reach of a hand-written google.script.run call from the console.
 */
function apiEndpoints_() {
  // typeof guards keep one missing function from taking the whole API down.
  return {
    apiBootstrap: typeof apiBootstrap === 'function' ? apiBootstrap : null,
    apiGetRevision: typeof apiGetRevision === 'function' ? apiGetRevision : null,
    apiWhoAmI: typeof apiWhoAmI === 'function' ? apiWhoAmI : null,
    apiIdentityDiagnostic: typeof apiIdentityDiagnostic === 'function' ? apiIdentityDiagnostic : null,
    apiSignInStart: typeof apiSignInStart === 'function' ? apiSignInStart : null,
    apiSignInVerify: typeof apiSignInVerify === 'function' ? apiSignInVerify : null,
    apiSignOut: typeof apiSignOut === 'function' ? apiSignOut : null,
    apiIssueInviteCode: typeof apiIssueInviteCode === 'function' ? apiIssueInviteCode : null,
    apiRedeemInviteCode: typeof apiRedeemInviteCode === 'function' ? apiRedeemInviteCode : null,
    apiSaveAgency: typeof apiSaveAgency === 'function' ? apiSaveAgency : null,
    apiArchiveAgency: typeof apiArchiveAgency === 'function' ? apiArchiveAgency : null,
    apiSaveCollaboration: typeof apiSaveCollaboration === 'function' ? apiSaveCollaboration : null,
    apiProposalTargets: typeof apiProposalTargets === 'function' ? apiProposalTargets : null,
    apiSaveActivity: typeof apiSaveActivity === 'function' ? apiSaveActivity : null,
    apiDeleteActivity: typeof apiDeleteActivity === 'function' ? apiDeleteActivity : null,
    apiSaveMilestone: typeof apiSaveMilestone === 'function' ? apiSaveMilestone : null,
    apiDeleteMilestone: typeof apiDeleteMilestone === 'function' ? apiDeleteMilestone : null,
    apiSaveDocument: typeof apiSaveDocument === 'function' ? apiSaveDocument : null,
    apiSubmitReport: typeof apiSubmitReport === 'function' ? apiSubmitReport : null,
    apiSetReportVisibility: typeof apiSetReportVisibility === 'function' ? apiSetReportVisibility : null,
    apiSaveUser: typeof apiSaveUser === 'function' ? apiSaveUser : null,
    apiDeleteUser: typeof apiDeleteUser === 'function' ? apiDeleteUser : null,
    apiSaveFaculty: typeof apiSaveFaculty === 'function' ? apiSaveFaculty : null,
    apiSaveSettings: typeof apiSaveSettings === 'function' ? apiSaveSettings : null,
    apiReclassifyAgencies: typeof apiReclassifyAgencies === 'function' ? apiReclassifyAgencies : null,
    apiSetExternalAccess: typeof apiSetExternalAccess === 'function' ? apiSetExternalAccess : null,
    apiGetAnalytics: typeof apiGetAnalytics === 'function' ? apiGetAnalytics : null
  };
}

function apiCall(fnName, payload, token) {
  try {
    var name = String(fnName || '');
    var endpoints = apiEndpoints_();
    if (!Object.prototype.hasOwnProperty.call(endpoints, name)) {
      throw authError_('Unknown endpoint.', 'UNKNOWN_ENDPOINT');
    }
    var fn = endpoints[name];
    if (typeof fn !== 'function') throw authError_('Unknown endpoint.', 'UNKNOWN_ENDPOINT');

    __REQUEST_TOKEN = token ? String(token) : null;
    __EXTERNAL_SESSION = null;
    __SESSION_CACHE = null;
    return fn(payload);
  } catch (err) {
    return fail_(err);
  }
}
