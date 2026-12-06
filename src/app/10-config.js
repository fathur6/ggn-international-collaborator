/* ==========================================================================
   10 — Configuration: vocabulary, roles, navigation, iconography
   ========================================================================== */
(function () {
  'use strict';

  const C = {};
  const T = window.SCCC.T;

  C.APP = {
    name: 'Strategic Collaboration Command Centre',
    short: 'SCCC',
    institution: 'Universiti Sultan Zainal Abidin',
    version: '2.0.0',
    storageKey: 'sccc.demo.v2',
    revisionKey: 'sccc.demo.revision',
    prefsKey: 'sccc.prefs.v2'
  };

  C.ROLES = {
    SUPER_ADMIN: {
      label: 'Super Administrator',
      short: 'Super Admin',
      description: 'NC Office and Graduate School (PPS). Full institutional access.',
      tone: 'brand'
    },
    FACULTY_ADMIN: {
      label: 'Faculty Administrator',
      short: 'Faculty Admin',
      description: 'Faculty-scoped access to collaborations, activities and reports.',
      tone: 'info'
    },
    PIC: {
      label: 'Appointed PIC',
      short: 'PIC',
      description: 'Access limited to assigned collaborations and activities.',
      tone: 'hold'
    },
    AGENCY_VIEWER: {
      label: 'External Agency',
      short: 'Agency Viewer',
      description: 'Read-only, agency-scoped access to externally shareable information.',
      tone: 'muted'
    }
  };

  C.AGREEMENT_TYPES = {
    MOU: { label: 'MoU', full: 'Memorandum of Understanding' },
    LOI: { label: 'LoI', full: 'Letter of Intent' },
    EXPLORATORY: { label: 'Exploratory', full: 'Exploratory discussion' }
  };

  C.AGREEMENT_STATUS = {
    EXPLORATORY: { label: 'Exploratory', order: 1, signed: false },
    DRAFTING: { label: 'Drafting', order: 2, signed: false },
    PENDING_SIGNATURE: { label: 'Pending signature', order: 3, signed: false },
    REPORTED_SIGNED: { label: 'Reported signed', order: 4, signed: true },
    VERIFIED_SIGNED: { label: 'Verified signed', order: 5, signed: true },
    ACTIVE_IMPLEMENTATION: { label: 'Active implementation', order: 6, signed: true },
    COMPLETED: { label: 'Completed', order: 7, signed: true },
    EXPIRED: { label: 'Expired', order: 8, signed: false },
    TERMINATED: { label: 'Terminated', order: 9, signed: false },
    ARCHIVED: { label: 'Archived', order: 10, signed: false }
  };

  C.VERIFICATION = {
    UNVERIFIED: { label: 'Unverified', order: 1 },
    PENDING_VERIFICATION: { label: 'Pending verification', order: 2 },
    VERIFIED: { label: 'Verified', order: 3 },
    REJECTED: { label: 'Rejected', order: 4 }
  };

  /* Activity status. The lifecycle stages carry the definition shown on the
     dashboard cards; NOT_STARTED / IN_PROGRESS / AT_RISK / OVERDUE stay for
     records captured before the lifecycle existed and for risk signalling. */
  C.ACTIVITY_STATUS = {
    IN_PREPARATION: {
      label: 'In Preparation', order: 1,
      definition: 'The team is developing the proposal, grant application, or activity plan. It has yet to be formally submitted.'
    },
    PENDING_APPROVAL: {
      label: 'Pending Approval', order: 2,
      definition: 'The proposal or application has been formally submitted and is awaiting a decision.'
    },
    APPROVED_NOT_STARTED: {
      label: 'Approved, Not Started', order: 3,
      definition: 'The activity has received formal approval, and implementation has yet to begin.'
    },
    NOT_STARTED: { label: 'Not started', order: 4 },
    ONGOING: {
      label: 'Ongoing', order: 5,
      definition: 'The approved activity has started and implementation is underway.'
    },
    IN_PROGRESS: { label: 'In progress', order: 6 },
    AT_RISK: { label: 'At risk', order: 7 },
    OVERDUE: { label: 'Overdue', order: 8 },
    ON_HOLD: {
      label: 'On hold', order: 9,
      definition: 'Work has been temporarily paused. The record should state the reason and the expected review or restart date.'
    },
    COMPLETED: {
      label: 'Completed', order: 10,
      definition: 'The agreed activity or deliverables have been completed. Final report submission can be tracked separately.'
    },
    NOT_APPROVED: {
      label: 'Not Approved', order: 11,
      definition: 'The approving authority declined the proposal or application.'
    },
    CANCELLED: {
      label: 'Cancelled', order: 12,
      definition: 'The team withdrew the proposal or decided to discontinue the activity.'
    }
  };

  /** The eight documented lifecycle stages, in order, for the dashboard row. */
  C.ACTIVITY_LIFECYCLE = [
    'IN_PREPARATION', 'PENDING_APPROVAL', 'APPROVED_NOT_STARTED', 'ONGOING',
    'ON_HOLD', 'COMPLETED', 'NOT_APPROVED', 'CANCELLED'
  ];

  /* Common collaborations the faculty record again and again. Choosing one in
     the New activity form fills the title and category; everything stays
     editable, and nothing is written until the form is saved. */
  C.ACTIVITY_PRESETS = [
    {
      id: 'CO_SUPERVISOR',
      title: 'Appointment of International Co-Supervisor for Postgraduates',
      category: 'SUPERVISION'
    },
    {
      id: 'EXTERNAL_EXAMINER',
      title: 'Appointment of External Examiner for Viva Voce Examination',
      category: 'EXAMINATION'
    },
    {
      id: 'CULTURAL_EXCHANGE',
      title: 'International Cultural Exchanges / Cultural Day',
      category: 'CULTURE'
    },
    {
      id: 'STUDENT_MOBILITY',
      title: 'Student Exchange and Mobility',
      category: 'MOBILITY'
    }
  ];

  C.ACTIVITY_CLASSIFICATION = {
    IMPLEMENTATION: { label: 'Implementation', short: 'Implementation', help: 'Formally approved activity under a signed agreement.' },
    ENGAGEMENT: { label: 'Reported engagement', short: 'Engagement', help: 'Historical institutional engagement reported in source documents. Not an approved implementation activity.' },
    POTENTIAL_AREA: { label: 'Potential area', short: 'Potential', help: 'Potential collaboration area. Not yet approved as an activity.' }
  };

  /* Partner categories. Three groups, in the order the Partners page shows
     them; the page filters on these keys. */
  C.AGENCY_TYPES = {
    UNIVERSITY: { label: 'University', order: 1, icon: 'building' },
    NGO: { label: 'Non-Government Organization (NGO)', short: 'NGO', order: 2, icon: 'users' },
    OTHER: { label: 'Other Agency', order: 3, icon: 'layers' }
  };

  C.AGENCY_CATEGORIES = ['UNIVERSITY', 'NGO', 'OTHER'];

  /* Older sheets carry finer-grained types (government, industry, foundation…).
     They are read as one of the three partner categories, and every write stores
     the canonical value. */
  C.AGENCY_TYPE_ALIASES = {
    UNIVERSITY: 'UNIVERSITY',
    NGO: 'NGO',
    OTHER: 'OTHER',
    GOVERNMENT: 'OTHER',
    INDUSTRY: 'OTHER',
    INSTITUTE: 'OTHER',
    FOUNDATION: 'NGO',
    ASSOCIATION: 'NGO'
  };

  C.agencyType = function (value) {
    return C.AGENCY_TYPE_ALIASES[value] || 'OTHER';
  };

  C.ACTIVITY_CATEGORIES = {
    RESEARCH: 'Research',
    GRANT: 'Research grant',
    MOBILITY: 'Mobility',
    SUPERVISION: 'Joint supervision',
    CONFERENCE: 'Conference',
    KEYNOTE: 'Keynote / address',
    ACADEMIC_LECTURE: 'Academic lecture',
    KNOWLEDGE_SHARING: 'Knowledge sharing',
    CAPACITY_BUILDING: 'Capacity building',
    INNOVATION: 'Innovation',
    GOVERNANCE: 'Governance',
    PUBLICATION: 'Publication',
    TALENT: 'Talent development',
    INFRASTRUCTURE: 'Infrastructure',
    ANALYTICS: 'Analytics',
    EDUCATION: 'Education',
    EXAMINATION: 'Examination / viva',
    CULTURE: 'Culture',
    OTHER: 'Other'
  };

  C.HEALTH = {
    HEALTHY: { label: 'Healthy', order: 1, tone: 'ok' },
    ATTENTION: { label: 'Requires attention', order: 2, tone: 'risk' },
    CRITICAL: { label: 'Critical', order: 3, tone: 'danger' },
    INACTIVE: { label: 'Inactive', order: 4, tone: 'muted' },
    NOT_ASSESSED: { label: 'Not yet assessed', order: 5, tone: 'muted' }
  };

  C.DOCUMENT_CATEGORIES = {
    AGREEMENT: 'Agreement instrument',
    APPENDIX: 'Appendix / annex',
    REPORT: 'Report',
    EVIDENCE: 'Supporting evidence',
    CORRESPONDENCE: 'Correspondence',
    INTERNAL_NOTE: 'Internal administrative note',
    OTHER: 'Other'
  };

  C.VISIBILITY = {
    INTERNAL: { label: 'Internal only', help: 'Visible to UniSZA users only. Never returned to external agency accounts.' },
    EXTERNAL: { label: 'Shareable externally', help: 'May be returned to the partner agency account after verification.' }
  };

  C.CAPABILITIES = [
    'collab.view', 'collab.create', 'collab.edit', 'collab.archive',
    'activity.view', 'activity.create', 'activity.edit', 'activity.delete',
    'milestone.manage', 'report.submit', 'report.review',
    'agency.view', 'agency.manage',
    'user.manage', 'settings.manage', 'audit.view',
    'analytics.view', 'export.data', 'document.manage'
  ];

  C.NAV = [
    {
      group: 'Command Centre',
      items: [
        { id: 'executive', label: 'Executive Dashboard', icon: 'home', route: '#/executive', cap: 'analytics.view' },
        { id: 'register', label: 'Collaborations', icon: 'layers', route: '#/register', cap: 'collab.view' },
        { id: 'agencies', label: 'Partners', icon: 'building', route: '#/agencies', cap: 'agency.view' },
        { id: 'faculties', label: 'Faculties', icon: 'building', route: '#/faculties', cap: 'activity.view', internalOnly: true },
        { id: 'activities', label: 'Activities', icon: 'activity', route: '#/activities', cap: 'activity.view' },
        { id: 'timeline', label: 'Timeline & Gantt', icon: 'calendar', route: '#/timeline', cap: 'collab.view' },
        { id: 'reports', label: 'Reports & Analytics', icon: 'chart', route: '#/reports', cap: 'analytics.view' },
        { id: 'notifications', label: 'Notifications', icon: 'bell', route: '#/notifications', cap: 'collab.view', badge: 'notifications' }
      ]
    },
    {
      group: 'Administration',
      items: [
        { id: 'users', label: 'Users & Roles', icon: 'users', route: '#/users', cap: 'user.manage' },
        { id: 'masterdata', label: 'Master Data', icon: 'database', route: '#/masterdata', cap: 'agency.manage' },
        { id: 'settings', label: 'Settings', icon: 'settings', route: '#/settings', cap: 'settings.manage' },
        { id: 'audit', label: 'Audit Logs', icon: 'clock', route: '#/audit', cap: 'audit.view' }
      ]
    }
  ];

  C.CHART_COLORS = ['#2563eb', '#22a06b', '#8b5cf6', '#f59e0b', '#0ea5e9', '#ec4899', '#14b8a6', '#6366f1', '#ef4444', '#64748b'];

  C.STATUS_COLOR = {
    NOT_STARTED: '#94a3b8',
    IN_PROGRESS: '#3b82f6',
    AT_RISK: '#f59e0b',
    OVERDUE: '#ef4444',
    ON_HOLD: '#8b5cf6',
    COMPLETED: '#22a06b',
    CANCELLED: '#cbd5e1',
    IN_PREPARATION: '#94a3b8',
    PENDING_APPROVAL: '#f59e0b',
    APPROVED_NOT_STARTED: '#0ea5e9',
    ONGOING: '#3b82f6',
    NOT_APPROVED: '#ef4444'
  };

  /* Inline SVG icon set — 24×24, 1.8 stroke, currentColor. */
  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-4h6v4M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    activity: '<path d="M3 12h4l2.5-7 4 14L16 12h5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 19 7a4 4 0 0 1-3 3.87"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    chevronDown: '<path d="M6 9l6 6 6-6"/>',
    chevronRight: '<path d="M9 6l6 6-6 6"/>',
    chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
    arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14 21 3"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1 14h6M9 8h6M17 16h6"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    printer: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="8" rx="2"/><path d="M6 14h12v8H6z"/>',
    arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    arrowDown: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    buildingSmall: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M15 9h.01M9 13h.01M15 13h.01M9 17h.01M15 17h.01"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
    gantt: '<path d="M4 5h9M4 12h14M4 19h6"/>'
  };

  C.icon = function (name, size, extraClass) {
    const path = ICONS[name] || ICONS.info;
    const s = size || 18;
    return '<svg class="' + (extraClass || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  };

  C.RECORD_STATUS = {
    ACTIVE: 'Active',
    INACTIVE: 'Inactive',
    ARCHIVED: 'Archived'
  };

  C.statusLabel = function (value) {
    if (!value) return T.t('Not set');
    const known = C.AGREEMENT_STATUS[value] || C.ACTIVITY_STATUS[value] || C.VERIFICATION[value] || C.HEALTH[value];
    if (known) return T.t(known.label);
    if (C.RECORD_STATUS[value]) return T.t(C.RECORD_STATUS[value]);
    return String(value).replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  };

  C.agreementTypeLabel = function (value) {
    return T.t((C.AGREEMENT_TYPES[value] || {}).label || 'Not set');
  };

  C.roleLabel = function (role) {
    return T.t((C.ROLES[role] || {}).label || role);
  };

  C.visibilityLabel = function (value) {
    return T.t((C.VISIBILITY[value] || {}).label || value);
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.C = C;
})();
