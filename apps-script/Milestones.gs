/**
 * Milestones.gs — milestones and deliverables per activity.
 */

function apiSaveMilestone(input) {
  try {
    var session = requireCapability_('milestone.manage');
    var payload = input || {};
    var activityID = assertText_(payload.ActivityID, 'Activity', 80);

    return withLock_(function () {
      var existing = payload.MilestoneID ? getObjectById_('milestones', payload.MilestoneID) : null;
      if (payload.MilestoneID && !existing) throw new Error('Milestone not found.');
      if (existing && existing.ActivityID !== activityID) throw new Error('The milestone does not belong to this activity.');
      var activity = getObjectById_('activities', activityID);
      if (!activity) throw new Error('Activity not found.');
      if (!Perm.canEditActivity(session, activity, permissionContext_())) {
        throw new Error('You may not edit milestones for this activity.');
      }
      var record = {
        MilestoneID: existing ? existing.MilestoneID : newId_('MS'),
        ActivityID: activity.ActivityID,
        MilestoneTitle: assertText_(payload.MilestoneTitle, 'Milestone title', 300),
        TargetDate: optionalDate_(payload.TargetDate, 'Target date'),
        ActualDate: optionalDate_(payload.ActualDate, 'Actual date'),
        Weight: optionalInt_(payload.Weight, 'Weight', 0, 100),
        MilestoneStatus: assertEnum_(payload.MilestoneStatus || 'NOT_STARTED', CONFIG.ACTIVITY_STATUSES, 'Milestone status'),
        Remarks: optionalText_(payload.Remarks, 1000)
      };

      if (existing) {
        updateObject_('milestones', record.MilestoneID, record);
        audit_(session, 'MILESTONE_UPDATE', 'MILESTONE', record.MilestoneID, { status: existing.MilestoneStatus }, { status: record.MilestoneStatus });
      } else {
        appendObject_('milestones', record);
        audit_(session, 'MILESTONE_CREATE', 'MILESTONE', record.MilestoneID, null, { title: record.MilestoneTitle, activity: activity.ActivityID });
      }

      var revision = bumpRevisionUnlocked_(session);
      return ok_({ record: record, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

function apiDeleteMilestone(milestoneID) {
  try {
    var session = requireCapability_('milestone.manage');
    return withLock_(function () {
      var milestone = getObjectById_('milestones', milestoneID);
      if (!milestone) throw new Error('Milestone not found.');
      var activity = getObjectById_('activities', milestone.ActivityID);
      if (!activity || !Perm.canEditActivity(session, activity, permissionContext_())) throw new Error('Not permitted.');
      deleteObject_('milestones', milestoneID);
      audit_(session, 'MILESTONE_DELETE', 'MILESTONE', milestoneID, { title: milestone.MilestoneTitle }, null);
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
