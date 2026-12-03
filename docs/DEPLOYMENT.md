# Deployment — Google Apps Script and Google Sheets

Production resource IDs, deployment URLs and account details are intentionally absent from
tracked files. Keep using the existing project, spreadsheet and versioned web app deployment.

## Local configuration

Copy `.clasp.json.example` to ignored `.clasp.json` only for a new local checkout, then replace
the placeholder with the existing Apps Script project ID. Retain `rootDir: "apps-script"`.
Do not overwrite a configured local file. Authenticate with an account that has access to the
existing project and spreadsheet, and enable the Apps Script API if required.

```bash
gh auth status
clasp deployments
clasp status
```

Keep deployment IDs in a private operations record or a session environment variable. Never
commit credentials, local clasp configuration, spreadsheet exports or deployment output.

## Script Properties

Apps Script editor → Project Settings → Script properties:

| Property | Requirement |
|---|---|
| `SPREADSHEET_ID` | Required: the existing database spreadsheet ID; no hardcoded fallback |
| `ENVIRONMENT` | Optional environment label |
| `DRIVE_FOLDER_ID` | Optional controlled-upload folder |
| `EXTERNAL_ACCESS_ENABLED` | Keep unset until external identity and scoped access are verified |

A routine code deployment preserves these properties. Missing `SPREADSHEET_ID` causes an
explicit configuration error before the application opens a spreadsheet.

## Update the existing deployment

```bash
bash tools/deploy.sh <existing-deployment-id>
```

The helper:

1. Requires an existing local clasp configuration and a versioned deployment ID.
2. Builds both targets and runs the logic/integrity/isolation tests.
3. Checks that the supplied ID exists before uploading code.
4. Pushes the Apps Script files and updates that deployment to a new immutable version.
5. Reads deployments again and confirms its version advanced under the same ID.

The existing `/exec` URL is retained because its deployment ID is unchanged. The helper never
creates a replacement deployment or runs database functions. It preserves deployment access
settings; verify the Apps Script manifest uses `USER_ACCESSING` and the intended access policy.
Open the existing `/exec` URL with an authorised account for an authenticated UI check. An
unauthenticated sign-in redirect verifies the access gate, not successful application login.

For additional code verification, pull the deployed version into a separate ignored directory
with its own local clasp configuration and compare its files with the build. Do not pull over
uncommitted source changes.

## Database preservation and first setup

The database is maintained independently from the browser fixtures. Both JSON files in `data/`
are entirely synthetic and are excluded from the production bundle. `seedInitialData_()` is a
no-op and does not read, insert, update or delete spreadsheet rows.

Do **not** run `initialiseDatabase()` during a routine application update. It is a separate,
explicit setup/maintenance operation that can add schema columns, default settings, migrate
legacy user keys and bootstrap an administrator. It never imports demo fixtures. Register real
master records through the authorised application or the existing spreadsheet.

For a genuinely uninitialised environment only, review the target property and permissions
before running `initialiseDatabase()` in the editor. Set `BOOTSTRAP_ADMIN_EMAIL` to the exact
Google email of the designated first administrator. Setup requires that verified Google identity
while there is no active super administrator and removes the property after setup. Once an
administrator exists, setup and the diagnostic functions `getDatabaseStatus()` and
`diagnoseIdentity()` require an active super administrator.

## Identity and verification

The web app must execute as the user accessing it. Accounts must be registered and active in
Users; faculty and agency scope comes from spreadsheet records, never browser input.
Keep external access disabled until a separate partner test account passes identity and scope checks.
Workbook permissions are independent of application roles. Because the web app executes as the
accessing user, direct access to the production workbook can expose rows outside the app scope.
Confirm the effective workbook permissions and test partner identity in a separate environment with
synthetic data. Keep the production workbook restricted to its authorised maintainers until the
storage and identity design can enforce the intended partner boundary.

For routine releases:

- Check the same deployment ID reports the new version and the expected description.
- Confirm the deployed source matches the local build and contains no demo fixtures.
- Confirm authorised login, scoped records and reporting through a suitable test environment.
- Keep production worksheet contents and existing access settings unchanged.
- Keep logs and screenshots containing identities or institutional records private.

## Scheduled Google sharing

The production web app stays in user-accessing mode. The workbook remains
Restricted. Its Editors must be trusted to manage the Users registry and see
the full workbook. A standalone project runs every five minutes under the PPS
workbook owner's account and reads the Users worksheet by header name.

1. In the PPS account, create a standalone Apps Script project and upload the files
   under `sharing-sync/`. Keep this project private to PPS. Do not deploy it.
2. In that project's **Project Settings → Script properties**, add `SPREADSHEET_ID`
   using the private production workbook ID. If PPS has designated an owned My Drive
   folder whose contents all approved administrators can view, add `DRIVE_FOLDER_ID`.
   The folder setting can be added after Sheet-only setup.
3. In the Apps Script editor, run `previewSharingSync` and approve the Drive,
   Sheets and trigger authorisations under PPS. The preview changes no permissions.
   Check the planned grants, removals and existing access in the result.
4. Run `installSharingSync` once, then run `syncSharingAccess` for immediate
   reconciliation. Check the Apps Script execution and confirm **Google sharing**
   under **Users & Roles** in the web app. Verify sign-in using the intended
   institutional Google account.

The sync grants Editor on the Sheet and Viewer on the configured folder only to
active UniSZA Super Administrators. Existing individual grants are retained.
PPS should review insufficient existing grants directly in Drive. If someone is
removed, deactivated or downgraded, the sync removes its own matching direct
grants. If PPS wants to adopt a managed grant as manually approved access, pause
the trigger and remove the matching `SHARING_GRANT:` entry from the standalone
project's Script Properties before re-enabling it. Drive exposes a per-user
permission ID, so an identical replacement grant otherwise looks the same.

To pause provisioning, remove the trigger from the standalone Apps Script
project. Existing grants stay in effect. Before replacing a configured target,
resolve the recorded grants on the old target and review the private
`SHARING_TARGETS` setting. PPS should investigate any Failed or stale status before
onboarding another administrator. Faculty, PIC and partner accounts require a
separate workbook access design.

## Troubleshooting

| Symptom | Action |
|---|---|
| `403 PERMISSION_DENIED` from clasp | Check project sharing and Apps Script API access |
| Missing `SPREADSHEET_ID` | Configure the property in the existing project |
| Spreadsheet not found | Check the property and the accessing user's spreadsheet permissions |
| Identity cannot be verified | Check sign-in and execute-as-user deployment settings |
| Unknown/inactive user | Review the Users worksheet and scope assignments |
| Partner login denied | Check the external-access gate after verifying identity |
| Version conflict on save | Reload and reapply the intended edit |

Earlier public commits may retain removed identifiers, account details or source-derived
records. A normal sanitising commit does not rewrite that history.
