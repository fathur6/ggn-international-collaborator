/**
 * Reports.gs — structured progress reporting.
 * Reports are append-only: submitting never overwrites history. The activity's
 * progress, status and dates are updated in the same locked transaction and a
 * revision is bumped so polling clients refresh.
 */

function apiSubmitReport(input) {
  try {
    var session = requireCapability_('report.submit');
    var payload = input || {};
    var activity = getObjectById_('activities', assertText_(payload.ActivityID, 'Activity', 80));
    if (!activity) throw new Error('Activity not found.');
    var ctx = permissionContext_();
    if (!Perm.canSubmitReport(session, activity, ctx)) throw new Error('You may only report on activities in your scope.');
    if (activity.ActivityClassification === 'POTENTIAL_AREA') throw new Error('Potential areas are not approved activities and cannot receive progress reports.');

    var reportDate = requiredDate_(payload.ReportDate, 'Reporting date');
    var progress = optionalPercent_(payload.ProgressPercentage, 'Completion percentage');
    if (progress === null) throw new Error('Completion percentage is required.');
    var description = assertText_(payload.ProgressDescription, 'Progress description', 4000);
    var revised = optionalDate_(payload.RevisedTargetDate, 'Revised target date');
    if (revised && revised < reportDate) throw new Error('Revised target date cannot precede the reporting date.');

    return withLock_(function () {
      var report = {
        ReportID: newId_('RPT'),
        ActivityID: activity.ActivityID,
        ReportDate: reportDate,
        ProgressPercentage: progress,
        ProgressDescription: description,
        Achievements: optionalText_(payload.Achievements, 4000),
        Challenges: optionalText_(payload.Challenges, 4000),
        CorrectiveActions: optionalText_(payload.CorrectiveActions, 4000),
        NextAction: optionalText_(payload.NextAction, 4000),
        RevisedTargetDate: revised,
        EvidenceURL: optionalUrl_(payload.EvidenceURL, 'Evidence URL'),
        ReportedBy: session.userID,
        Visibility: payload.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
        CreatedAt: nowIso_()
      };
      appendObject_('reports', report);

      var changes = {
        ProgressPercentage: progress,
        ActivityStatus: progress === 100 ? 'COMPLETED' : (activity.ActivityStatus === 'NOT_STARTED' ? 'IN_PROGRESS' : activity.ActivityStatus),
        UpdatedAt: nowIso_(),
        Version: Number(activity.Version || 1) + 1
      };
      if (!activity.ActualStartDate) changes.ActualStartDate = reportDate;
      if (progress === 100) changes.ActualCompletionDate = activity.ActualCompletionDate || reportDate;
      if (revised) changes.TargetCompletionDate = revised;
      updateObject_('activities', activity.ActivityID, changes);

      audit_(session, 'REPORT_SUBMIT', 'ACTIVITY', activity.ActivityID,
        { progress: activity.ProgressPercentage, status: activity.ActivityStatus },
        { progress: progress, status: changes.ActivityStatus, report: report.ReportID });

      var revision = bumpRevisionUnlocked_(session);
      return ok_({ report: report, record: changes, revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}

/**
 * Super administrators may annotate a report's visibility (for example after
 * checking that the evidence is safe to share with the partner). The report
 * itself is never edited or deleted.
 */
function apiSetReportVisibility(reportID, visibility) {
  try {
    var session = requireCapability_('report.review');
    var report = getObjectById_('reports', reportID);
    if (!report) throw new Error('Report not found.');
    var next = assertEnum_(visibility, CONFIG.VISIBILITIES, 'Visibility');

    return withLock_(function () {
      updateObject_('reports', reportID, { Visibility: next });
      audit_(session, 'REPORT_VISIBILITY', 'REPORT', reportID, { visibility: report.Visibility }, { visibility: next });
      var revision = bumpRevisionUnlocked_(session);
      return ok_({ revision: revision, updatedAt: nowIso_() });
    });
  } catch (err) {
    return fail_(err);
  }
}
