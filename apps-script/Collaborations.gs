/**
 * Collaborations.gs — MoU / LoI instruments and faculty assignments.
 * One instrument can involve many faculties; the parent record is never
 * duplicated per faculty.
 */

function syncCollaborationFaculties_(session, collabID, facultyIDs) {
  var wanted = Object.create(null);
  (facultyIDs || []).forEach(function (id) { if (id) wanted[id] = true; });

  var existing = readObjects_('collabAssignments', { noCache: true }).filter(function (a) {
    return a.CollaborationID === collabID;
  });

  existing.forEach(function (a) {
    if (!wanted[a.FacultyID]) {
      deleteObject_('collabAssignments', a.AssignmentID);
    }
  });

  var current = readObjects_('collabAssignments', { noCache: true }).filter(function (a) {
    return a.CollaborationID === collabID;
  }).map(function (a) { return a.FacultyID; });

  Object.keys(wanted).forEach(function (facultyID) {
    if (current.indexOf(facultyID) !== -1) return;
    appendObject_('collabAssignments', {
      AssignmentID: newId_('CAS'),
      CollaborationID: collabID,
      FacultyID: facultyID,
      UserID: null,
      AssignmentRole: 'PARTICIPATING_FACULTY',
      AssignedBy: session ? session.userID : null,
      AssignedAt: nowIso_(),
      Status: 'ACTIVE'
    });
  });
}

function apiSaveCollaboration(input) {
  try {
    var payload = input || {};
    var isCreate = !payload.CollaborationID;
    var session = requireCapability_(isCreate ? 'collab.create' : 'collab.edit');

    // Faculty administrators may open a new instrument for their own faculty so a
    // partner they can now see becomes a real collaboration. Approval, edits and
    // sharing stay with PPS.
    var selfService = session.role === 'FACULTY_ADMIN';
    if (session.role !== 'SUPER_ADMIN' && !selfService) {
      throw new Error('Only super administrators may edit collaboration instruments.');
    }
    if (selfService && !isCreate) {
      throw new Error('Only super administrators may edit collaboration instruments.');
    }
    if (selfService && !session.facultyID) {
      throw new Error('Your account is not attached to a faculty, so it cannot register a collaboration.');
    }

    return withLock_(function () {
      var existing = payload.CollaborationID ? getObjectById_('collaborations', payload.CollaborationID) : null;
      if (payload.CollaborationID && !existing) throw new Error('Collaboration not found.');

      var agencyID = assertText_(payload.AgencyID, 'Agency', 80);
      if (!getObjectById_('agencies', agencyID)) throw new Error('The selected agency does not exist.');

      var signing = optionalDate_(payload.SigningDate, 'Signing date');
      var expiry = optionalDate_(payload.ExpiryDate, 'Expiry date');
      if (signing && expiry && expiry < signing) throw new Error('Expiry date cannot precede the signing date.');

      var facultyIDs = null;
      if (selfService) {
        // The instrument belongs to the creator's faculty; PPS adds others later.
        facultyIDs = [session.facultyID];
        if (['DRAFTING', 'EXPLORATORY', 'PENDING_SIGNATURE'].indexOf(payload.AgreementStatus) === -1) payload.AgreementStatus = 'DRAFTING';
        payload.VerificationStatus = 'PENDING_VERIFICATION';
        payload.Visibility = 'INTERNAL';
        // Signing and effective dates are recorded by PPS with the instrument.
        signing = null;
        payload.SigningDate = '';
        payload.EffectiveDate = '';
      } else if (Object.prototype.hasOwnProperty.call(payload, 'FacultyIDs')) {
        facultyIDs = payload.FacultyIDs === null ? [] : payload.FacultyIDs;
        if (!Array.isArray(facultyIDs)) throw new Error('Faculty assignments must be a list.');
        var faculties = readObjects_('faculties');
        facultyIDs = facultyIDs.map(function (id) {
          var value = assertText_(id, 'Assigned faculty', 80);
          if (!faculties.some(function (faculty) { return faculty.FacultyID === value; })) {
            throw new Error('An assigned faculty does not exist.');
          }
          return value;
        });
      }

      var record = {
        CollaborationID: existing ? existing.CollaborationID : newId_('COL'),
        AgencyID: agencyID,
        CollaborationTitle: assertText_(payload.CollaborationTitle, 'Collaboration title', 300),
        AgreementType: assertEnum_(payload.AgreementType || 'MOU', CONFIG.AGREEMENT_TYPES, 'Agreement type'),
        ReferenceNumber: optionalText_(payload.ReferenceNumber, 120),
        EngagementDate: optionalDate_(payload.EngagementDate, 'Engagement date'),
        SigningDate: signing,
        EffectiveDate: optionalDate_(payload.EffectiveDate, 'Effective date'),
        ExpiryDate: expiry,
        AgreementStatus: assertEnum_(payload.AgreementStatus || 'DRAFTING', CONFIG.AGREEMENT_STATUSES, 'Agreement status'),
        VerificationStatus: assertEnum_(payload.VerificationStatus || 'PENDING_VERIFICATION', CONFIG.VERIFICATION_STATUSES, 'Verification status'),
        Objectives: optionalText_(payload.Objectives, 4000),
        DocumentURL: optionalUrl_(payload.DocumentURL, 'Document URL'),
        SourceReference: optionalText_(payload.SourceReference, 500),
        Visibility: payload.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
        CreatedBy: existing ? existing.CreatedBy : session.userID,
        CreatedAt: existing ? existing.CreatedAt : nowIso_(),
        UpdatedAt: nowIso_(),
        Version: existing ? Number(existing.Version || 1) + 1 : 1
      };

      if (existing && payload.Version !== undefined && payload.Version !== null && Number(payload.Version) !== Number(existing.Version || 1)) {
        throw new Error('This collaboration was updated by another user. Reload and try again.');
      }

      if (existing) {
        updateObject_('collaborations', record.CollaborationID, record);
        audit_(session, 'COLLABORATION_UPDATE', 'COLLABORATION', record.CollaborationID,
          { status: existing.AgreementStatus, verification: existing.VerificationStatus, title: existing.CollaborationTitle },
          { status: record.AgreementStatus, verification: record.VerificationStatus, title: record.CollaborationTitle });
      } else {
        appendObject_('collaborations', record);
        audit_(session, 'COLLABORATION_CREATE', 'COLLABORATION', record.CollaborationID, null,
          { title: record.CollaborationTitle, type: record.AgreementType });
      }

      if (facultyIDs !== null) syncCollaborationFaculties_(session, record.CollaborationID, facultyIDs);

      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

/**
 * Signed instruments for one partner that any faculty may propose an activity
 * under. Returns only what the chooser needs; the full collaboration stays
 * scoped to its own faculties until an activity makes it visible.
 */
function apiProposalTargets(agencyID) {
  try {
    requireCapability_('activity.create');
    var agency = assertText_(agencyID, 'Agency', 80);
    var targets = readObjects_('collaborations')
      .filter(function (c) { return c.AgencyID === agency && Perm.isProposalTarget(c); })
      .map(function (c) {
        return {
          CollaborationID: c.CollaborationID,
          CollaborationTitle: c.CollaborationTitle,
          AgreementType: c.AgreementType,
          AgreementStatus: c.AgreementStatus,
          VerificationStatus: c.VerificationStatus,
          ExpiryDate: c.ExpiryDate || ''
        };
      });
    return ok_({ targets: targets });
  } catch (err) {
    return fail_(err);
  }
}
