# Data model

Relational model stored in Google Sheets, mirrored by the client snapshot. Every relationship is
held by a permanent identifier, never by a display name.

```
Agency ──1:N── Collaboration ──1:N── Activity ──1:N── Milestone
                    │                    │
                    │                    └──1:N── ProgressReport ──(evidence link)
                    ├──1:N── CollaborationAssignment ── Faculty / User
                    ├──1:N── ActivityAssignment ─────── User (PIC)
                    └──1:N── Document (EntityType = COLLABORATION)

User ──(FacultyID | AgencyID)── scope
AuditLog ── append-only history of every mutation
Settings ── key/value configuration + DATA_REVISION
```

## Worksheets

### Agencies
`AgencyID` · AgencyName · ShortName · AgencyType · Country · City · Website · LogoURL ·
ContactPerson · ContactEmail · Description · Status · **Version** · CreatedAt · UpdatedAt

`AgencyType ∈ {UNIVERSITY, GOVERNMENT, INDUSTRY, FOUNDATION, ASSOCIATION, INSTITUTE, OTHER}`.
`Version` is an extension used for optimistic concurrency.

### Collaborations
`CollaborationID` · AgencyID · CollaborationTitle · AgreementType · ReferenceNumber ·
EngagementDate · SigningDate · EffectiveDate · ExpiryDate · AgreementStatus · VerificationStatus ·
Objectives · DocumentURL · SourceReference · Visibility · CreatedBy · CreatedAt · UpdatedAt · Version

- `AgreementType ∈ {MOU, LOI, EXPLORATORY}`
- `AgreementStatus ∈ {EXPLORATORY, DRAFTING, PENDING_SIGNATURE, REPORTED_SIGNED, VERIFIED_SIGNED,
  ACTIVE_IMPLEMENTATION, COMPLETED, EXPIRED, TERMINATED, ARCHIVED}`
- `VerificationStatus ∈ {UNVERIFIED, PENDING_VERIFICATION, VERIFIED, REJECTED}`
- `Visibility ∈ {INTERNAL, EXTERNAL}` — `EXTERNAL` is required before an agency viewer can see it.

### Faculties
`FacultyID` · FacultyName · FacultyCode · ContactEmail · Status

### Users
`UserID` · FullName · Email · Role · FacultyID · AgencyID · Status · LastLogin · CreatedAt · UpdatedAt

`UserID` **is the institutional email** (lower-cased) and `Email` must match it. Every foreign key
(assignments, `ReportedBy`, `CreatedBy`, audit rows) therefore stores an email rather than an opaque
code. Email is immutable after registration; a change of address is a new account.

`Role ∈ {SUPER_ADMIN, FACULTY_ADMIN, PIC, AGENCY_VIEWER}`. The sheet is an authorisation registry:
it never authenticates anybody. Identity is resolved from the Google session and matched by email.

Deleting a user removes live `ActivityAssignments` and nulls `CollaborationAssignments.UserID`, then
deletes the row. Reports and audit rows are **not** touched, so history stays attributable. Deleting
yourself or the last active super administrator is rejected. A one-off migration
(`migrateUserKeysToEmail_`) rewrites legacy IDs and every reference.

### CollaborationAssignments
`AssignmentID` · CollaborationID · FacultyID · UserID · AssignmentRole · AssignedBy · AssignedAt · Status

One instrument can be assigned to several faculties (FRIT + FIK + FPP for the ITU MoU) without
duplicating the parent record.

### Activities
`ActivityID` · CollaborationID · ActivityTitle · ActivityCategory · ActivityClassification ·
FacultyID · Description · PlannedStartDate · TargetCompletionDate · ActualStartDate ·
ActualCompletionDate · ProgressPercentage · ActivityStatus · VerificationStatus · Visibility ·
SourceReference · CreatedBy · CreatedAt · UpdatedAt · Version

`ActivityClassification` is the integrity hinge:

| Value | Meaning | Counted in KPIs |
|---|---|---|
| `IMPLEMENTATION` | Approved activity under a signed instrument | Yes |
| `ENGAGEMENT` | Historical institutional engagement reported in a source document | No |
| `POTENTIAL_AREA` | Stated ambition, not approved | No (and must have no dates/progress) |

Deletion rights: a super administrator may delete any activity; a **faculty administrator may delete
activities of their own faculty only**; PICs and agency viewers never delete. Instruments
(MoU/LoI) remain PPS-controlled.

`ActivityStatus ∈ {NOT_STARTED, IN_PROGRESS, AT_RISK, OVERDUE, ON_HOLD, COMPLETED, CANCELLED}`.
`OVERDUE` is **derived** at read time (`TargetCompletionDate < today && progress < 100`), so a stale
stored value can never hide a late activity.

### ActivityAssignments
`AssignmentID` · ActivityID · UserID · AssignmentRole · AssignedAt · Status

### Milestones
`MilestoneID` · ActivityID · MilestoneTitle · TargetDate · ActualDate · Weight · MilestoneStatus · Remarks

### ProgressReports
`ReportID` · ActivityID · ReportDate · ProgressPercentage · **ProgressDescription** · Achievements ·
Challenges · CorrectiveActions · NextAction · RevisedTargetDate · EvidenceURL · ReportedBy ·
Visibility · CreatedAt

Append-only. `ProgressDescription` is an extension required by the reporting requirements.
`Visibility = INTERNAL` reports are never returned to external accounts.

### Documents
`DocumentID` · EntityType · EntityID · DocumentTitle · DocumentCategory · DriveFileID ·
DocumentURL · Visibility · UploadedBy · UploadedAt

`EntityType ∈ {COLLABORATION, ACTIVITY}`. Dashboard visibility does not override Drive permissions;
`verifyDriveLinks_()` reports the real sharing state of each file.

### AuditLogs
`LogID` · Timestamp · UserID · UserEmail · Action · EntityType · EntityID · PreviousValue · NewValue

Truncated JSON snapshots (3 000 chars). Written inside the same lock as the mutation.

### Settings
`SettingKey` · SettingValue · Description · UpdatedBy · UpdatedAt

Includes `DATA_REVISION` (monotonic counter used by polling) and every tunable threshold:

| Key | Default | Purpose |
|---|---|---|
| `ReportFreshnessDays` | 90 | Report is "outdated" beyond this |
| `ExpiryWarningDays` | 180 | Expiry alert horizon |
| `DeadlineWarningDays` | 30 | Deadline alert horizon |
| `HealthWeightCompletion` | 30 | Delivery score weight |
| `HealthWeightOverdue` | 25 | Overdue exposure weight |
| `HealthWeightReporting` | 20 | Reporting compliance weight |
| `HealthWeightValidity` | 15 | Validity remaining weight |
| `HealthWeightActivities` | 10 | Implementation readiness weight |
| `HealthThresholdHealthy` | 75 | ≥ → Healthy |
| `HealthThresholdAttention` | 50 | ≥ → Requires attention |
| `HealthThresholdCritical` | 25 | ≥ → Critical (below → Critical) |
| `HealthInactiveDays` | 180 | No update → Inactive |
| `PollIntervalSeconds` | 45 | Client polling (tab visible only) |

## Health scoring

```
score = Σ(factor.score × factor.weight) / Σ(factor.weight for factors with data)
```

Missing inputs are excluded and weights renormalised — never treated as zero. A factor is only
scored when evidence exists (e.g. no implementation activity ⇒ completion and overdue are `n/a`).
Every classification returns the reasoning strings shown in the UI.

## Read/write flow

```
Browser ── google.script.run ── apiBootstrap()
                                  ├─ getSession_()        identity from Google
                                  ├─ readAllTables_()     one batched read per sheet
                                  └─ Perm.projectData()   scope + redaction
                                ── apiSaveActivity(record)
                                  ├─ Perm.assertCapability + canEditActivity
                                  ├─ validate (types, enums, dates, ranges)
                                  ├─ withLock_(write + audit + bumpRevision)
                                  └─ ok({ record, revision, updatedAt })
```

Client state is a projection of that snapshot; the UI never writes to the spreadsheet directly.

## Demo adapter parity

`src/app/40-adapter-demo.js` implements the same contract against `localStorage`, including
version conflicts, audit rows, permission checks and scope projection, so every screen behaves the
same in demo and live mode. `tests/run.mjs` exercises it end-to-end.
