# Deployment — Google Apps Script + Google Sheets

Target resources (do not create replacements):

- Spreadsheet `1DKjd0p0SQ7kKtwXYRGqdaUugXwBVgXyyOe4idFOFZ1k`
- Apps Script project `174Lhj-MS_oYVRzy5Ahlt1VauyaCloAYBYPjRNTEI6k2k-q_vj9po2Zfc`

## Deployment record

| Date | Version | Deployment ID | Web app |
|---|---|---|---|
| 2026-12-02 | 3 | `AKfycbzPSioL_tZLmMPN5BNKjhoa8mKwTKdVx1ulPQ930eFLAXrPT-_PXp6b1X7WHySEXJj0` | `/exec` |
| 2026-12-02 | HEAD | `AKfycbx2K0B89bb4nbVaScdQc9561fca-3gNaZKx3APRZ28` | dev |

Pushed with `clasp push --force` (23 files), deployed with
`clasp deploy --deploymentId AKfycbz… --description "SCCC v3 …"`.

> **Database initialised** on 2 Dec 2026 22:23 (12 worksheets, 8 agencies, 9 faculties,
> 8 collaborations, 12 activities, revision 2). Bootstrap super administrator:
> `pps_tdakademik@unisza.edu.my` — review it in the Users worksheet.

---

## 0. Grant access

Either share both resources with the deploying account, or sign in as the owning account:

- Spreadsheet → **Share → Editor** with the deploying Google account.
- Apps Script project → **Share** with the same account (or `clasp login` as the owner).

Verify:

```bash
clasp login
cd <repo>
cp .clasp.json.example .clasp.json
clasp pull --dry-run 2>/dev/null || clasp status
```

A 403 here means the account still has no access. Stop and fix that before continuing.

Also confirm the **Apps Script API** is enabled for the OAuth client used by clasp
(<https://script.google.com/home/usersettings>).

---

## 1. Configure Script Properties

Apps Script editor → **Project Settings → Script properties**:

| Property | Required | Value |
|---|---|---|
| `SPREADSHEET_ID` | recommended | `1DKjd0p0SQ7kKtwXYRGqdaUugXwBVgXyyOe4idFOFZ1k` |
| `ENVIRONMENT` | optional | `production` / `staging` |
| `DRIVE_FOLDER_ID` | optional | folder for future controlled uploads |
| `EXTERNAL_ACCESS_ENABLED` | **keep unset** | set `true` only after external identity is verified |

`SPREADSHEET_ID` falls back to the value in `Config.gs`, so setup works without it; setting it
explicitly makes environments separable.

---

## 2. Push and initialise

```bash
clasp push        # uploads Code.gs … Validation.gs + Index/Styles/Components/Scripts
```

In the editor, run these functions (they are not exposed to the web app):

```javascript
initialiseDatabase()   // schema + settings + 8 agencies + source records; idempotent
diagnoseIdentity()     // shows the email Apps Script can see for the caller
getDatabaseStatus()    // sheet/column/revision audit
verifyDriveLinks_()    // optional: real Drive sharing state per document
```

`initialiseDatabase()` returns a JSON report (created sheets, added columns, inserted/skipped seed
rows, bootstrap admin, revision, row counts). It:

- creates only missing worksheets and appends only missing columns;
- never deletes, renames or reorders existing data;
- inserts seed rows only when their ID is absent;
- registers the deploying Google account as the first `SUPER_ADMIN` if no active admin exists
  (replace it in the `Users` worksheet before go-live).

Review the `Users` sheet immediately: the bootstrap account is a convenience, not a policy.

---

## 3. Deploy the web app

**Deploy → New deployment → Web app**

| Setting | Value | Why |
|---|---|---|
| Description | `SCCC v2` | |
| Execute as | **User accessing the web app** | `Session.getActiveUser()` only returns the caller's email in this mode |
| Who has access | **Anyone with a Google account** | partner agencies sign in with Google; internal-only pilot can use `[domain]` |

Then open the `/exec` URL. First load should show the Executive Command Centre.

If the page shows "Your identity could not be verified":
1. `diagnoseIdentity()` → `activeUserEmail` empty means the deployment is executing as the owner, or
   the caller is not signed in.
2. Redeploy with **Execute as: User accessing the web app**.
3. Ensure the caller's email exists in `Users` with `Status = ACTIVE`.

---

## 4. Authorise users

`Users` worksheet (or **User Management** in the app as a super admin):

| Role | Scope columns |
|---|---|
| `SUPER_ADMIN` | none — full institution |
| `FACULTY_ADMIN` | `FacultyID` required |
| `PIC` | `FacultyID` recommended; activities are scoped through `ActivityAssignments` |
| `AGENCY_VIEWER` | `AgencyID` required |

Rules enforced server-side:
- unknown email → deny
- `Status ≠ ACTIVE` → deny
- invalid role → deny
- `AGENCY_VIEWER` while `EXTERNAL_ACCESS_ENABLED ≠ true` → deny with an explanatory message
- scope is always recomputed from the sheet on every request; nothing from the browser is trusted

---

## 5. External partner access

Keep it disabled until you have confirmed, with a real partner account:

1. `diagnoseIdentity()` returns that partner's email (consumer Google accounts can return an empty
   string depending on domain/consent).
2. The partner sees only their own collaborations marked `EXTERNAL`.
3. Internal reports and documents are absent from the payload (check the Network/console response
   of `apiBootstrap`, not just the UI).

Only then run `apiSetExternalAccess(true)` as a super admin (or set the property manually).
If identity cannot be verified, leave it off — the brief explicitly prefers disabled external
access over unverified authentication.

---

## 6. Verification checklist

```
□ initialiseDatabase() ran twice; second run inserted 0 rows
□ getDatabaseStatus() shows all 12 worksheets, no missing columns
□ 8 agencies present, all Country = Türkiye
□ Login as SUPER_ADMIN  → sees all 8 collaborations
□ Login as FACULTY_ADMIN (FRIT) → sees Düzce + ITU only, cannot edit FIK/FPP activities
□ FACULTY_ADMIN deletes an FRIT activity → succeeds; deleting a FIK activity → rejected
□ PPS deletes a faculty user → account gone, assignments unlinked, past reports still attributed
□ Login as PIC (assigned to ACT-DUZCE-003) → sees only that assignment; cannot create in ITU
□ Login as AGENCY_VIEWER (ITU) → read-only, no internal reports, no Users/Settings nav
□ Call apiSaveAgency from the browser console as AGENCY_VIEWER → rejected
□ Call apiSaveActivity with another faculty's activity ID → rejected
□ Two tabs editing one activity → second save returns "updated by another user"
□ Submit a report → KPI cards, timeline and revision change
□ Reload → report and progress persisted
□ Polling: leave two tabs open, edit in one, the other refreshes within 45 s
□ Mobile 390 px → card layout, no horizontal page scroll
□ CSV export as each role → only scoped rows
```

Automated equivalents for the demo build: `node tests/run.mjs` and `node tools/ui-flow.mjs`.

---

## 7. Operations

- **Backups** — Sheets version history is the safety net; also schedule a daily copy of the
  spreadsheet to a backup folder (`DriveApp` or Workspace admin).
- **Audit retention** — `AuditLogs` grows by one row per mutation. Archive rows older than 24
  months into a separate sheet rather than deleting them.
- **Quotas** — bootstrap reads 12 sheets per load; with a few thousand activities this stays well
  inside Apps Script limits. If load time grows, cache `Perm.projectData` output per user with
  `CacheService` keyed by `DATA_REVISION`.
- **Schema changes** — add columns to `CONFIG.SCHEMAS` and re-run `initialiseDatabase()`; it appends
  the new header without touching existing rows.

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `403 PERMISSION_DENIED` from clasp | account lacks access / API disabled | share resources; enable Apps Script API |
| `File not found` on the spreadsheet | not shared with the deploying account | share as Editor |
| "identity could not be verified" | deployed as owner | redeploy as *User accessing* |
| Login denied for a partner | external gate closed | verify identity, then enable |
| Empty dashboard, no rows | user not in `Users`, or no faculty/agency assignment | fix scope columns |
| `Email is the user ID and cannot be changed` | tried to rename an account | register a new account instead |
| `Worksheet "…" is missing` | setup not run | run `initialiseDatabase()` |
| KPI mismatch with the sheet | a view is filtered | clear filters / check the drill-down banner |
| `VERSION_CONFLICT` toast | someone else saved first | reload; reapply the change |
