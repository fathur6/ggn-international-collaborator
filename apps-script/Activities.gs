/**
 * Activities.gs — implementation activities, reported engagements and
 * potential areas, plus PIC assignment.
 *
 * Integrity rule: POTENTIAL_AREA records never carry progress or target dates,
 * so exploratory ambitions can never inflate delivery metrics.
 */

function syncActivityAssignments_(activityID, userIDs) {
  var wanted = Object.create(null);
  (userIDs || []).forEach(function (id) { if (id) wanted[id] = true; });

  readObjects_('activityAssignments', { noCache: true }).forEach(function (a) {
    if (a.ActivityID === activityID && !wanted[a.UserID]) deleteObject_('activityAssignments', a.AssignmentID);
  });

  var current = readObjects_('activityAssignments', { noCache: true })
    .filter(function (a) { return a.ActivityID === activityID; })
    .map(function (a) { return a.UserID; });

  Object.keys(wanted).forEach(function (userID) {
    if (current.indexOf(userID) !== -1) return;
    appendObject_('activityAssignments', {
      AssignmentID: newId_('AAS'),
      ActivityID: activityID,
      UserID: userID,
      AssignmentRole: 'OWNER',
      AssignedAt: nowIso_(),
      Status: 'ACTIVE'
    });
  });
}

function apiSaveActivity(input) {
  try {
    var session = getSession_();
    var payload = input || {};
    var ctx = permissionContext_();

    return withLock_(function () {
      var existing = payload.ActivityID ? getObjectById_('activities', payload.ActivityID) : null;
      if (payload.ActivityID && !existing) throw new Error('Activity not found.');

      var collabID = existing ? existing.CollaborationID : assertText_(payload.CollaborationID, 'Collaboration', 80);
      var collab = getObjectById_('collaborations', collabID);
      if (!collab) throw new Error('Collaboration not found.');

      if (existing) {
        Perm.assertCapability(session, 'activity.edit');
        if (!Perm.canEditActivity(session, existing, ctx)) throw new Error('You may only edit activities assigned to your scope.');
        if (payload.Version !== undefined && payload.Version !== null && Number(payload.Version) !== Number(existing.Version || 1)) {
          throw new Error('This activity was updated by another user. Reload and try again.');
        }
      } else {
        Perm.assertCapability(session, 'activity.create');
        if (!Perm.canCreateActivity(session, collab, ctx)) throw new Error('You may not add activities to this collaboration.');
      }

      var classification = assertEnum_(payload.ActivityClassification || 'IMPLEMENTATION', CONFIG.CLASSIFICATIONS, 'Classification');
      var facultyID = optionalText_(payload.FacultyID, 80);
      if (session.role === 'FACULTY_ADMIN') {
        if (!session.facultyID) throw new Error('Your account has no faculty assignment.');
        if (facultyID && facultyID !== session.facultyID) throw new Error('Faculty administrators may only manage activities for their own faculty.');
        facultyID = session.facultyID;
      }
      if (facultyID && !getObjectById_('faculties', facultyID)) throw new Error('The selected faculty does not exist.');

      var picIDs = null;
      if (Object.prototype.hasOwnProperty.call(payload, 'PICUserIDs')) {
        picIDs = Array.isArray(payload.PICUserIDs) ? payload.PICUserIDs : (payload.PICUserIDs ? [payload.PICUserIDs] : []);
        var users = readObjects_('users');
        picIDs = picIDs.map(function (id) {
          var value = assertText_(id, 'Assigned PIC', 320);
          var eligible = users.some(function (user) {
            return user.UserID === value && (user.Status || 'ACTIVE') === 'ACTIVE' &&
              ['PIC', 'FACULTY_ADMIN', 'SUPER_ADMIN'].indexOf(user.Role) !== -1;
          });
          if (!eligible) throw new Error('An assigned PIC is missing, inactive or ineligible.');
          return value;
        });
      }

      var isPotential = classification === 'POTENTIAL_AREA';
      var progress = isPotential ? null : optionalPercent_(payload.ProgressPercentage, 'Progress');
      var status = assertEnum_(payload.ActivityStatus || 'NOT_STARTED', CONFIG.ACTIVITY_STATUSES, 'Activity status');
      if (isPotential) status = 'NOT_STARTED';
      if (progress === 100) status = 'COMPLETED';

      var planned = isPotential ? null : optionalDate_(payload.PlannedStartDate, 'Planned start');
      var target = isPotential ? null : optionalDate_(payload.TargetCompletionDate, 'Target completion');
      if (planned && target && target < planned) throw new Error('Target date cannot precede the planned start.');

      var record = {
        ActivityID: existing ? existing.ActivityID : newId_('ACT'),
        CollaborationID: collabID,
        ActivityTitle: assertText_(payload.ActivityTitle, 'Activity title', 400),
        ActivityCategory: optionalText_(payload.ActivityCategory, 60) || 'OTHER',
        ActivityClassification: classification,
        FacultyID: facultyID,
        Description: optionalText_(payload.Description, 4000),
        PlannedStartDate: planned,
        TargetCompletionDate: target,
        ActualStartDate: isPotential ? null : optionalDate_(payload.ActualStartDate, 'Actual start'),
        ActualCompletionDate: isPotential ? null : optionalDate_(payload.ActualCompletionDate, 'Actual completion'),
        ProgressPercentage: progress,
        ActivityStatus: status,
        VerificationStatus: assertEnum_(payload.VerificationStatus || (existing && existing.VerificationStatus) || 'PENDING_VERIFICATION', CONFIG.VERIFICATION_STATUSES, 'Verification status'),
        Visibility: payload.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
        SourceReference: optionalText_(payload.SourceReference, 500),
        CreatedBy: existing ? existing.CreatedBy : session.userID,
        CreatedAt: existing ? existing.CreatedAt : nowIso_(),
        UpdatedAt: nowIso_(),
        Version: existing ? Number(existing.Version || 1) + 1 : 1
      };

      if (!record.ActualCompletionDate && record.ProgressPercentage === 100) record.ActualCompletionDate = todayIso_();

      if (existing) {
        updateObject_('activities', record.ActivityID, record);
        audit_(session, 'ACTIVITY_UPDATE', 'ACTIVITY', record.ActivityID,
          { status: existing.ActivityStatus, progress: existing.ProgressPercentage, target: existing.TargetCompletionDate },
          { status: record.ActivityStatus, progress: record.ProgressPercentage, target: record.TargetCompletionDate });
      } else {
        appendObject_('activities', record);
        audit_(session, 'ACTIVITY_CREATE', 'ACTIVITY', record.ActivityID, null,
          { title: record.ActivityTitle, classification: record.ActivityClassification, faculty: record.FacultyID });
      }

      if (picIDs !== null) syncActivityAssignments_(record.ActivityID, picIDs);

      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

function apiDeleteActivity(activityID) {
  try {
    var session = requireCapability_('activity.delete');
    if (!activityID) throw new Error('Activity is required.');
    var ctx = permissionContext_();
    var activity = getObjectById_('activities', activityID);
    if (!activity) throw new Error('Activity not found.');
    if (!Perm.canDeleteActivity(session, activity, ctx)) throw new Error('You may only delete activities assigned to your faculty.');

    return withLock_(function () {
      readObjects_('milestones', { noCache: true })
        .filter(function (m) { return m.ActivityID === activityID; })
        .forEach(function (m) { deleteObject_('milestones', m.MilestoneID); });
      readObjects_('activityAssignments', { noCache: true })
        .filter(function (a) { return a.ActivityID === activityID; })
        .forEach(function (a) { deleteObject_('activityAssignments', a.AssignmentID); });
      deleteObject_('activities', activityID);
      audit_(session, 'ACTIVITY_DELETE', 'ACTIVITY', activityID, { title: activity.ActivityTitle }, null);
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
