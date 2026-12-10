/* ==========================================================================
   40 — Demo adapter (localStorage)
   Interface-compatible with the Google Apps Script adapter so the entire UI
   runs unchanged against the live database. Demo mode is explicitly labelled
   in the UI and is never a substitute for server-side authorisation.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const P = window.SCCC.Permissions;
  const D = window.SCCC.Derive;

  // Bump when the demo seed shape changes; stale local data is discarded.
  const SCHEMA = 4;
  const COLLECTIONS = ['agencies', 'collaborations', 'faculties', 'users', 'collabAssignments', 'activityAssignments', 'activities', 'milestones', 'reports', 'documents', 'auditLogs'];

  function store() {
    return window.localStorage;
  }

  function readRaw() {
    try {
      const txt = store().getItem(C.APP.storageKey);
      if (!txt) return null;
      const parsed = JSON.parse(txt);
      if (!parsed || parsed.schema !== SCHEMA) return null;
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function writeRaw(state) {
    store().setItem(C.APP.storageKey, JSON.stringify(state));
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function mergeSeed() {
    const seed = clone(window.SCCC_SEED || {});
    const extra = clone(window.SCCC_DEMO_EXTRA || {});
    const state = {
      schema: SCHEMA,
      revision: 1,
      updatedAt: U.nowIso(),
      demoOverlay: true,
      settings: Object.assign({}, seed.settings || {}, extra.settings || {})
    };
    COLLECTIONS.forEach(k => { state[k] = (seed[k] || []).slice(); });
    ['agencies', 'collaborations', 'collabAssignments', 'activities', 'activityAssignments', 'milestones', 'reports', 'documents'].forEach(k => {
      state[k] = state[k].concat((extra[k] || []).slice());
    });
    (extra.users || []).forEach(u => { if (!state.users.some(x => x.UserID === u.UserID)) state.users.push(u); });
    state.auditLogs = (seed.auditLogs || []).slice();
    return state;
  }

  function ensure() {
    let state = readRaw();
    if (!state) {
      state = mergeSeed();
      writeRaw(state);
    }
    return state;
  }

  function bump(state, audit) {
    state.revision = (state.revision || 1) + 1;
    state.updatedAt = U.nowIso();
    if (audit) {
      state.auditLogs = state.auditLogs || [];
      state.auditLogs.unshift(Object.assign({
        LogID: U.uid('LOG'),
        Timestamp: U.nowIso(),
        UserID: audit.session ? audit.session.userID : null,
        UserEmail: audit.session ? audit.session.email : null
      }, audit.entry));
      if (state.auditLogs.length > 400) state.auditLogs.length = 400;
    }
    writeRaw(state);
  }

  function fail(message, code) {
    const err = new Error(message);
    err.code = code || 'ERROR';
    throw err;
  }

  function requireSession(session, capability) {
    if (!P.isActive(session)) fail('Your account is not active or is not registered for this workspace.', 'UNAUTHENTICATED');
    if (capability && !P.has(session, capability)) fail('Your role does not permit this action.', 'FORBIDDEN');
  }

  function scopeState(state) {
    if (state.demoOverlay !== false) return state;
    const scoped = Object.assign({}, state);
    ['agencies', 'collaborations', 'activities', 'reports', 'documents', 'milestones'].forEach(key => {
      scoped[key] = (state[key] || []).filter(r => !r.IsDemoExtra);
    });
    return scoped;
  }

  function project(fullState, session) {
    const state = scopeState(fullState);
    const ctx = D.contextData(session, state);
    if (!session || !P.isActive(session)) {
      return {
        session: null,
        data: emptyData(),
        revision: state.revision,
        updatedAt: state.updatedAt
      };
    }

    const collabIDs = P.visibleCollaborationIDs(session, ctx);
    const activityIDs = P.visibleActivityIDs(session, ctx, collabIDs);
    const collabs = state.collaborations.filter(c => collabIDs.has(c.CollaborationID));
    const activities = state.activities.filter(a => activityIDs.has(a.ActivityID));
    const collabAssignmentRows = state.collabAssignments.filter(a => collabIDs.has(a.CollaborationID));
    const activityAssignmentRows = state.activityAssignments.filter(a => activityIDs.has(a.ActivityID));

    // Same rule as the server: every internal role sees the whole partner
    // register so a faculty without records can still start a collaboration.
    const agencies = session.role === 'AGENCY_VIEWER'
      ? state.agencies.filter(a => a.AgencyID === session.agencyID)
      : state.agencies;

    let reports = state.reports.filter(r => activityIDs.has(r.ActivityID));
    let documents = state.documents.filter(d => (d.EntityType === 'COLLABORATION' && collabIDs.has(d.EntityID)) || (d.EntityType === 'ACTIVITY' && activityIDs.has(d.EntityID)));
    if (session.role === 'AGENCY_VIEWER') {
      reports = P.projectVisibility(session, reports);
      documents = P.projectVisibility(session, documents);
    }

    const users = session.role === 'AGENCY_VIEWER'
      ? []
      : state.users.map(u => ({
        UserID: u.UserID, FullName: u.FullName, Email: u.Email, Role: u.Role,
        FacultyID: u.FacultyID, AgencyID: u.AgencyID, Status: u.Status, LastLogin: u.LastLogin,
        CreatedAt: u.CreatedAt, UpdatedAt: u.UpdatedAt, IsDemo: u.IsDemo
      }));

    const settings = Object.assign({}, state.settings);
    if (session.role === 'AGENCY_VIEWER') {
      settings.PollIntervalSeconds = settings.PollIntervalSeconds;
    }

    return {
      session: session,
      data: {
        agencies: clone(agencies),
        collaborations: clone(collabs),
        faculties: clone(state.faculties),
        users: clone(users),
        collabAssignments: clone(collabAssignmentRows),
        activityAssignments: clone(activityAssignmentRows),
        activities: clone(activities),
        milestones: clone(state.milestones.filter(m => activityIDs.has(m.ActivityID))),
        reports: clone(reports),
        documents: clone(documents),
        auditLogs: session.role === 'SUPER_ADMIN' ? clone((state.auditLogs || []).slice(0, 120)) : [],
        settings: settings
      },
      revision: state.revision,
      updatedAt: state.updatedAt,
      demoOverlay: !!state.demoOverlay,
      demoUsers: state.users.filter(u => u.Status === 'ACTIVE').map(u => ({
        UserID: u.UserID, FullName: u.FullName, Role: u.Role, FacultyID: u.FacultyID,
        AgencyID: u.AgencyID, Email: u.Email
      }))
    };
  }

  function emptyData() {
    return {
      agencies: [], collaborations: [], faculties: [], users: [], collabAssignments: [],
      activityAssignments: [], activities: [], milestones: [], reports: [], documents: [],
      auditLogs: [], settings: {}
    };
  }

  const Demo = {};

  Demo.kind = 'demo';

  Demo.available = function () {
    return typeof window !== 'undefined' && !!window.localStorage;
  };

  Demo.init = function () { ensure(); };

  Demo.bootstrap = function (opts) {
    const options = opts || {};
    const state = ensure();
    let user = null;
    if (options.userID) {
      // Deny by default: a requested identity that no longer exists gets no session.
      user = state.users.find(u => u.UserID === options.userID) || null;
      if (!user) return Promise.resolve(project(state, null));
    } else {
      user = state.users.find(u => u.Role === 'SUPER_ADMIN' && u.Status === 'ACTIVE') || null;
    }
    const session = user ? P.buildSession(user) : null;
    return Promise.resolve(project(state, session));
  };

  Demo.revision = function () {
    const state = ensure();
    return Promise.resolve({ revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.setDemoOverlay = function (enabled) {
    const state = ensure();
    state.demoOverlay = !!enabled;
    bump(state, null);
    return Promise.resolve({ demoOverlay: state.demoOverlay, revision: state.revision });
  };

  Demo.reset = function (opts) {
    const options = opts || {};
    try { store().removeItem(C.APP.storageKey); } catch (err) { /* ignore */ }
    const state = mergeSeed();
    if (options.keepDemoOff) state.demoOverlay = false;
    writeRaw(state);
    return Promise.resolve({ ok: true, revision: state.revision });
  };

  /* ------------------------------------------------------------- agencies */
  Demo.saveAgency = function (session, input) {
    requireSession(session, 'agency.manage');
    const state = ensure();
    if (!input || !String(input.AgencyName || '').trim()) fail('Agency name is required.', 'VALIDATION');

    const existing = input.AgencyID ? state.agencies.find(a => a.AgencyID === input.AgencyID) : null;
    if (input.AgencyID && !existing) fail('Agency not found.', 'NOT_FOUND');
    if (existing && input.Version !== undefined && Number(input.Version) !== Number(existing.Version)) {
      fail('This agency was updated by another user. Reload and try again.', 'VERSION_CONFLICT');
    }

    const now = U.nowIso();
    const record = Object.assign({}, existing || {}, input, {
      AgencyID: existing ? existing.AgencyID : (input.AgencyID || U.uid('AGY')),
      AgencyName: String(input.AgencyName).trim(),
      Status: input.Status || (existing ? existing.Status : 'ACTIVE'),
      UpdatedAt: now,
      Version: existing ? Number(existing.Version || 1) + 1 : 1,
      CreatedAt: existing ? existing.CreatedAt : now,
      IsDemo: existing ? !!existing.IsDemo : !!input.IsDemo
    });

    if (existing) {
      state.agencies = state.agencies.map(a => a.AgencyID === record.AgencyID ? record : a);
    } else {
      state.agencies.push(record);
    }
    bump(state, {
      session,
      entry: {
        Action: existing ? 'AGENCY_UPDATE' : 'AGENCY_CREATE',
        EntityType: 'AGENCY', EntityID: record.AgencyID,
        PreviousValue: existing ? JSON.stringify({ name: existing.AgencyName, type: existing.AgencyType, country: existing.Country, status: existing.Status }) : null,
        NewValue: JSON.stringify({ name: record.AgencyName, type: record.AgencyType, country: record.Country, status: record.Status })
      }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.archiveAgency = function (session, agencyID) {
    requireSession(session, 'agency.manage');
    const state = ensure();
    const existing = state.agencies.find(a => a.AgencyID === agencyID);
    if (!existing) fail('Agency not found.', 'NOT_FOUND');
    existing.Status = existing.Status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    existing.UpdatedAt = U.nowIso();
    existing.Version = Number(existing.Version || 1) + 1;
    bump(state, {
      session,
      entry: { Action: 'AGENCY_STATUS', EntityType: 'AGENCY', EntityID: agencyID, PreviousValue: null, NewValue: existing.Status }
    });
    return Promise.resolve({ record: clone(existing), revision: state.revision, updatedAt: state.updatedAt });
  };

  /* -------------------------------------------------------- collaborations */
  function syncCollabAssignments(state, collabID, facultyIDs, session) {
    const now = U.nowIso();
    const wanted = U.unique(facultyIDs || []);
    state.collabAssignments = state.collabAssignments.filter(a => {
      if (a.CollaborationID !== collabID) return true;
      if (a.AssignmentRole !== 'LEAD_FACULTY' && a.AssignmentRole !== 'PARTICIPATING_FACULTY') return true;
      return wanted.indexOf(a.FacultyID) !== -1;
    });
    wanted.forEach(fid => {
      const exists = state.collabAssignments.some(a => a.CollaborationID === collabID && a.FacultyID === fid);
      if (!exists) {
        state.collabAssignments.push({
          AssignmentID: U.uid('CAS'), CollaborationID: collabID, FacultyID: fid,
          UserID: null, AssignmentRole: 'PARTICIPATING_FACULTY',
          AssignedBy: session ? session.userID : null, AssignedAt: now, Status: 'ACTIVE'
        });
      }
    });
  }

  Demo.saveCollaboration = function (session, input) {
    // Mirrors Collaborations.gs: faculty administrators may create an instrument
    // for their own faculty, but only PPS may edit one.
    const isCreate = !(input && input.CollaborationID);
    requireSession(session, isCreate ? 'collab.create' : 'collab.edit');
    const selfService = session.role === 'FACULTY_ADMIN' && isCreate;
    if (session.role !== 'SUPER_ADMIN' && !selfService) {
      fail('Only super administrators may edit collaboration instruments.', 'FORBIDDEN');
    }
    if (selfService && !session.facultyID) fail('Your account is not attached to a faculty.', 'FORBIDDEN');
    const state = ensure();
    if (!input || !String(input.CollaborationTitle || '').trim()) fail('Collaboration title is required.', 'VALIDATION');
    if (!input.AgencyID || !state.agencies.some(a => a.AgencyID === input.AgencyID)) fail('A valid agency is required.', 'VALIDATION');
    if (!C.AGREEMENT_TYPES[input.AgreementType]) fail('Agreement type is invalid.', 'VALIDATION');

    const existing = input.CollaborationID ? state.collaborations.find(c => c.CollaborationID === input.CollaborationID) : null;
    if (input.CollaborationID && !existing) fail('Collaboration not found.', 'NOT_FOUND');
    if (existing && input.Version !== undefined && Number(input.Version) !== Number(existing.Version)) {
      fail('This collaboration was updated by another user. Reload and try again.', 'VERSION_CONFLICT');
    }

    const signing = U.parseDate(input.SigningDate);
    const expiry = U.parseDate(input.ExpiryDate);
    if (signing && expiry && expiry < signing) fail('Expiry date cannot precede the signing date.', 'VALIDATION');

    if (selfService) {
      // Approval, verification, signing dates and sharing stay with PPS.
      input = Object.assign({}, input, {
        FacultyIDs: [session.facultyID],
        AgreementStatus: ['DRAFTING', 'EXPLORATORY', 'PENDING_SIGNATURE'].indexOf(input.AgreementStatus) !== -1 ? input.AgreementStatus : 'DRAFTING',
        VerificationStatus: 'PENDING_VERIFICATION',
        Visibility: 'INTERNAL',
        SigningDate: '',
        EffectiveDate: ''
      });
    }

    const now = U.nowIso();
    const record = Object.assign({}, existing || {}, input, {
      CollaborationID: existing ? existing.CollaborationID : (input.CollaborationID || U.uid('COL')),
      CollaborationTitle: String(input.CollaborationTitle).trim(),
      Visibility: input.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
      UpdatedAt: now,
      Version: existing ? Number(existing.Version || 1) + 1 : 1,
      CreatedAt: existing ? existing.CreatedAt : now,
      CreatedBy: existing ? existing.CreatedBy : session.userID,
      IsDemo: existing ? !!existing.IsDemo : !!input.IsDemo
    });
    delete record.FacultyIDs;

    if (existing) {
      state.collaborations = state.collaborations.map(c => c.CollaborationID === record.CollaborationID ? record : c);
    } else {
      state.collaborations.push(record);
    }
    if (input.FacultyIDs) syncCollabAssignments(state, record.CollaborationID, input.FacultyIDs, session);

    bump(state, {
      session,
      entry: {
        Action: existing ? 'COLLABORATION_UPDATE' : 'COLLABORATION_CREATE',
        EntityType: 'COLLABORATION', EntityID: record.CollaborationID,
        PreviousValue: existing ? JSON.stringify({ status: existing.AgreementStatus, verification: existing.VerificationStatus, title: existing.CollaborationTitle }) : null,
        NewValue: JSON.stringify({ status: record.AgreementStatus, verification: record.VerificationStatus, title: record.CollaborationTitle })
      }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  /* -------------------------------------------------------------- activities */
  function syncActivityAssignments(state, activityID, userIDs, session) {
    const now = U.nowIso();
    const wanted = U.unique(userIDs || []);
    state.activityAssignments = state.activityAssignments.filter(a => {
      if (a.ActivityID !== activityID) return true;
      return wanted.indexOf(a.UserID) !== -1;
    });
    wanted.forEach(uid => {
      const exists = state.activityAssignments.some(a => a.ActivityID === activityID && a.UserID === uid);
      if (!exists) {
        state.activityAssignments.push({
          AssignmentID: U.uid('AAS'), ActivityID: activityID, UserID: uid,
          AssignmentRole: 'OWNER', AssignedAt: now, Status: 'ACTIVE'
        });
      }
    });
  }

  Demo.proposalTargets = function (session, agencyID) {
    requireSession(session, 'activity.create');
    const state = ensure();
    const targets = state.collaborations
      .filter(c => c.AgencyID === agencyID && P.isProposalTarget(c))
      .map(c => ({
        CollaborationID: c.CollaborationID,
        CollaborationTitle: c.CollaborationTitle,
        AgreementType: c.AgreementType,
        AgreementStatus: c.AgreementStatus,
        VerificationStatus: c.VerificationStatus,
        ExpiryDate: c.ExpiryDate || ''
      }));
    return Promise.resolve({ targets: targets });
  };

  Demo.saveActivity = function (session, input) {
    const state = ensure();
    const existing = input && input.ActivityID ? state.activities.find(a => a.ActivityID === input.ActivityID) : null;
    const ctx = D.contextData(session, state);

    if (existing) {
      requireSession(session, 'activity.edit');
      if (!P.canEditActivity(session, existing, ctx)) fail('You may only edit activities assigned to your scope.', 'FORBIDDEN');
      if (input.Version !== undefined && Number(input.Version) !== Number(existing.Version)) {
        fail('This activity was updated by another user. Reload and try again.', 'VERSION_CONFLICT');
      }
    } else {
      requireSession(session, 'activity.create');
      const collab = state.collaborations.find(c => c.CollaborationID === input.CollaborationID);
      if (!collab) fail('Collaboration not found.', 'NOT_FOUND');
      if (!P.canCreateActivity(session, collab, ctx)) fail('You may not add activities to this collaboration.', 'FORBIDDEN');
      if (session.role === 'FACULTY_ADMIN' && input.FacultyID !== session.facultyID) {
        fail('Faculty administrators may only create activities for their own faculty.', 'FORBIDDEN');
      }
    }

    if (!input || !String(input.ActivityTitle || '').trim()) fail('Activity title is required.', 'VALIDATION');
    if (!C.ACTIVITY_STATUS[input.ActivityStatus]) fail('Activity status is invalid.', 'VALIDATION');
    if (!C.ACTIVITY_CLASSIFICATION[input.ActivityClassification]) fail('Activity classification is invalid.', 'VALIDATION');
    const hasProgress = input.ProgressPercentage !== null && input.ProgressPercentage !== undefined && input.ProgressPercentage !== '';
    const rawProgress = hasProgress ? Number(input.ProgressPercentage) : null;
    if (hasProgress && (isNaN(rawProgress) || rawProgress < 0 || rawProgress > 100)) {
      fail('Progress must be between 0 and 100.', 'VALIDATION');
    }
    const progress = hasProgress ? Math.round(rawProgress) : null;
    const planned = U.parseDate(input.PlannedStartDate);
    const target = U.parseDate(input.TargetCompletionDate);
    if (planned && target && target < planned) fail('Target date cannot precede the planned start date.', 'VALIDATION');

    const now = U.nowIso();
    const record = Object.assign({}, existing || {}, input, {
      ActivityID: existing ? existing.ActivityID : (input.ActivityID || U.uid('ACT')),
      ActivityTitle: String(input.ActivityTitle).trim(),
      ProgressPercentage: hasProgress ? progress : null,
      Visibility: input.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
      UpdatedAt: now,
      Version: existing ? Number(existing.Version || 1) + 1 : 1,
      CreatedAt: existing ? existing.CreatedAt : now,
      CreatedBy: existing ? existing.CreatedBy : session.userID,
      IsDemo: existing ? !!existing.IsDemo : !!input.IsDemo
    });
    if (record.ProgressPercentage === 100 && !record.ActualCompletionDate) record.ActualCompletionDate = U.today();
    if (record.ProgressPercentage === 100) record.ActivityStatus = 'COMPLETED';
    delete record.PICUserIDs;

    if (existing) {
      state.activities = state.activities.map(a => a.ActivityID === record.ActivityID ? record : a);
    } else {
      state.activities.push(record);
    }
    if (Array.isArray(input.PICUserIDs)) {
      if (session.role === 'AGENCY_VIEWER') fail('External agency accounts are read-only.', 'FORBIDDEN');
      syncActivityAssignments(state, record.ActivityID, input.PICUserIDs, session);
    }

    bump(state, {
      session,
      entry: {
        Action: existing ? 'ACTIVITY_UPDATE' : 'ACTIVITY_CREATE',
        EntityType: 'ACTIVITY', EntityID: record.ActivityID,
        PreviousValue: existing ? JSON.stringify({ status: existing.ActivityStatus, progress: existing.ProgressPercentage, target: existing.TargetCompletionDate }) : null,
        NewValue: JSON.stringify({ status: record.ActivityStatus, progress: record.ProgressPercentage, target: record.TargetCompletionDate })
      }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.deleteActivity = function (session, activityID) {
    const state = ensure();
    const activity = state.activities.find(a => a.ActivityID === activityID);
    if (!activity) fail('Activity not found.', 'NOT_FOUND');
    requireSession(session, 'activity.delete');
    if (!P.canDeleteActivity(session, activity, D.contextData(session, state))) {
      fail('You may only delete activities assigned to your own faculty.', 'FORBIDDEN');
    }
    state.activities = state.activities.filter(a => a.ActivityID !== activityID);
    state.milestones = state.milestones.filter(m => m.ActivityID !== activityID);
    state.activityAssignments = state.activityAssignments.filter(a => a.ActivityID !== activityID);
    bump(state, {
      session,
      entry: { Action: 'ACTIVITY_DELETE', EntityType: 'ACTIVITY', EntityID: activityID, PreviousValue: JSON.stringify({ title: activity.ActivityTitle }), NewValue: null }
    });
    return Promise.resolve({ ok: true, revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.saveDocument = function (session, input) {
    requireSession(session, 'document.manage');
    const state = ensure();
    if (!String(input.DocumentTitle || '').trim()) fail('Document title is required.', 'VALIDATION');
    if (!U.safeUrl(input.DocumentURL)) fail('A valid document URL is required.', 'VALIDATION');
    const record = {
      DocumentID: input.DocumentID || U.uid('DOC'),
      EntityType: input.EntityType || 'COLLABORATION',
      EntityID: input.EntityID,
      DocumentTitle: String(input.DocumentTitle).trim(),
      DocumentCategory: input.DocumentCategory || 'OTHER',
      DriveFileID: input.DriveFileID || null,
      DocumentURL: U.safeUrl(input.DocumentURL),
      Visibility: input.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
      UploadedBy: session.userID,
      UploadedAt: U.nowIso(),
      IsDemo: state.source === 'demo'
    };
    state.documents.unshift(record);
    bump(state, {
      session,
      entry: { Action: 'DOCUMENT_ADD', EntityType: 'DOCUMENT', EntityID: record.DocumentID, PreviousValue: null, NewValue: JSON.stringify({ title: record.DocumentTitle, visibility: record.Visibility }) }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.saveMilestone = function (session, input) {
    const state = ensure();
    const activity = state.activities.find(a => a.ActivityID === input.ActivityID);
    if (!activity) fail('Activity not found.', 'NOT_FOUND');
    requireSession(session, 'milestone.manage');
    if (!P.canEditActivity(session, activity, D.contextData(session, state))) fail('You may not edit milestones for this activity.', 'FORBIDDEN');
    if (!String(input.MilestoneTitle || '').trim()) fail('Milestone title is required.', 'VALIDATION');
    if (!C.ACTIVITY_STATUS[input.MilestoneStatus]) fail('Milestone status is invalid.', 'VALIDATION');

    const existing = input.MilestoneID ? state.milestones.find(m => m.MilestoneID === input.MilestoneID) : null;
    const record = Object.assign({}, existing || {}, input, {
      MilestoneID: existing ? existing.MilestoneID : (input.MilestoneID || U.uid('MS')),
      MilestoneTitle: String(input.MilestoneTitle).trim(),
      Weight: U.num(input.Weight, 0)
    });
    if (existing) {
      state.milestones = state.milestones.map(m => m.MilestoneID === record.MilestoneID ? record : m);
    } else {
      state.milestones.push(record);
    }
    bump(state, {
      session,
      entry: { Action: 'MILESTONE_SAVE', EntityType: 'MILESTONE', EntityID: record.MilestoneID, PreviousValue: existing ? JSON.stringify(existing) : null, NewValue: JSON.stringify({ title: record.MilestoneTitle, status: record.MilestoneStatus }) }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.deleteMilestone = function (session, milestoneID) {
    const state = ensure();
    const ms = state.milestones.find(m => m.MilestoneID === milestoneID);
    if (!ms) fail('Milestone not found.', 'NOT_FOUND');
    const activity = state.activities.find(a => a.ActivityID === ms.ActivityID);
    requireSession(session, 'milestone.manage');
    if (!activity || !P.canEditActivity(session, activity, D.contextData(session, state))) fail('Not permitted.', 'FORBIDDEN');
    state.milestones = state.milestones.filter(m => m.MilestoneID !== milestoneID);
    bump(state, { session, entry: { Action: 'MILESTONE_DELETE', EntityType: 'MILESTONE', EntityID: milestoneID, PreviousValue: JSON.stringify(ms), NewValue: null } });
    return Promise.resolve({ ok: true, revision: state.revision, updatedAt: state.updatedAt });
  };

  /* ------------------------------------------------------------ reports */
  Demo.submitReport = function (session, input) {
    const state = ensure();
    const activity = state.activities.find(a => a.ActivityID === input.ActivityID);
    if (!activity) fail('Activity not found.', 'NOT_FOUND');
    requireSession(session, 'report.submit');
    if (!P.canSubmitReport(session, activity, D.contextData(session, state))) fail('You may only report on activities in your scope.', 'FORBIDDEN');
    if (!U.parseDate(input.ReportDate)) fail('Reporting date is required.', 'VALIDATION');
    const progress = U.pct(input.ProgressPercentage);
    if (progress === null) fail('Completion percentage is required.', 'VALIDATION');
    if (!String(input.ProgressDescription || '').trim()) fail('Progress description is required.', 'VALIDATION');
    if (input.RevisedTargetDate && U.parseDate(input.RevisedTargetDate) < U.parseDate(input.ReportDate)) {
      fail('Revised target date cannot precede the reporting date.', 'VALIDATION');
    }

    const report = {
      ReportID: U.uid('RPT'),
      ActivityID: activity.ActivityID,
      ReportDate: U.toIsoDate(input.ReportDate),
      ProgressPercentage: progress,
      ProgressDescription: String(input.ProgressDescription).trim(),
      Achievements: input.Achievements || '',
      Challenges: input.Challenges || '',
      CorrectiveActions: input.CorrectiveActions || '',
      NextAction: input.NextAction || '',
      RevisedTargetDate: input.RevisedTargetDate ? U.toIsoDate(input.RevisedTargetDate) : null,
      EvidenceURL: U.safeUrl(input.EvidenceURL),
      ReportedBy: session.userID,
      Visibility: input.Visibility === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL',
      CreatedAt: U.nowIso(),
      IsDemo: !!activity.IsDemo
    };
    state.reports.unshift(report);

    const updated = Object.assign({}, activity, {
      ProgressPercentage: progress,
      ActivityStatus: progress === 100 ? 'COMPLETED' : (activity.ActivityStatus === 'NOT_STARTED' ? 'IN_PROGRESS' : activity.ActivityStatus),
      ActualStartDate: activity.ActualStartDate || report.ReportDate,
      ActualCompletionDate: progress === 100 ? (activity.ActualCompletionDate || report.ReportDate) : activity.ActualCompletionDate,
      UpdatedAt: U.nowIso(),
      Version: Number(activity.Version || 1) + 1
    });
    if (input.RevisedTargetDate) updated.TargetCompletionDate = report.RevisedTargetDate;
    state.activities = state.activities.map(a => a.ActivityID === updated.ActivityID ? updated : a);

    bump(state, {
      session,
      entry: {
        Action: 'REPORT_SUBMIT', EntityType: 'ACTIVITY', EntityID: activity.ActivityID,
        PreviousValue: JSON.stringify({ progress: activity.ProgressPercentage, status: activity.ActivityStatus }),
        NewValue: JSON.stringify({ progress: progress, status: updated.ActivityStatus, report: report.ReportID })
      }
    });
    return Promise.resolve({ report: clone(report), record: clone(updated), revision: state.revision, updatedAt: state.updatedAt });
  };

  /* --------------------------------------------------------------- users */
  Demo.saveUser = function (session, input) {
    requireSession(session, 'user.manage');
    const state = ensure();
    if (!String(input.FullName || '').trim()) fail('Full name is required.', 'VALIDATION');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(input.Email || ''))) fail('A valid email address is required.', 'VALIDATION');
    if (!C.ROLES[input.Role]) fail('Role is invalid.', 'VALIDATION');
    if (input.Role === 'FACULTY_ADMIN' && !input.FacultyID) fail('Faculty administrators require a faculty.', 'VALIDATION');
    if (input.Role === 'AGENCY_VIEWER' && !input.AgencyID) fail('External viewers require an agency.', 'VALIDATION');

    const email = String(input.Email).trim().toLowerCase();
    const existing = input.UserID ? state.users.find(u => u.UserID === input.UserID) : null;
    if (existing && String(existing.Email).toLowerCase() !== email) {
      fail('Email is the user ID and cannot be changed. Deactivate this account and register a new one instead.', 'VALIDATION');
    }
    const duplicate = state.users.find(u => String(u.Email).toLowerCase() === email && (!existing || u.UserID !== existing.UserID));
    if (duplicate) fail('That email address is already registered.', 'VALIDATION');

    const now = U.nowIso();
    const record = Object.assign({}, existing || {}, input, {
      UserID: email,
      FullName: String(input.FullName).trim(),
      Email: email,
      FacultyID: input.Role === 'FACULTY_ADMIN' || input.Role === 'PIC' ? (input.FacultyID || null) : null,
      AgencyID: input.Role === 'AGENCY_VIEWER' ? input.AgencyID : null,
      Status: input.Status || 'ACTIVE',
      UpdatedAt: now,
      CreatedAt: existing ? existing.CreatedAt : now,
      IsDemo: existing ? !!existing.IsDemo : true
    });
    if (existing) {
      state.users = state.users.map(u => u.UserID === record.UserID ? record : u);
    } else {
      state.users.push(record);
    }
    bump(state, {
      session,
      entry: { Action: existing ? 'USER_UPDATE' : 'USER_CREATE', EntityType: 'USER', EntityID: record.UserID, PreviousValue: existing ? JSON.stringify({ role: existing.Role, status: existing.Status }) : null, NewValue: JSON.stringify({ role: record.Role, status: record.Status }) }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  /**
   * Removing a person keeps the historical trail intact: their reports remain
   * attributed to their email, while live assignments are unlinked.
   */
  Demo.deleteUser = function (session, userID) {
    requireSession(session, 'user.manage');
    const state = ensure();
    const existing = state.users.find(u => u.UserID === userID);
    if (!existing) fail('User not found.', 'NOT_FOUND');
    if (session.userID === userID) fail('You cannot delete your own account.', 'FORBIDDEN');

    if (existing.Role === 'SUPER_ADMIN') {
      const remaining = state.users.filter(u => u.UserID !== userID && u.Role === 'SUPER_ADMIN' && (u.Status || 'ACTIVE') === 'ACTIVE').length;
      if (remaining === 0) fail('At least one active super administrator must remain.', 'FORBIDDEN');
    }
    const lastAdminRole = existing.Role === 'SUPER_ADMIN' &&
      state.users.filter(u => u.Role === 'SUPER_ADMIN' && (u.Status || 'ACTIVE') === 'ACTIVE').length <= 1;

    const removedAssignments = state.activityAssignments.filter(a => a.UserID === userID).length;
    state.activityAssignments = state.activityAssignments.filter(a => a.UserID !== userID);
    state.collabAssignments = state.collabAssignments.map(a => a.UserID === userID ? Object.assign({}, a, { UserID: null }) : a);
    state.users = state.users.filter(u => u.UserID !== userID);

    bump(state, {
      session,
      entry: {
        Action: 'USER_DELETE', EntityType: 'USER', EntityID: userID,
        PreviousValue: JSON.stringify({ role: existing.Role, faculty: existing.FacultyID, agency: existing.AgencyID }),
        NewValue: JSON.stringify({ removedAssignments: removedAssignments, lastSuperAdmin: lastAdminRole })
      }
    });
    return Promise.resolve({ ok: true, removedAssignments: removedAssignments, revision: state.revision, updatedAt: state.updatedAt });
  };

  Demo.saveFaculty = function (session, input) {
    requireSession(session, 'agency.manage');
    const state = ensure();
    const code = String(input.FacultyCode || '').trim().toUpperCase();
    if (!code) fail('Faculty code is required.', 'VALIDATION');
    if (!String(input.FacultyName || '').trim()) fail('Faculty name is required.', 'VALIDATION');

    const existing = input.FacultyID ? state.faculties.find(f => f.FacultyID === input.FacultyID) : null;
    if (input.FacultyID && !existing) fail('Faculty not found.', 'NOT_FOUND');
    const duplicate = state.faculties.find(f => f.FacultyCode && f.FacultyCode.toUpperCase() === code && (!existing || f.FacultyID !== existing.FacultyID));
    if (duplicate) fail('That faculty code is already in use.', 'VALIDATION');

    const record = {
      FacultyID: existing ? existing.FacultyID : 'FAC-' + code.replace(/[^A-Z0-9]+/g, '-'),
      FacultyCode: code,
      FacultyName: String(input.FacultyName).trim(),
      ContactEmail: input.ContactEmail ? String(input.ContactEmail).trim().toLowerCase() : null,
      Status: input.Status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'
    };

    if (existing) {
      state.faculties = state.faculties.map(f => f.FacultyID === record.FacultyID ? record : f);
    } else {
      state.faculties.push(record);
    }
    bump(state, {
      session,
      entry: {
        Action: existing ? 'FACULTY_UPDATE' : 'FACULTY_CREATE',
        EntityType: 'FACULTY', EntityID: record.FacultyID,
        PreviousValue: existing ? JSON.stringify({ code: existing.FacultyCode, name: existing.FacultyName }) : null,
        NewValue: JSON.stringify({ code: record.FacultyCode, name: record.FacultyName, status: record.Status })
      }
    });
    return Promise.resolve({ record: clone(record), revision: state.revision, updatedAt: state.updatedAt });
  };

  /* ------------------------------------------------------------ settings */
  Demo.reclassifyAgencies = function () {
    return Promise.resolve({ updated: 0, changes: [] });
  };

  Demo.saveSettings = function (session, patch) {
    requireSession(session, 'settings.manage');
    const state = ensure();
    const previous = {};
    Object.keys(patch || {}).forEach(k => {
      previous[k] = state.settings[k];
      state.settings[k] = patch[k];
    });
    bump(state, {
      session,
      entry: { Action: 'SETTINGS_UPDATE', EntityType: 'SETTINGS', EntityID: 'GLOBAL', PreviousValue: JSON.stringify(previous), NewValue: JSON.stringify(patch) }
    });
    return Promise.resolve({ settings: clone(state.settings), revision: state.revision, updatedAt: state.updatedAt });
  };

  /* Normalise the public contract: every method resolves or rejects, never throws
     synchronously, so UI code can rely on a single error path. */
  ['saveAgency', 'archiveAgency', 'saveCollaboration', 'saveActivity', 'deleteActivity',
    'saveMilestone', 'deleteMilestone', 'saveDocument', 'submitReport', 'saveUser', 'saveFaculty', 'deleteUser',
    'saveSettings', 'setDemoOverlay', 'reset'].forEach(function (name) {
    var fn = Demo[name];
    Demo[name] = function () {
      var args = arguments;
      try {
        return Promise.resolve(fn.apply(null, args));
      } catch (err) {
        return Promise.reject(err);
      }
    };
  });

  window.SCCC = window.SCCC || {};
  window.SCCC.demoAdapter = Demo;
})();
