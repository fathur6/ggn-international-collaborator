/* ==========================================================================
   20 — Permissions
   Pure, deny-by-default rule engine. This file is mirrored by the server
   implementation in apps-script/Permissions.gs and both are exercised by the
   same scenario matrix in tests/run.mjs.
   NOTE: client-side checks are UI affordances only. On Google Apps Script every
   mutation is re-checked server-side against the authenticated session.
   ========================================================================== */
(function () {
  'use strict';

  const P = {};

  const MATRIX = {
    SUPER_ADMIN: [
      'collab.view', 'collab.create', 'collab.edit', 'collab.archive',
      'activity.view', 'activity.create', 'activity.edit', 'activity.delete',
      'milestone.manage', 'report.submit', 'report.review',
      'agency.view', 'agency.manage',
      'user.manage', 'settings.manage', 'audit.view',
      'analytics.view', 'export.data', 'document.manage'
    ],
    FACULTY_ADMIN: [
      'collab.view', 'collab.create', 'activity.view', 'activity.create', 'activity.edit', 'activity.delete',
      'milestone.manage', 'report.submit', 'agency.view',
      'analytics.view', 'export.data', 'document.manage'
    ],
    PIC: [
      'collab.view', 'activity.view', 'activity.create', 'activity.edit',
      'milestone.manage', 'report.submit', 'agency.view',
      'export.data', 'document.manage'
    ],
    AGENCY_VIEWER: [
      'collab.view', 'activity.view', 'agency.view', 'export.data'
    ]
  };

  P.capabilitiesFor = function (role) {
    return (MATRIX[role] || []).slice();
  };

  P.has = function (session, capability) {
    if (!session || !session.role) return false;
    if (session.status && session.status !== 'ACTIVE') return false;
    return (session.capabilities || []).indexOf(capability) !== -1;
  };

  P.isInternal = function (session) {
    return !!session && session.role !== 'AGENCY_VIEWER';
  };

  P.isActive = function (session) {
    return !!session && (!session.status || session.status === 'ACTIVE') && !!MATRIX[session.role];
  };

  P.buildSession = function (user) {
    return {
      userID: user.UserID,
      fullName: user.FullName,
      email: user.Email,
      role: user.Role,
      facultyID: user.FacultyID || null,
      agencyID: user.AgencyID || null,
      status: user.Status || 'ACTIVE',
      capabilities: P.capabilitiesFor(user.Role)
    };
  };

  function activeAssignments(ctx) {
    return (ctx.collabAssignments || []).filter(a => !a.Status || a.Status === 'ACTIVE');
  }

  function collabFacultyIDs(collabID, ctx) {
    return activeAssignments(ctx)
      .filter(a => a.CollaborationID === collabID)
      .map(a => a.FacultyID)
      .filter(Boolean);
  }

  P.collabFacultyIDs = collabFacultyIDs;

  /** Set of collaboration IDs the session may read. */
  P.visibleCollaborationIDs = function (session, ctx) {
    const collabs = ctx.collaborations || [];
    const out = new Set();
    if (!P.isActive(session)) return out;

    if (session.role === 'SUPER_ADMIN') {
      collabs.forEach(c => out.add(c.CollaborationID));
      return out;
    }
    if (session.role === 'FACULTY_ADMIN') {
      collabs.forEach(c => {
        if (collabFacultyIDs(c.CollaborationID, ctx).indexOf(session.facultyID) !== -1) { out.add(c.CollaborationID); return; }
        // An instrument a faculty proposed an activity under stays visible to it.
        if ((ctx.activities || []).some(a => a.CollaborationID === c.CollaborationID && a.FacultyID === session.facultyID)) out.add(c.CollaborationID);
      });
      return out;
    }
    if (session.role === 'PIC') {
      const own = new Set();
      (ctx.activityAssignments || []).forEach(a => {
        if (a.UserID === session.userID && (!a.Status || a.Status === 'ACTIVE')) {
          const act = (ctx.activities || []).find(x => x.ActivityID === a.ActivityID);
          if (act) own.add(act.CollaborationID);
        }
      });
      activeAssignments(ctx).forEach(a => {
        if (a.UserID === session.userID) own.add(a.CollaborationID);
      });
      collabs.forEach(c => { if (own.has(c.CollaborationID)) out.add(c.CollaborationID); });
      return out;
    }
    if (session.role === 'AGENCY_VIEWER') {
      collabs.forEach(c => {
        if (c.AgencyID === session.agencyID && c.Visibility === 'EXTERNAL') out.add(c.CollaborationID);
      });
      return out;
    }
    return out;
  };

  /** Set of activity IDs the session may read. */
  P.visibleActivityIDs = function (session, ctx, visibleCollabIDs) {
    const collabs = visibleCollabIDs || P.visibleCollaborationIDs(session, ctx);
    const out = new Set();
    if (!P.isActive(session)) return out;

    (ctx.activities || []).forEach(act => {
      if (!collabs.has(act.CollaborationID)) return;
      const inCollab = true;
      if (session.role === 'SUPER_ADMIN') { out.add(act.ActivityID); return; }
      if (session.role === 'FACULTY_ADMIN') {
        if (act.FacultyID === null || act.FacultyID === undefined || act.FacultyID === '') { out.add(act.ActivityID); return; }
        if (act.FacultyID === session.facultyID) { out.add(act.ActivityID); return; }
        return;
      }
      if (session.role === 'PIC') {
        const assigned = (ctx.activityAssignments || []).some(a => a.ActivityID === act.ActivityID && a.UserID === session.userID && (!a.Status || a.Status === 'ACTIVE'));
        if (assigned) { out.add(act.ActivityID); return; }
        if (inCollab && act.FacultyID === session.facultyID) { out.add(act.ActivityID); return; }
        return;
      }
      if (session.role === 'AGENCY_VIEWER') {
        if (act.Visibility === 'EXTERNAL') out.add(act.ActivityID);
      }
    });
    return out;
  };

  P.canViewCollaboration = function (session, collab, ctx) {
    return P.visibleCollaborationIDs(session, ctx).has(collab.CollaborationID);
  };

  P.canEditCollaboration = function (session, collab) {
    if (!P.has(session, 'collab.edit')) return false;
    return session.role === 'SUPER_ADMIN';
  };

  P.isProposalTarget = function (collab) {
    if (!collab) return false;
    return ['REPORTED_SIGNED', 'VERIFIED_SIGNED', 'ACTIVE_IMPLEMENTATION', 'COMPLETED'].indexOf(collab.AgreementStatus) !== -1;
  };

  P.canCreateActivity = function (session, collab, ctx) {
    if (!P.has(session, 'activity.create')) return false;
    if (session.role === 'SUPER_ADMIN') return true;
    if (session.role === 'FACULTY_ADMIN') {
      if (!session.facultyID) return false;
      if (P.visibleCollaborationIDs(session, ctx).has(collab.CollaborationID)) return true;
      return P.isProposalTarget(collab);
    }
    if (session.role === 'PIC') return P.visibleCollaborationIDs(session, ctx).has(collab.CollaborationID);
    return false;
  };

  P.canEditActivity = function (session, activity, ctx) {
    if (!P.has(session, 'activity.edit')) return false;
    if (session.role === 'SUPER_ADMIN') return true;
    if (session.role === 'FACULTY_ADMIN') {
      if (!P.visibleCollabForActivity(session, activity, ctx)) return false;
      return activity.FacultyID === session.facultyID;
    }
    if (session.role === 'PIC') {
      const assigned = (ctx.activityAssignments || []).some(a => a.ActivityID === activity.ActivityID && a.UserID === session.userID && (!a.Status || a.Status === 'ACTIVE'));
      return assigned;
    }
    return false;
  };

  P.visibleCollabForActivity = function (session, activity, ctx) {
    return P.visibleCollaborationIDs(session, ctx).has(activity.CollaborationID);
  };

  /**
   * Faculty administrators may delete their own faculty's activities; PICs may
   * never delete. Instruments (MoU/LoI) stay PPS-controlled.
   */
  P.canDeleteActivity = function (session, activity, ctx) {
    if (!P.has(session, 'activity.delete')) return false;
    if (session.role === 'SUPER_ADMIN') return true;
    if (session.role === 'FACULTY_ADMIN') {
      if (!activity || !ctx) return false;
      if (activity.FacultyID !== session.facultyID) return false;
      return P.visibleCollabForActivity(session, activity, ctx);
    }
    return false;
  };

  P.canSubmitReport = function (session, activity, ctx) {
    if (!P.has(session, 'report.submit')) return false;
    return P.canEditActivity(session, activity, ctx);
  };

  P.canVerify = function (session, collab) {
    if (session.role !== 'SUPER_ADMIN') return false;
    return !!collab;
  };

  P.canSeeInternalNotes = function (session) {
    return P.isInternal(session);
  };

  P.agencyScoped = function (session) {
    return session.role === 'AGENCY_VIEWER';
  };

  /** Redacts internal-only entities before returning them to an agency viewer. */
  P.projectVisibility = function (session, entities, visibilityKey) {
    if (!P.agencyScoped(session)) return entities.slice();
    const key = visibilityKey || 'Visibility';
    return entities.filter(e => e[key] === 'EXTERNAL');
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Permissions = P;
})();
