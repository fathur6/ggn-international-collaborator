/**
 * Analytics.gs — server-side aggregates.
 *
 * The dashboard derives its indicators from the permission-filtered snapshot,
 * so numbers always reconcile with the rows a user can open. These endpoints
 * exist for institutional reporting, scheduled exports and BI tooling.
 */

function effectiveActivityStatus_(activity, todayIso) {
  var status = activity.ActivityStatus || 'NOT_STARTED';
  var progress = activity.ProgressPercentage === null || activity.ProgressPercentage === undefined ? null : Number(activity.ProgressPercentage);
  var target = activity.TargetCompletionDate ? new Date(activity.TargetCompletionDate + 'T00:00:00') : null;
  var now = new Date(todayIso + 'T00:00:00');

  if (status === 'COMPLETED') return 'COMPLETED';
  if (status === 'CANCELLED') return 'CANCELLED';
  if (status === 'ON_HOLD') return 'ON_HOLD';
  if (target && target < now && progress !== 100) return 'OVERDUE';
  if (status === 'AT_RISK') return 'AT_RISK';
  if (status === 'OVERDUE') return 'OVERDUE';
  if (progress !== null && progress > 0) return 'IN_PROGRESS';
  if (status === 'IN_PROGRESS') return 'IN_PROGRESS';
  return 'NOT_STARTED';
}

function buildAnalytics_(session, data) {
  var today = todayIso_();
  var collabs = data.collaborations || [];
  var activities = (data.activities || []).filter(function (a) { return a.ActivityClassification !== 'POTENTIAL_AREA'; });
  var real = activities;
  var implementation = activities.filter(function (a) { return a.ActivityClassification === 'IMPLEMENTATION'; });
  var settings = data.settings || CONFIG.DEFAULT_SETTINGS;
  var freshness = Number(settings.ReportFreshnessDays || 90);

  function isSigned(c) {
    return CONFIG.AGREEMENT_SIGNED_STATUSES.indexOf(c.AgreementStatus) !== -1;
  }
  function isVerified(c) { return c.VerificationStatus === 'VERIFIED'; }

  var progressValues = real.map(function (a) { return a.ProgressPercentage; })
    .filter(function (v) { return v !== null && v !== undefined; });

  var kpis = {
    agencies: (data.agencies || []).length,
    verifiedMoU: collabs.filter(function (c) { return c.AgreementType === 'MOU' && isSigned(c) && isVerified(c); }).length,
    reportedMoU: collabs.filter(function (c) { return c.AgreementType === 'MOU' && isSigned(c) && !isVerified(c); }).length,
    verifiedLoI: collabs.filter(function (c) { return c.AgreementType === 'LOI' && isSigned(c) && isVerified(c); }).length,
    reportedLoI: collabs.filter(function (c) { return c.AgreementType === 'LOI' && isSigned(c) && !isVerified(c); }).length,
    exploratory: collabs.filter(function (c) { return c.AgreementType === 'EXPLORATORY'; }).length,
    awaitingVerification: collabs.filter(function (c) { return c.VerificationStatus === 'PENDING_VERIFICATION'; }).length,
    withoutImplementation: collabs.filter(function (c) {
      if (!isSigned(c) || c.AgreementType === 'EXPLORATORY') return false;
      return implementation.filter(function (a) { return a.CollaborationID === c.CollaborationID; }).length === 0;
    }).length,
    ongoing: real.filter(function (a) { return ['IN_PROGRESS', 'AT_RISK'].indexOf(effectiveActivityStatus_(a, today)) !== -1; }).length,
    completed: real.filter(function (a) { return effectiveActivityStatus_(a, today) === 'COMPLETED'; }).length,
    overdue: real.filter(function (a) { return effectiveActivityStatus_(a, today) === 'OVERDUE'; }).length,
    withoutPic: real.filter(function (a) {
      return (data.activityAssignments || []).filter(function (x) { return x.ActivityID === a.ActivityID; }).length === 0;
    }).length,
    withoutTimeline: real.filter(function (a) { return !a.PlannedStartDate && !a.TargetCompletionDate; }).length,
    expiring: collabs.filter(function (c) {
      if (!isVerified(c) || !c.ExpiryDate) return false;
      var days = Math.round((new Date(c.ExpiryDate + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
      return days >= 0 && days <= Number(settings.ExpiryWarningDays || 180);
    }).length,
    outdatedReports: real.filter(function (a) {
      if (effectiveActivityStatus_(a, today) === 'NOT_STARTED') return false;
      var reports = (data.reports || []).filter(function (r) { return r.ActivityID === a.ActivityID; });
      if (!reports.length) return true;
      var latest = reports.reduce(function (acc, r) {
        return !acc || (r.ReportDate && r.ReportDate > acc) ? r.ReportDate : acc;
      }, null);
      if (!latest) return true;
      var age = Math.round((new Date(today + 'T00:00:00') - new Date(latest + 'T00:00:00')) / 86400000);
      return age > freshness;
    }).length,
    completionRate: progressValues.length
      ? Math.round(progressValues.reduce(function (a, b) { return a + Number(b); }, 0) / progressValues.length)
      : null
  };

  var facultyMap = {};
  (data.faculties || []).forEach(function (f) {
    var facultyActivities = real.filter(function (a) { return a.FacultyID === f.FacultyID; });
    var collabIDs = {};
    (data.collabAssignments || []).forEach(function (a) {
      if (a.FacultyID === f.FacultyID) collabIDs[a.CollaborationID] = true;
    });
    if (!facultyActivities.length && !Object.keys(collabIDs).length) return;
    facultyMap[f.FacultyID] = {
      faculty: f.FacultyCode || f.FacultyName,
      name: f.FacultyName,
      agreements: Object.keys(collabIDs).length,
      activities: facultyActivities.length,
      completed: facultyActivities.filter(function (a) { return effectiveActivityStatus_(a, today) === 'COMPLETED'; }).length,
      overdue: facultyActivities.filter(function (a) { return effectiveActivityStatus_(a, today) === 'OVERDUE'; }).length
    };
  });

  var countries = {};
  collabs.forEach(function (c) {
    var agency = (data.agencies || []).filter(function (a) { return a.AgencyID === c.AgencyID; })[0];
    var country = agency && agency.Country ? agency.Country : 'Not recorded';
    countries[country] = (countries[country] || 0) + 1;
  });

  return {
    generatedAt: nowIso_(),
    scope: { role: session.role, userID: session.userID, agencyID: session.agencyID, facultyID: session.facultyID },
    kpis: kpis,
    faculty: Object.keys(facultyMap).map(function (k) { return facultyMap[k]; }),
    countries: Object.keys(countries).map(function (k) { return { country: k, count: countries[k] }; })
      .sort(function (a, b) { return b.count - a.count; })
  };
}

function apiGetAnalytics() {
  try {
    var session = getSession_();
    Perm.assertCapability(session, 'analytics.view');
    var data = Perm.projectData(session, readAllTables_());
    return ok_({ analytics: buildAnalytics_(session, data), revision: getRevision_() });
  } catch (err) {
    return fail_(err);
  }
}
