/**
 * Permissions.gs — authoritative, deny-by-default authorisation rules.
 *
 * This file is deliberately pure: it never reads the spreadsheet and never
 * touches the session. Callers pass an already-authenticated session and a
 * data context. The identical rules exist client-side for UI affordances, and
 * tests/run.mjs asserts that both implementations agree.
 */

var Perm = (function () {
  'use strict';

  var MATRIX = CONFIG.ROLE_CAPABILITIES;

  function capabilitiesFor(role) {
    return (MATRIX[role] || []).slice();
  }

  function has(session, capability) {
    if (!session || !session.role) return false;
    if (session.status && session.status !== 'ACTIVE') return false;
    return (session.capabilities || []).indexOf(capability) !== -1;
  }

  function isActive(session) {
    return !!session && (!session.status || session.status === 'ACTIVE') && !!MATRIX[session.role];
  }

  function isInternal(session) {
    return !!session && session.role !== 'AGENCY_VIEWER';
  }

  function buildSession(user) {
    return {
      userID: user.UserID,
      fullName: user.FullName,
      email: user.Email,
      role: user.Role,
      facultyID: user.FacultyID || null,
      agencyID: user.AgencyID || null,
      status: user.Status || 'ACTIVE',
      capabilities: capabilitiesFor(user.Role)
    };
  }

  function activeAssignments(ctx) {
    return (ctx.collabAssignments || []).filter(function (a) { return !a.Status || a.Status === 'ACTIVE'; });
  }

  function collabFacultyIDs(collabID, ctx) {
    var out = [];
    activeAssignments(ctx).forEach(function (a) {
      if (a.CollaborationID === collabID && a.FacultyID) out.push(a.FacultyID);
    });
    return out;
  }

  function visibleCollaborationIDs(session, ctx) {
    var out = {};
    if (!isActive(session)) return new Set();
    var collabs = ctx.collaborations || [];

    if (session.role === 'SUPER_ADMIN') {
      collabs.forEach(function (c) { out[c.CollaborationID] = true; });
      return new Set(Object.keys(out));
    }

    if (session.role === 'FACULTY_ADMIN') {
      collabs.forEach(function (c) {
        if (collabFacultyIDs(c.CollaborationID, ctx).indexOf(session.facultyID) !== -1) {
          out[c.CollaborationID] = true;
          return;
        }
        // A faculty that proposed an activity under an institutional instrument
        // keeps sight of that instrument.
        if ((ctx.activities || []).some(function (act) {
          return act.CollaborationID === c.CollaborationID && act.FacultyID === session.facultyID;
        })) out[c.CollaborationID] = true;
      });
      return new Set(Object.keys(out));
    }

    if (session.role === 'PIC') {
      var own = {};
      (ctx.activityAssignments || []).forEach(function (a) {
        if (a.UserID !== session.userID) return;
        if (a.Status && a.Status !== 'ACTIVE') return;
        (ctx.activities || []).forEach(function (act) {
          if (act.ActivityID === a.ActivityID) own[act.CollaborationID] = true;
        });
      });
      activeAssignments(ctx).forEach(function (a) {
        if (a.UserID === session.userID) own[a.CollaborationID] = true;
      });
      collabs.forEach(function (c) { if (own[c.CollaborationID]) out[c.CollaborationID] = true; });
      return new Set(Object.keys(out));
    }

    if (session.role === 'AGENCY_VIEWER') {
      collabs.forEach(function (c) {
        if (c.AgencyID === session.agencyID && c.Visibility === 'EXTERNAL') out[c.CollaborationID] = true;
      });
      return new Set(Object.keys(out));
    }

    return new Set();
  }

  function visibleActivityIDs(session, ctx, visibleCollabIDs) {
    var collabs = visibleCollabIDs || visibleCollaborationIDs(session, ctx);
    var out = {};
    if (!isActive(session)) return new Set();

    (ctx.activities || []).forEach(function (act) {
      if (!collabs.has(act.CollaborationID)) return;

      if (session.role === 'SUPER_ADMIN') { out[act.ActivityID] = true; return; }

      if (session.role === 'FACULTY_ADMIN') {
        if (!act.FacultyID || act.FacultyID === session.facultyID) out[act.ActivityID] = true;
        return;
      }

      if (session.role === 'PIC') {
        var assigned = (ctx.activityAssignments || []).some(function (a) {
          return a.ActivityID === act.ActivityID && a.UserID === session.userID && (!a.Status || a.Status === 'ACTIVE');
        });
        if (assigned) { out[act.ActivityID] = true; return; }
        if (act.FacultyID === session.facultyID) out[act.ActivityID] = true;
        return;
      }

      if (session.role === 'AGENCY_VIEWER') {
        if (act.Visibility === 'EXTERNAL') out[act.ActivityID] = true;
      }
    });
    return new Set(Object.keys(out));
  }

  function visibleCollabForActivity(session, activity, ctx) {
    return visibleCollaborationIDs(session, ctx).has(activity.CollaborationID);
  }

  function canEditCollaboration(session, collab) {
    return has(session, 'collab.edit') && session.role === 'SUPER_ADMIN';
  }

  /**
   * A signed instrument any faculty may propose an activity under, even when the
   * instrument itself belongs to another faculty or to PPS.
   */
  function isProposalTarget(collab) {
    if (!collab) return false;
    return (CONFIG.AGREEMENT_SIGNED_STATUSES || []).indexOf(collab.AgreementStatus) !== -1;
  }

  function canCreateActivity(session, collab, ctx) {
    if (!has(session, 'activity.create')) return false;
    if (session.role === 'SUPER_ADMIN') return true;
    if (session.role === 'FACULTY_ADMIN') {
      if (!session.facultyID) return false;
      if (visibleCollaborationIDs(session, ctx).has(collab.CollaborationID)) return true;
      return isProposalTarget(collab);
    }
    if (session.role === 'PIC') return visibleCollaborationIDs(session, ctx).has(collab.CollaborationID);
    return false;
  }

  function canEditActivity(session, activity, ctx) {
    if (!has(session, 'activity.edit')) return false;
    if (session.role === 'SUPER_ADMIN') return true;
    if (session.role === 'FACULTY_ADMIN') {
      if (!visibleCollabForActivity(session, activity, ctx)) return false;
      return activity.FacultyID === session.facultyID;
    }
    if (session.role === 'PIC') {
      return (ctx.activityAssignments || []).some(function (a) {
        return a.ActivityID === activity.ActivityID && a.UserID === session.userID && (!a.Status || a.Status === 'ACTIVE');
      });
    }
    return false;
  }

  function canDeleteActivity(session, activity, ctx) {
    if (!has(session, 'activity.delete')) return false;
    if (session.role === 'SUPER_ADMIN') return true;
    if (session.role === 'FACULTY_ADMIN') {
      if (!activity || !ctx) return false;
      if (activity.FacultyID !== session.facultyID) return false;
      return visibleCollabForActivity(session, activity, ctx);
    }
    return false;
  }

  function canSubmitReport(session, activity, ctx) {
    if (!has(session, 'report.submit')) return false;
    return canEditActivity(session, activity, ctx);
  }

  function canVerify(session) {
    return session.role === 'SUPER_ADMIN';
  }

  /**
   * Server-side projection: returns only what this session may read.
   * Agency viewers additionally lose every INTERNAL report and document.
   */
  function projectData(session, data) {
    var empty = {
      agencies: [], collaborations: [], faculties: [], users: [], collabAssignments: [],
      activityAssignments: [], activities: [], milestones: [], reports: [], documents: [],
      auditLogs: [], settings: {}
    };
    if (!isActive(session)) return empty;

    var ctx = {
      collaborations: data.collaborations || [],
      activities: data.activities || [],
      collabAssignments: data.collabAssignments || [],
      activityAssignments: data.activityAssignments || []
    };

    var collabIDs = visibleCollaborationIDs(session, ctx);
    var activityIDs = visibleActivityIDs(session, ctx, collabIDs);

    var collabs = (data.collaborations || []).filter(function (c) { return collabIDs.has(c.CollaborationID); });
    var activities = (data.activities || []).filter(function (a) { return activityIDs.has(a.ActivityID); });
    // Partners are the shared opportunity register: every internal user sees all
    // of them, including faculties with no collaboration of their own yet. Only a
    // partner account stays limited to its own agency.
    var agencies = session.role === 'AGENCY_VIEWER'
      ? (data.agencies || []).filter(function (a) { return a.AgencyID === session.agencyID; })
      : (data.agencies || []);

    var reports = (data.reports || []).filter(function (r) { return activityIDs.has(r.ActivityID); });
    var documents = (data.documents || []).filter(function (d) {
      return (d.EntityType === 'COLLABORATION' && collabIDs.has(d.EntityID)) ||
        (d.EntityType === 'ACTIVITY' && activityIDs.has(d.EntityID));
    });

    if (session.role === 'AGENCY_VIEWER') {
      reports = reports.filter(function (r) { return r.Visibility === 'EXTERNAL'; });
      documents = documents.filter(function (d) { return d.Visibility === 'EXTERNAL'; });
    }

    var users = session.role === 'AGENCY_VIEWER' ? [] : (data.users || []).map(function (u) {
      return {
        UserID: u.UserID, FullName: u.FullName, Email: u.Email, Role: u.Role,
        FacultyID: u.FacultyID, AgencyID: u.AgencyID, Status: u.Status, LastLogin: u.LastLogin,
        CreatedAt: u.CreatedAt, UpdatedAt: u.UpdatedAt
      };
    });

    return {
      agencies: agencies,
      collaborations: collabs,
      faculties: (data.faculties || []).slice(),
      users: users,
      collabAssignments: (data.collabAssignments || []).filter(function (a) { return collabIDs.has(a.CollaborationID); }),
      activityAssignments: (data.activityAssignments || []).filter(function (a) { return activityIDs.has(a.ActivityID); }),
      activities: activities,
      milestones: (data.milestones || []).filter(function (m) { return activityIDs.has(m.ActivityID); }),
      reports: reports,
      documents: documents,
      auditLogs: session.role === 'SUPER_ADMIN' ? (data.auditLogs || []).slice(0, 200) : [],
      settings: data.settings || {}
    };
  }

  function assertCapability(session, capability) {
    if (!isActive(session)) {
      var unauth = new Error('Your account is not active or is not registered for this workspace.');
      unauth.code = 'UNAUTHENTICATED';
      throw unauth;
    }
    if (capability && !has(session, capability)) {
      var forbidden = new Error('Your role does not permit this action.');
      forbidden.code = 'FORBIDDEN';
      throw forbidden;
    }
  }

  return {
    capabilitiesFor: capabilitiesFor,
    has: has,
    isActive: isActive,
    isInternal: isInternal,
    buildSession: buildSession,
    collabFacultyIDs: collabFacultyIDs,
    visibleCollaborationIDs: visibleCollaborationIDs,
    visibleActivityIDs: visibleActivityIDs,
    visibleCollabForActivity: visibleCollabForActivity,
    canEditCollaboration: canEditCollaboration,
    canCreateActivity: canCreateActivity,
    isProposalTarget: isProposalTarget,
    canEditActivity: canEditActivity,
    canDeleteActivity: canDeleteActivity,
    canSubmitReport: canSubmitReport,
    canVerify: canVerify,
    projectData: projectData,
    assertCapability: assertCapability
  };
})();
