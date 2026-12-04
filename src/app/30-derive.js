/* ==========================================================================
   30 — Derived intelligence
   Turns raw rows into the numbers management acts on: effective status,
   health classification, KPIs, drill-down filters, notifications.
   No DOM, no storage — pure functions over a data context.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const T = window.SCCC.T;
  const D = {};

  const SETTING_DEFAULTS = {
    ReportFreshnessDays: 90,
    ExpiryWarningDays: 180,
    DeadlineWarningDays: 30,
    HealthWeightCompletion: 30,
    HealthWeightOverdue: 25,
    HealthWeightReporting: 20,
    HealthWeightValidity: 15,
    HealthWeightActivities: 10,
    HealthThresholdHealthy: 75,
    HealthThresholdAttention: 50,
    HealthThresholdCritical: 25,
    HealthInactiveDays: 180
  };

  D.settings = function (data) {
    const out = Object.assign({}, SETTING_DEFAULTS);
    const raw = (data && data.settings) || {};
    Object.keys(raw).forEach(k => {
      if (raw[k] === null || raw[k] === undefined || raw[k] === '') return;
      const n = Number(raw[k]);
      out[k] = isNaN(n) ? raw[k] : n;
    });
    return out;
  };

  D.isPotential = function (activity) {
    return activity.ActivityClassification === 'POTENTIAL_AREA';
  };

  D.isImplementation = function (activity) {
    return activity.ActivityClassification === 'IMPLEMENTATION';
  };

  /* Lifecycle bucket per stored status. Legacy stages fold into the stage they
     describe: a plain "not started" record is approved work awaiting a start,
     and in-progress / at-risk / overdue records are all ongoing delivery. */
  const LIFECYCLE_OF = {
    IN_PREPARATION: 'IN_PREPARATION',
    PENDING_APPROVAL: 'PENDING_APPROVAL',
    APPROVED_NOT_STARTED: 'APPROVED_NOT_STARTED',
    NOT_STARTED: 'APPROVED_NOT_STARTED',
    ONGOING: 'ONGOING',
    IN_PROGRESS: 'ONGOING',
    AT_RISK: 'ONGOING',
    OVERDUE: 'ONGOING',
    ON_HOLD: 'ON_HOLD',
    COMPLETED: 'COMPLETED',
    NOT_APPROVED: 'NOT_APPROVED',
    CANCELLED: 'CANCELLED'
  };

  D.lifecycleStage = function (status) {
    return LIFECYCLE_OF[status] || 'APPROVED_NOT_STARTED';
  };

  /* Stages where delivery has not begun, so lateness and reporting cannot apply. */
  const PRE_DELIVERY = ['IN_PREPARATION', 'PENDING_APPROVAL', 'APPROVED_NOT_STARTED', 'NOT_APPROVED'];

  /** Derived status: never trusts a stale stored OVERDUE flag. */
  D.effectiveStatus = function (activity, today) {
    const now = U.parseDate(today || new Date());
    const status = activity.ActivityStatus || 'NOT_STARTED';
    const progress = U.pct(activity.ProgressPercentage);
    const target = U.parseDate(activity.TargetCompletionDate);

    if (status === 'COMPLETED') return 'COMPLETED';
    if (status === 'CANCELLED') return 'CANCELLED';
    if (status === 'ON_HOLD') return 'ON_HOLD';
    // No approved plan to deliver yet, so these stages are never late.
    if (PRE_DELIVERY.indexOf(status) !== -1) return status;
    if (target && target < now && progress !== 100) return 'OVERDUE';
    if (status === 'AT_RISK') return 'AT_RISK';
    if (status === 'OVERDUE') return 'OVERDUE';
    if (status === 'ONGOING') return 'ONGOING';
    if (progress !== null && progress > 0) return 'IN_PROGRESS';
    if (status === 'IN_PROGRESS') return 'IN_PROGRESS';
    return 'NOT_STARTED';
  };

  D.overdueDays = function (activity, today) {
    if (D.effectiveStatus(activity, today) !== 'OVERDUE') return 0;
    const target = U.parseDate(activity.TargetCompletionDate);
    if (!target) return 0;
    return U.dayDiff(today || new Date(), target);
  };

  D.latestReport = function (activityID, reports) {
    let latest = null;
    (reports || []).forEach(r => {
      if (r.ActivityID !== activityID) return;
      const d = U.parseDate(r.ReportDate);
      if (!d) return;
      if (!latest || d > U.parseDate(latest.ReportDate)) latest = r;
    });
    return latest;
  };

  D.reportAgeDays = function (activityID, reports, today) {
    const latest = D.latestReport(activityID, reports);
    if (!latest) return null;
    return U.dayDiff(today || new Date(), latest.ReportDate);
  };

  D.collabActivities = function (collabID, ctx) {
    return (ctx.activities || []).filter(a => a.CollaborationID === collabID);
  };

  D.collabAssignments = function (collabID, ctx) {
    return (ctx.collabAssignments || []).filter(a => a.CollaborationID === collabID && (!a.Status || a.Status === 'ACTIVE'));
  };

  D.agency = function (agencyID, ctx) {
    return (ctx.agencies || []).find(a => a.AgencyID === agencyID) || null;
  };

  D.faculty = function (facultyID, ctx) {
    return (ctx.faculties || []).find(f => f.FacultyID === facultyID) || null;
  };

  D.facultyCode = function (facultyID, ctx) {
    const f = D.faculty(facultyID, ctx);
    return f ? (f.FacultyCode || f.FacultyName) : null;
  };

  D.user = function (userID, ctx) {
    return (ctx.users || []).find(u => u.UserID === userID) || null;
  };

  D.activityPICs = function (activityID, ctx) {
    const ids = (ctx.activityAssignments || [])
      .filter(a => a.ActivityID === activityID && (!a.Status || a.Status === 'ACTIVE'))
      .map(a => a.UserID);
    return (ctx.users || []).filter(u => ids.indexOf(u.UserID) !== -1);
  };

  D.collabPICs = function (collabID, ctx) {
    const collab = (ctx.collaborations || []).find(c => c.CollaborationID === collabID);
    const ids = new Set();
    if (collab && collab.PICUserID) ids.add(collab.PICUserID);
    D.collabActivities(collabID, ctx).forEach(a => {
      (ctx.activityAssignments || []).forEach(as => {
        if (as.ActivityID === a.ActivityID && (!as.Status || as.Status === 'ACTIVE')) ids.add(as.UserID);
      });
    });
    D.collabAssignments(collabID, ctx).forEach(a => { if (a.UserID) ids.add(a.UserID); });
    return (ctx.users || []).filter(u => ids.has(u.UserID));
  };

  D.collabFaculties = function (collabID, ctx) {
    const ids = U.unique(D.collabAssignments(collabID, ctx).map(a => a.FacultyID));
    return (ctx.faculties || []).filter(f => ids.indexOf(f.FacultyID) !== -1);
  };

  D.collabProgress = function (collabID, ctx) {
    // Delivery progress is measured on approved implementation activities only;
    // one-off reported engagements must not read as implementation progress.
    const acts = D.collabActivities(collabID, ctx)
      .filter(a => D.isImplementation(a) && U.pct(a.ProgressPercentage) !== null);
    if (!acts.length) return null;
    return Math.round(U.sum(acts, a => U.pct(a.ProgressPercentage)) / acts.length);
  };

  D.activityCompletion = function (collabID, ctx) {
    const acts = D.collabActivities(collabID, ctx).filter(a => !D.isPotential(a));
    if (!acts.length) return { total: 0, completed: 0, rate: null };
    const completed = acts.filter(a => D.effectiveStatus(a) === 'COMPLETED').length;
    return { total: acts.length, completed: completed, rate: Math.round((completed / acts.length) * 100) };
  };

  /* ------------------------------------------------------------------ health */
  function pctScore(value) { return value === null || value === undefined ? null : U.clamp(Math.round(value), 0, 100); }

  D.health = function (collab, ctx, config, today) {
    const s = config || D.settings(ctx);
    const now = today || new Date();
    const reportFreshness = Number(s.ReportFreshnessDays) || 90;
    const activities = D.collabActivities(collab.CollaborationID, ctx).filter(a => !D.isPotential(a));
    const implementation = activities.filter(D.isImplementation);
    // Delivery is measured on approved implementation activities only; reported
    // engagements must never inflate implementation health.
    const progressValues = implementation.map(a => U.pct(a.ProgressPercentage)).filter(v => v !== null);
    const reports = (ctx.reports || []).filter(r => activities.some(a => a.ActivityID === r.ActivityID));
    const latestReportDate = reports.reduce((acc, r) => {
      const d = U.parseDate(r.ReportDate);
      return d && (!acc || d > acc) ? d : acc;
    }, null);

    const statusOf = a => D.effectiveStatus(a, now);
    const overdueCount = implementation.filter(a => statusOf(a) === 'OVERDUE').length;
    const completedCount = activities.filter(a => statusOf(a) === 'COMPLETED').length;
    const signed = !!(C.AGREEMENT_STATUS[collab.AgreementStatus] || {}).signed;
    const verified = collab.VerificationStatus === 'VERIFIED';
    const expiry = U.parseDate(collab.ExpiryDate);
    const daysToExpiry = expiry ? U.dayDiff(expiry, now) : null;

    const factors = [];

    /* completion */
    const completionScore = implementation.length ? (progressValues.length ? pctScore(U.sum(progressValues) / progressValues.length) : null) : null;
    factors.push({
      key: 'completion',
      label: 'Activity completion',
      weight: Number(s.HealthWeightCompletion) || 0,
      score: completionScore,
      tone: completionScore === null ? 'muted' : (completionScore >= 70 ? 'ok' : completionScore >= 40 ? 'risk' : 'danger'),
      why: !implementation.length
        ? 'No approved implementation activity exists, so delivery completion is not assessed.'
        : (completionScore === null
          ? 'No progress value recorded on any implementation activity; completion is not inferred.'
          : 'Average progress ' + completionScore + '% across ' + progressValues.length + ' implementation activity(ies) with reported progress.')
    });

    /* overdue */
    const overdueScore = implementation.length ? pctScore(100 - (overdueCount / implementation.length) * 100) : null;
    factors.push({
      key: 'overdue',
      label: 'Overdue exposure',
      weight: Number(s.HealthWeightOverdue) || 0,
      score: overdueScore,
      tone: overdueScore === null ? 'muted' : (overdueScore >= 80 ? 'ok' : overdueScore >= 50 ? 'risk' : 'danger'),
      why: implementation.length
        ? overdueCount + ' of ' + implementation.length + ' implementation activities are past their target completion date.'
        : 'No approved implementation activities exist, so overdue exposure cannot be measured.'
    });

    /* reporting */
    let reportScore = null;
    let reportWhy = 'No progress report has been submitted.';
    if (latestReportDate) {
      const age = U.dayDiff(now, latestReportDate);
      reportScore = pctScore(100 - (age / reportFreshness) * 100);
      reportWhy = 'Latest report was ' + age + ' day(s) ago; freshness threshold is ' + reportFreshness + ' days.';
    } else if (!activities.length) {
      reportWhy = 'No activities recorded, so reporting compliance is not assessed.';
    }
    factors.push({
      key: 'reporting',
      label: 'Reporting compliance',
      weight: Number(s.HealthWeightReporting) || 0,
      score: reportScore,
      tone: reportScore === null ? 'muted' : (reportScore >= 70 ? 'ok' : reportScore >= 40 ? 'risk' : 'danger'),
      why: reportWhy
    });

    /* validity */
    let validityScore = null;
    let validityWhy = 'No verified expiry date is recorded.';
    if (expiry) {
      const horizon = Math.max(Number(s.ExpiryWarningDays) || 180, 1);
      if (daysToExpiry < 0) {
        validityScore = 0;
        validityWhy = 'Agreement expired ' + Math.abs(daysToExpiry) + ' day(s) ago.';
      } else {
        validityScore = pctScore(Math.min(100, (daysToExpiry / horizon) * 100));
        validityWhy = daysToExpiry + ' day(s) remaining before expiry (warning horizon ' + horizon + ' days).';
      }
    } else if (!signed) {
      validityScore = 50;
      validityWhy = 'Agreement is not yet signed; validity cannot be measured.';
    }
    factors.push({
      key: 'validity',
      label: 'Validity remaining',
      weight: Number(s.HealthWeightValidity) || 0,
      score: validityScore,
      tone: validityScore === null ? 'muted' : (validityScore >= 60 ? 'ok' : validityScore >= 30 ? 'risk' : 'danger'),
      why: validityWhy
    });

    /* implementation presence */
    const presenceScore = implementation.length ? 100 : (signed ? 0 : null);
    factors.push({
      key: 'activities',
      label: 'Implementation readiness',
      weight: Number(s.HealthWeightActivities) || 0,
      score: presenceScore,
      tone: presenceScore === null ? 'muted' : (presenceScore ? 'ok' : 'danger'),
      why: implementation.length
        ? implementation.length + ' approved implementation activity(ies) recorded.'
        : (signed ? 'Signed agreement has no approved implementation activity.' : 'Agreement not signed; no implementation activity expected yet.')
    });

    const scored = factors.filter(f => f.score !== null && f.weight > 0);
    const totalWeight = scored.reduce((acc, f) => acc + f.weight, 0);
    const weighted = totalWeight ? Math.round(scored.reduce((acc, f) => acc + f.score * f.weight, 0) / totalWeight) : null;

    let classification = 'NOT_ASSESSED';
    let reason = '';
    const sinceUpdate = (function () {
      const dates = [collab.UpdatedAt].concat(activities.map(a => a.UpdatedAt)).concat(reports.map(r => r.CreatedAt || r.ReportDate));
      const valid = dates.map(U.parseDate).filter(Boolean);
      if (!valid.length) return null;
      return U.dayDiff(now, new Date(Math.max.apply(null, valid.map(d => d.getTime()))));
    })();

    if (sinceUpdate !== null && sinceUpdate > (Number(s.HealthInactiveDays) || 180)) {
      classification = 'INACTIVE';
      reason = 'No record update for ' + sinceUpdate + ' days (inactivity threshold ' + (Number(s.HealthInactiveDays) || 180) + ' days).';
    } else if (!signed && implementation.length === 0) {
      classification = 'NOT_ASSESSED';
      reason = 'Agreement is not verified as signed and has no approved implementation activity, so delivery health is not assessed.';
    } else if (implementation.length === 0) {
      classification = 'ATTENTION';
      reason = 'Signed agreement with no approved implementation activity: delivery cannot be measured yet.';
    } else if (weighted === null) {
      classification = 'NOT_ASSESSED';
      reason = 'Insufficient data to compute a health score.';
    } else if (weighted >= (Number(s.HealthThresholdHealthy) || 75)) {
      classification = 'HEALTHY';
      reason = 'Weighted score ' + weighted + ' meets the healthy threshold (' + (Number(s.HealthThresholdHealthy) || 75) + ').';
    } else if (weighted >= (Number(s.HealthThresholdAttention) || 50)) {
      classification = 'ATTENTION';
      reason = 'Weighted score ' + weighted + ' is below the healthy threshold but above critical.';
    } else if (weighted >= (Number(s.HealthThresholdCritical) || 25)) {
      classification = 'CRITICAL';
      reason = 'Weighted score ' + weighted + ' indicates material delivery risk.';
    } else {
      classification = 'CRITICAL';
      reason = 'Weighted score ' + weighted + ' is below the critical threshold.';
    }

    return {
      classification: classification,
      // A score is only meaningful when implementation evidence exists.
      score: implementation.length ? weighted : null,
      reason: reason,
      factors: factors,
      daysToExpiry: daysToExpiry,
      latestReportDate: latestReportDate,
      reportAgeDays: latestReportDate ? U.dayDiff(now, latestReportDate) : null,
      activityCount: activities.length,
      implementationCount: implementation.length,
      overdueCount: overdueCount,
      completedCount: completedCount,
      progress: D.collabProgress(collab.CollaborationID, ctx)
    };
  };

  /* --------------------------------------------------------------- KPI model */
  D.contextData = function (session, data) {
    return {
      agencies: data.agencies || [],
      collaborations: data.collaborations || [],
      activities: data.activities || [],
      faculties: data.faculties || [],
      users: data.users || [],
      collabAssignments: data.collabAssignments || [],
      activityAssignments: data.activityAssignments || [],
      milestones: data.milestones || [],
      reports: data.reports || [],
      documents: data.documents || [],
      settings: data.settings || {}
    };
  };

  D.globalKPIs = function (data, today) {
    const ctx = D.contextData(null, data);
    const s = D.settings(data);
    const now = today || new Date();
    const collabs = ctx.collaborations;
    const acts = ctx.activities;
    const real = acts.filter(a => !D.isPotential(a));

    const signedMoU = collabs.filter(c => c.AgreementType === 'MOU' && (C.AGREEMENT_STATUS[c.AgreementStatus] || {}).signed);
    const signedLoI = collabs.filter(c => c.AgreementType === 'LOI' && (C.AGREEMENT_STATUS[c.AgreementStatus] || {}).signed);
    const verified = c => c.VerificationStatus === 'VERIFIED';

    const implementationCount = collabID => D.collabActivities(collabID, ctx).filter(D.isImplementation).length;

    const overdue = real.filter(a => D.effectiveStatus(a, now) === 'OVERDUE');
    const ongoing = real.filter(a => ['ONGOING', 'IN_PROGRESS', 'AT_RISK'].indexOf(D.effectiveStatus(a, now)) !== -1);
    const completed = real.filter(a => D.effectiveStatus(a, now) === 'COMPLETED');
    const withoutPic = real.filter(a => D.activityPICs(a.ActivityID, ctx).length === 0);
    const withoutTimeline = real.filter(a => !a.PlannedStartDate && !a.TargetCompletionDate);
    const outdated = real.filter(a => {
      const stage = D.effectiveStatus(a, now);
      if (['NOT_STARTED', 'IN_PREPARATION', 'PENDING_APPROVAL', 'APPROVED_NOT_STARTED', 'NOT_APPROVED', 'CANCELLED'].indexOf(stage) !== -1) return false;
      const age = D.reportAgeDays(a.ActivityID, ctx.reports, now);
      return age === null || age > (Number(s.ReportFreshnessDays) || 90);
    });
    const expiring = collabs.filter(c => {
      if (!verified(c) || !c.ExpiryDate) return false;
      const d = U.dayDiff(c.ExpiryDate, now);
      return d >= 0 && d <= (Number(s.ExpiryWarningDays) || 180);
    });
    const noImplementation = collabs.filter(c => {
      const isSigned = (C.AGREEMENT_STATUS[c.AgreementStatus] || {}).signed;
      return isSigned && c.AgreementType !== 'EXPLORATORY' && implementationCount(c.CollaborationID) === 0;
    });
    const lifecycle = {};
    const lifecycleIds = {};
    C.ACTIVITY_LIFECYCLE.forEach(key => {
      const bucket = real.filter(a => D.lifecycleStage(a.ActivityStatus || 'NOT_STARTED') === key);
      lifecycle[key] = bucket.length;
      lifecycleIds['lifecycle_' + key] = bucket.map(a => a.ActivityID);
    });
    const withProgress = real.filter(a => D.isImplementation(a) && U.pct(a.ProgressPercentage) !== null);
    const progressValues = withProgress.map(a => U.pct(a.ProgressPercentage));
    const currentReports = real.filter(a => !outdated.includes(a));
    const agencies = ctx.agencies.filter(a => (a.Status || 'ACTIVE') === 'ACTIVE');
    const exploratory = collabs.filter(c => c.AgreementType === 'EXPLORATORY' || c.AgreementStatus === 'EXPLORATORY');

    return {
      agencies: agencies.length,
      agenciesTotal: ctx.agencies.length,
      reportedMoU: signedMoU.filter(c => !verified(c)).length,
      verifiedMoU: signedMoU.filter(verified).length,
      reportedLoI: signedLoI.filter(c => !verified(c)).length,
      verifiedLoI: signedLoI.filter(verified).length,
      exploratory: exploratory.length,
      awaitingVerification: collabs.filter(c => c.VerificationStatus === 'PENDING_VERIFICATION').length,
      withoutImplementation: noImplementation.length,
      lifecycle: lifecycle,
      ongoing: ongoing.length,
      completed: completed.length,
      overdue: overdue.length,
      withoutPic: withoutPic.length,
      withoutTimeline: withoutTimeline.length,
      expiring: expiring.length,
      outdatedReports: outdated.length,
      completionRate: progressValues.length ? Math.round(U.sum(progressValues) / progressValues.length) : null,
      reportingCompliance: real.length ? Math.round(currentReports.length / real.length * 100) : null,
      signedTotal: signedMoU.length + signedLoI.length,
      verificationRate: collabs.length ? Math.round((collabs.filter(verified).length / collabs.length) * 100) : null,
      ids: (function () {
        var merged = {
          agencies: agencies.map(a => a.AgencyID),
          reportingCurrent: currentReports.map(a => a.ActivityID),
          overdue: overdue.map(a => a.ActivityID),
          ongoing: ongoing.map(a => a.ActivityID),
          completed: completed.map(a => a.ActivityID),
          withoutPic: withoutPic.map(a => a.ActivityID),
          withoutTimeline: withoutTimeline.map(a => a.ActivityID),
          outdatedReports: outdated.map(a => a.ActivityID),
          all: collabs.map(c => c.CollaborationID),
          withProgress: withProgress.map(a => a.ActivityID),
          withoutImplementation: noImplementation.map(c => c.CollaborationID),
          expiring: expiring.map(c => c.CollaborationID),
          awaitingVerification: collabs.filter(c => c.VerificationStatus === 'PENDING_VERIFICATION').map(c => c.CollaborationID),
          reportedMoU: signedMoU.filter(c => !verified(c)).map(c => c.CollaborationID),
          verifiedMoU: signedMoU.filter(verified).map(c => c.CollaborationID),
          reportedLoI: signedLoI.filter(c => !verified(c)).map(c => c.CollaborationID),
          verifiedLoI: signedLoI.filter(verified).map(c => c.CollaborationID),
          exploratory: exploratory.map(c => c.CollaborationID)
        };
        Object.keys(lifecycleIds).forEach(function (key) { merged[key] = lifecycleIds[key]; });
        return merged;
      })()
    };
  };

  /* ------------------------------------------------------------ notifications */
  D.notifications = function (session, data, today) {
    const ctx = D.contextData(session, data);
    const s = D.settings(data);
    const now = today || new Date();
    const out = [];
    const collabById = id => ctx.collaborations.find(c => c.CollaborationID === id);
    const reportsAllowed = session.role !== 'AGENCY_VIEWER';

    ctx.activities.filter(a => !D.isPotential(a)).forEach(a => {
      const collab = collabById(a.CollaborationID);
      if (!collab) return;
      const agency = D.agency(collab.AgencyID, ctx);
      const status = D.effectiveStatus(a, now);
      if (session.role === 'AGENCY_VIEWER' && a.Visibility !== 'EXTERNAL') return;

      if (status === 'OVERDUE') {
        out.push({
          id: 'overdue-' + a.ActivityID,
          severity: 'danger',
          icon: 'alert',
          title: T.t('Overdue activity'),
          text: a.ActivityTitle,
          entity: 'activity',
          entityId: a.ActivityID,
          route: '#/collaboration/' + collab.CollaborationID + '?tab=activities&highlight=' + a.ActivityID,
          meta: [D.facultyCode(a.FacultyID, ctx) || 'PIC not assigned', agency ? agency.ShortName || agency.AgencyName : '', a.TargetCompletionDate ? 'due ' + U.fmtDate(a.TargetCompletionDate) : ''],
          date: a.TargetCompletionDate
        });
      } else if (a.TargetCompletionDate) {
        const days = U.dayDiff(a.TargetCompletionDate, now);
        if (days >= 0 && days <= (Number(s.DeadlineWarningDays) || 30) && status !== 'COMPLETED') {
          out.push({
            id: 'due-' + a.ActivityID,
            severity: 'risk',
            icon: 'clock',
            title: T.t('Deadline in {count} day(s)', { count: days }),
            text: a.ActivityTitle,
            entity: 'activity',
            entityId: a.ActivityID,
            route: '#/collaboration/' + collab.CollaborationID + '?tab=activities&highlight=' + a.ActivityID,
            meta: [D.facultyCode(a.FacultyID, ctx) || 'PIC not assigned', U.fmtDate(a.TargetCompletionDate)],
            date: a.TargetCompletionDate
          });
        }
      }

      if (reportsAllowed) {
        const age = D.reportAgeDays(a.ActivityID, ctx.reports, now);
        const freshness = Number(s.ReportFreshnessDays) || 90;
        const needsReport = (status === 'IN_PROGRESS' || status === 'AT_RISK' || status === 'OVERDUE' || status === 'COMPLETED');
        if (needsReport && (age === null || age > freshness)) {
          out.push({
            id: 'report-' + a.ActivityID,
            severity: age === null ? 'risk' : 'info',
            icon: 'file',
            title: age === null ? T.t('No progress report submitted') : T.t('Progress report outdated ({count} days)', { count: age }),
            text: a.ActivityTitle,
            entity: 'activity',
            entityId: a.ActivityID,
            route: '#/collaboration/' + collab.CollaborationID + '?tab=reports&activity=' + a.ActivityID,
            meta: [D.facultyCode(a.FacultyID, ctx) || 'Unassigned', agency ? agency.ShortName : ''],
            date: a.TargetCompletionDate
          });
        }
      }
    });

    ctx.collaborations.forEach(c => {
      const agency = D.agency(c.AgencyID, ctx);
      if (c.VerificationStatus === 'PENDING_VERIFICATION' && session.role !== 'AGENCY_VIEWER') {
        out.push({
          id: 'verify-' + c.CollaborationID,
          severity: 'info',
          icon: 'shield',
          title: T.t('Agreement awaiting verification'),
          text: c.CollaborationTitle,
          entity: 'collaboration',
          entityId: c.CollaborationID,
          route: '#/collaboration/' + c.CollaborationID + '?tab=overview',
          meta: [(C.AGREEMENT_TYPES[c.AgreementType] || {}).label || '', agency ? agency.ShortName : ''],
          date: c.SigningDate
        });
      }
      if (c.ExpiryDate && c.VerificationStatus === 'VERIFIED') {
        const days = U.dayDiff(c.ExpiryDate, now);
        if (days >= 0 && days <= (Number(s.ExpiryWarningDays) || 180)) {
          out.push({
            id: 'expiry-' + c.CollaborationID,
            severity: days <= 60 ? 'risk' : 'info',
            icon: 'alertCircle',
            title: T.t('Agreement expires in {count} day(s)', { count: days }),
            text: c.CollaborationTitle,
            entity: 'collaboration',
            entityId: c.CollaborationID,
            route: '#/collaboration/' + c.CollaborationID + '?tab=overview',
            meta: [U.fmtDate(c.ExpiryDate), agency ? agency.ShortName : ''],
            date: c.ExpiryDate
          });
        }
      }
    });

    if (session.role === 'PIC' || session.role === 'FACULTY_ADMIN') {
      const cutoff = U.addDays(now, -14);
      (ctx.activityAssignments || []).forEach(as => {
        if (as.UserID !== session.userID) return;
        const d = U.parseDate(as.AssignedAt);
        if (!d || d < cutoff) return;
        const act = ctx.activities.find(a => a.ActivityID === as.ActivityID);
        if (!act) return;
        out.push({
          id: 'assigned-' + as.AssignmentID,
          severity: 'info',
          icon: 'user',
          title: T.t('Newly assigned activity'),
          text: act.ActivityTitle,
          entity: 'activity',
          entityId: act.ActivityID,
          route: '#/collaboration/' + act.CollaborationID + '?tab=activities&highlight=' + act.ActivityID,
          meta: [U.relative(as.AssignedAt)],
          date: as.AssignedAt
        });
      });
    }

    return U.sortBy(out, n => {
      const rank = { danger: 0, risk: 1, info: 2 };
      return (rank[n.severity] || 3) * 100000 + (n.date ? -U.parseDate(n.date).getTime() / 1e7 : 0);
    });
  };

  /* ------------------------------------------------------------- aggregates */
  D.facultyDistribution = function (data) {
    const ctx = D.contextData(null, data);
    return ctx.faculties.map(f => {
      const collabs = ctx.collaborations.filter(c => D.collabAssignments(c.CollaborationID, ctx).some(a => a.FacultyID === f.FacultyID));
      const activities = ctx.activities.filter(a => a.FacultyID === f.FacultyID && !D.isPotential(a));
      return {
        faculty: f,
        code: f.FacultyCode,
        name: f.FacultyName,
        collabs: collabs.length,
        activities: activities.length,
        completed: activities.filter(a => D.effectiveStatus(a) === 'COMPLETED').length,
        overdue: activities.filter(a => D.effectiveStatus(a) === 'OVERDUE').length,
        progress: activities.filter(a => U.pct(a.ProgressPercentage) !== null).length
          ? Math.round(U.sum(activities.filter(a => U.pct(a.ProgressPercentage) !== null), a => U.pct(a.ProgressPercentage)) / activities.filter(a => U.pct(a.ProgressPercentage) !== null).length)
          : null
      };
    }).filter(r => r.collabs > 0 || r.activities > 0);
  };

  D.countryDistribution = function (data) {
    const ctx = D.contextData(null, data);
    const map = new Map();
    ctx.collaborations.forEach(c => {
      const ag = D.agency(c.AgencyID, ctx);
      const country = (ag && ag.Country) || 'Not recorded';
      map.set(country, (map.get(country) || 0) + 1);
    });
    return Array.from(map.entries()).map(([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count);
  };

  D.agreementPerformance = function (data) {
    const ctx = D.contextData(null, data);
    const bucket = type => {
      const collabs = ctx.collaborations.filter(c => c.AgreementType === type);
      const acts = ctx.activities.filter(a => !D.isPotential(a) && collabs.some(c => c.CollaborationID === a.CollaborationID));
      const impl = acts.filter(a => D.isImplementation(a));
      const withProgress = impl.filter(a => U.pct(a.ProgressPercentage) !== null);
      return {
        type: type,
        count: collabs.length,
        activities: acts.length,
        implementation: impl.length,
        avgProgress: withProgress.length ? Math.round(U.sum(withProgress, a => U.pct(a.ProgressPercentage)) / withProgress.length) : null,
        completed: acts.filter(a => D.effectiveStatus(a) === 'COMPLETED').length,
        overdue: acts.filter(a => D.effectiveStatus(a) === 'OVERDUE').length
      };
    };
    return [bucket('MOU'), bucket('LOI')];
  };

  D.monthlyTrend = function (data, months) {
    const ctx = D.contextData(null, data);
    const now = new Date();
    const count = months || 12;
    const buckets = [];
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        label: U.MONTHS_SHORT[d.getMonth()],
        year: d.getFullYear(),
        completed: 0,
        reports: 0,
        started: 0
      });
    }
    const index = new Map(buckets.map(b => [b.key, b]));
    ctx.activities.filter(a => !D.isPotential(a)).forEach(a => {
      const done = U.parseDate(a.ActualCompletionDate);
      if (done) {
        const b = index.get(U.monthKey(done));
        if (b) b.completed++;
      }
      const start = U.parseDate(a.ActualStartDate || a.PlannedStartDate);
      if (start) {
        const b = index.get(U.monthKey(start));
        if (b) b.started++;
      }
    });
    ctx.reports.forEach(r => {
      const b = index.get(U.monthKey(r.ReportDate));
      if (b) b.reports++;
    });
    return buckets;
  };

  D.healthDistribution = function (data) {
    const ctx = D.contextData(null, data);
    const s = D.settings(data);
    const map = { HEALTHY: 0, ATTENTION: 0, CRITICAL: 0, INACTIVE: 0, NOT_ASSESSED: 0 };
    ctx.collaborations.forEach(c => {
      const h = D.health(c, ctx, s);
      map[h.classification] = (map[h.classification] || 0) + 1;
    });
    return map;
  };

  D.upcomingDeadlines = function (data, limit) {
    const ctx = D.contextData(null, data);
    const now = new Date();
    return U.sortBy(ctx.activities
      .filter(a => !D.isPotential(a) && a.TargetCompletionDate && D.effectiveStatus(a, now) !== 'COMPLETED')
      .map(a => {
        const collab = ctx.collaborations.find(c => c.CollaborationID === a.CollaborationID);
        const agency = collab ? D.agency(collab.AgencyID, ctx) : null;
        return {
          activity: a,
          collab: collab,
          agency: agency,
          days: U.dayDiff(a.TargetCompletionDate, now),
          status: D.effectiveStatus(a, now)
        };
      }), x => x.days, 'asc').slice(0, limit || 6);
  };

  D.collabSummary = function (collab, ctx, config, today) {
    const health = D.health(collab, ctx, config, today);
    const acts = D.collabActivities(collab.CollaborationID, ctx);
    const faculties = D.collabFaculties(collab.CollaborationID, ctx);
    const pics = D.collabPICs(collab.CollaborationID, ctx);
    const agency = D.agency(collab.AgencyID, ctx);
    return {
      collab: collab,
      agency: agency,
      health: health,
      activities: acts,
      implementationCount: acts.filter(D.isImplementation).length,
      engagementCount: acts.filter(a => a.ActivityClassification === 'ENGAGEMENT').length,
      potentialCount: acts.filter(D.isPotential).length,
      faculties: faculties,
      pics: pics,
      progress: D.collabProgress(collab.CollaborationID, ctx),
      completion: D.activityCompletion(collab.CollaborationID, ctx)
    };
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Derive = D;
})();
