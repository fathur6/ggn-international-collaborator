/**
 * Config.gs — environment, schema and constants.
 *
 * The spreadsheet ID must be configured in Script Properties (SPREADSHEET_ID).
 * Deployment-specific identifiers never belong in source control.
 */

var CONFIG = {
  SYSTEM_NAME: 'UniSZA Strategic Collaboration Command Centre',
  SYSTEM_SHORT: 'SCCC',
  VERSION: '2.0.0',
  TIMEZONE: 'Asia/Kuala_Lumpur',
  REVISION_KEY: 'DATA_REVISION',
  SHEETS: {
    agencies: 'Agencies',
    collaborations: 'Collaborations',
    faculties: 'Faculties',
    users: 'Users',
    collabAssignments: 'CollaborationAssignments',
    activities: 'Activities',
    activityAssignments: 'ActivityAssignments',
    milestones: 'Milestones',
    reports: 'ProgressReports',
    documents: 'Documents',
    auditLogs: 'AuditLogs',
    settings: 'Settings'
  },
  ID_COLUMNS: {
    agencies: 'AgencyID',
    collaborations: 'CollaborationID',
    faculties: 'FacultyID',
    users: 'UserID',
    collabAssignments: 'AssignmentID',
    activities: 'ActivityID',
    activityAssignments: 'AssignmentID',
    milestones: 'MilestoneID',
    reports: 'ReportID',
    documents: 'DocumentID',
    auditLogs: 'LogID',
    settings: 'SettingKey'
  },
  SCHEMAS: {
    agencies: ['AgencyID', 'AgencyName', 'ShortName', 'AgencyType', 'Country', 'City', 'Website', 'LogoURL', 'ContactPerson', 'ContactEmail', 'Description', 'Status', 'Version', 'CreatedAt', 'UpdatedAt'],
    collaborations: ['CollaborationID', 'AgencyID', 'CollaborationTitle', 'AgreementType', 'ReferenceNumber', 'EngagementDate', 'SigningDate', 'EffectiveDate', 'ExpiryDate', 'AgreementStatus', 'VerificationStatus', 'Objectives', 'DocumentURL', 'SourceReference', 'Visibility', 'CreatedBy', 'CreatedAt', 'UpdatedAt', 'Version'],
    faculties: ['FacultyID', 'FacultyName', 'FacultyCode', 'ContactEmail', 'Status'],
    users: ['UserID', 'FullName', 'Email', 'Role', 'FacultyID', 'AgencyID', 'Status', 'LastLogin', 'CreatedAt', 'UpdatedAt'],
    collabAssignments: ['AssignmentID', 'CollaborationID', 'FacultyID', 'UserID', 'AssignmentRole', 'AssignedBy', 'AssignedAt', 'Status'],
    activities: ['ActivityID', 'CollaborationID', 'ActivityTitle', 'ActivityCategory', 'ActivityClassification', 'FacultyID', 'Description', 'PlannedStartDate', 'TargetCompletionDate', 'ActualStartDate', 'ActualCompletionDate', 'ProgressPercentage', 'ActivityStatus', 'VerificationStatus', 'Visibility', 'SourceReference', 'CreatedBy', 'CreatedAt', 'UpdatedAt', 'Version'],
    activityAssignments: ['AssignmentID', 'ActivityID', 'UserID', 'AssignmentRole', 'AssignedAt', 'Status'],
    milestones: ['MilestoneID', 'ActivityID', 'MilestoneTitle', 'TargetDate', 'ActualDate', 'Weight', 'MilestoneStatus', 'Remarks'],
    reports: ['ReportID', 'ActivityID', 'ReportDate', 'ProgressPercentage', 'ProgressDescription', 'Achievements', 'Challenges', 'CorrectiveActions', 'NextAction', 'RevisedTargetDate', 'EvidenceURL', 'ReportedBy', 'Visibility', 'CreatedAt'],
    documents: ['DocumentID', 'EntityType', 'EntityID', 'DocumentTitle', 'DocumentCategory', 'DriveFileID', 'DocumentURL', 'Visibility', 'UploadedBy', 'UploadedAt'],
    auditLogs: ['LogID', 'Timestamp', 'UserID', 'UserEmail', 'Action', 'EntityType', 'EntityID', 'PreviousValue', 'NewValue'],
    settings: ['SettingKey', 'SettingValue', 'Description', 'UpdatedBy', 'UpdatedAt']
  },
  DATE_COLUMNS: {
    collaborations: ['EngagementDate', 'SigningDate', 'EffectiveDate', 'ExpiryDate'],
    activities: ['PlannedStartDate', 'TargetCompletionDate', 'ActualStartDate', 'ActualCompletionDate'],
    milestones: ['TargetDate', 'ActualDate'],
    reports: ['ReportDate', 'RevisedTargetDate']
  },
  NUMERIC_COLUMNS: {
    activities: ['ProgressPercentage', 'Version'],
    milestones: ['Weight'],
    reports: ['ProgressPercentage'],
    agencies: ['Version']
  },
  DEFAULT_SETTINGS: {
    PollIntervalSeconds: 45,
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
    HealthInactiveDays: 180,
    SystemName: 'UniSZA Strategic Collaboration Command Centre',
    SystemShortName: 'SCCC'
  },
  ROLE_CAPABILITIES: {
    SUPER_ADMIN: ['collab.view', 'collab.create', 'collab.edit', 'collab.archive', 'activity.view', 'activity.create', 'activity.edit', 'activity.delete', 'milestone.manage', 'report.submit', 'report.review', 'agency.view', 'agency.manage', 'user.manage', 'settings.manage', 'audit.view', 'analytics.view', 'export.data', 'document.manage'],
    FACULTY_ADMIN: ['collab.view', 'collab.create', 'activity.view', 'activity.create', 'activity.edit', 'activity.delete', 'milestone.manage', 'report.submit', 'agency.view', 'analytics.view', 'export.data', 'document.manage'],
    PIC: ['collab.view', 'activity.view', 'activity.create', 'activity.edit', 'milestone.manage', 'report.submit', 'agency.view', 'export.data', 'document.manage'],
    AGENCY_VIEWER: ['collab.view', 'activity.view', 'agency.view', 'export.data']
  },
  AGREEMENT_SIGNED_STATUSES: ['REPORTED_SIGNED', 'VERIFIED_SIGNED', 'ACTIVE_IMPLEMENTATION', 'COMPLETED'],
  AGREEMENT_TYPES: ['MOU', 'LOI', 'EXPLORATORY'],
  AGREEMENT_STATUSES: ['EXPLORATORY', 'DRAFTING', 'PENDING_SIGNATURE', 'REPORTED_SIGNED', 'VERIFIED_SIGNED', 'ACTIVE_IMPLEMENTATION', 'COMPLETED', 'EXPIRED', 'TERMINATED', 'ARCHIVED'],
  VERIFICATION_STATUSES: ['UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED'],
  ACTIVITY_STATUSES: [
    'IN_PREPARATION', 'PENDING_APPROVAL', 'APPROVED_NOT_STARTED', 'NOT_STARTED',
    'ONGOING', 'IN_PROGRESS', 'AT_RISK', 'OVERDUE', 'ON_HOLD', 'COMPLETED',
    'NOT_APPROVED', 'CANCELLED'
  ],
  CLASSIFICATIONS: ['IMPLEMENTATION', 'ENGAGEMENT', 'POTENTIAL_AREA'],
  VISIBILITIES: ['INTERNAL', 'EXTERNAL'],
  ROLES: ['SUPER_ADMIN', 'FACULTY_ADMIN', 'PIC', 'AGENCY_VIEWER'],
  /* Partners are grouped into three categories; the older, finer-grained types
     are folded by migrateAgencyTypes_ and read through the same mapping. */
  AGENCY_TYPES: ['UNIVERSITY', 'NGO', 'OTHER'],
  DOCUMENT_CATEGORIES: ['AGREEMENT', 'APPENDIX', 'REPORT', 'EVIDENCE', 'CORRESPONDENCE', 'INTERNAL_NOTE', 'OTHER']
};

function getProp_(key) {
  var value = PropertiesService.getScriptProperties().getProperty(key);
  return value === null || value === undefined || value === '' ? null : value;
}

function setProp_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, String(value));
}

function getSpreadsheet_() {
  var id = getProp_('SPREADSHEET_ID');
  if (!id || !String(id).trim()) {
    throw new Error('SPREADSHEET_ID must be configured in Script Properties.');
  }
  id = String(id).trim();
  return SpreadsheetApp.openById(id);
}

function getDriveFolderId_() {
  return getProp_('DRIVE_FOLDER_ID');
}

function externalAccessEnabled_() {
  return getProp_('EXTERNAL_ACCESS_ENABLED') === 'true';
}

function sheetName_(key) {
  var name = CONFIG.SHEETS[key];
  if (!name) throw new Error('Unknown collection: ' + key);
  return name;
}

function isoDate_(value) {
  if (value === null || value === undefined || value === '') return null;
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  var text = String(value).trim();
  var match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? match[0] : null;
}

function isoDateTime_(value) {
  if (!value) return null;
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
  }
  return String(value);
}

function nowIso_() {
  return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
}

function todayIso_() {
  return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function newId_(prefix) {
  return prefix + '-' + Utilities.getUuid().split('-')[0].toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
}
