/**
 * Users.gs — authorisation registry administration.
 * Registering an email never authenticates anybody: identity is always the
 * verified Google session resolved in Auth.gs.
 */

function apiSaveUser(input) {
  try {
    var session = requireCapability_('user.manage');
    var payload = input || {};
    var users = readObjects_('users');
    var existing = payload.UserID ? getObjectById_('users', payload.UserID) : null;
    if (payload.UserID && !existing) throw new Error('User not found.');

    var email = assertEmail_(payload.Email, 'Email');
    if (existing && String(existing.Email || '').toLowerCase() !== email) {
      throw new Error('Email is the user ID and cannot be changed. Deactivate this account and register a new one instead.');
    }
    assertUniqueEmail_(email, users, existing ? existing.UserID : null);

    var role = assertEnum_(payload.Role, CONFIG.ROLES, 'Role');
    var status = payload.Status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    var facultyID = optionalText_(payload.FacultyID, 80);
    var agencyID = optionalText_(payload.AgencyID, 80);

    if (role === 'FACULTY_ADMIN' && !facultyID) throw new Error('Faculty administrators require a faculty.');
    if (role === 'AGENCY_VIEWER' && !agencyID) throw new Error('External viewers require an agency.');
    if (facultyID && !getObjectById_('faculties', facultyID)) throw new Error('The selected faculty does not exist.');
    if (agencyID && !getObjectById_('agencies', agencyID)) throw new Error('The selected agency does not exist.');

    // Guard: never allow the last active super administrator to be removed.
    if (existing && existing.Role === 'SUPER_ADMIN' && (role !== 'SUPER_ADMIN' || status !== 'ACTIVE')) {
      var remaining = users.filter(function (u) {
        return u.UserID !== existing.UserID && u.Role === 'SUPER_ADMIN' && (u.Status || 'ACTIVE') === 'ACTIVE';
      }).length;
      if (remaining === 0) throw new Error('At least one active super administrator must remain.');
    }

    return withLock_(function () {
      var record = {
        // The institutional email is the relational key, so every assignment,
        // report and audit entry points at a human-readable identity.
        UserID: email,
        FullName: assertText_(payload.FullName, 'Full name', 200),
        Email: email,
        Role: role,
        FacultyID: (role === 'FACULTY_ADMIN' || role === 'PIC') ? facultyID : null,
        AgencyID: role === 'AGENCY_VIEWER' ? agencyID : null,
        Status: status,
        LastLogin: existing ? existing.LastLogin : null,
        CreatedAt: existing ? existing.CreatedAt : nowIso_(),
        UpdatedAt: nowIso_()
      };

      if (existing) {
        updateObject_('users', record.UserID, record);
        audit_(session, 'USER_UPDATE', 'USER', record.UserID,
          { role: existing.Role, status: existing.Status, email: existing.Email },
          { role: record.Role, status: record.Status, email: record.Email });
      } else {
        appendObject_('users', record);
        audit_(session, 'USER_CREATE', 'USER', record.UserID, null, { role: record.Role, email: record.Email });
      }

      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

/**
 * Environment switch for external partner accounts. Kept behind an explicit
 * super-admin action because Apps Script identity for consumer Google accounts
 * must be verified in the target deployment first.
 */
function apiSetExternalAccess(enabled) {
  try {
    var session = requireCapability_('settings.manage');
    setProp_('EXTERNAL_ACCESS_ENABLED', enabled === true || enabled === 'true' ? 'true' : 'false');
    audit_(session, 'SETTING_EXTERNAL_ACCESS', 'SETTINGS', 'EXTERNAL_ACCESS_ENABLED', null, String(enabled));
    return ok_({ externalAccessEnabled: externalAccessEnabled_() });
  } catch (err) {
    return fail_(err);
  }
}

/**
 * Removes a person from the authorisation registry.
 * Reports and audit rows stay attributed to their email; live assignments are
 * unlinked so no dangling scope remains.
 */
function apiDeleteUser(userID) {
  try {
    var session = requireCapability_('user.manage');
    var target = String(userID || '').trim().toLowerCase();
    if (!target) throw new Error('User is required.');
    var existing = getObjectById_('users', target);
    if (!existing) throw new Error('User not found.');
    if (target === String(session.userID).toLowerCase()) throw new Error('You cannot delete your own account.');
    if (existing.Role === 'SUPER_ADMIN') {
      var remaining = readObjects_('users', { noCache: true }).filter(function (u) {
        return u.UserID !== target && u.Role === 'SUPER_ADMIN' && (u.Status || 'ACTIVE') === 'ACTIVE';
      }).length;
      if (remaining === 0) throw new Error('At least one active super administrator must remain.');
    }

    return withLock_(function () {
      var removedAssignments = 0;
      readObjects_('activityAssignments', { noCache: true }).forEach(function (a) {
        if (String(a.UserID || '').toLowerCase() === target) {
          deleteObject_('activityAssignments', a.AssignmentID);
          removedAssignments++;
        }
      });
      readObjects_('collabAssignments', { noCache: true }).forEach(function (a) {
        if (String(a.UserID || '').toLowerCase() === target) {
          updateObject_('collabAssignments', a.AssignmentID, { UserID: null });
        }
      });
      deleteObject_('users', target);
      audit_(session, 'USER_DELETE', 'USER', target,
        { role: existing.Role, faculty: existing.FacultyID, agency: existing.AgencyID, name: existing.FullName },
        { removedAssignments: removedAssignments });
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ removedAssignments: removedAssignments, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
