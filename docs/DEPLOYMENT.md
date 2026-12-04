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
| `OWNER_VIEWER_EMAIL` | Required in owner execution: the PPS account that owns the deployment and workbook; that account is refused as a dashboard viewer |
| `ENVIRONMENT` | Optional environment label |
| `DRIVE_FOLDER_ID` | Optional controlled-upload folder |
| `EXTERNAL_ACCESS_ENABLED` | Keep unset until external identity and scoped access are verified |
| `EXTERNAL_SIGNIN_ROLES` | Optional override: defaults to `AGENCY_VIEWER,FACULTY_ADMIN,PIC`. Super administrators are intentionally excluded — keep them on Google sign-in |
| `EXTERNAL_EMAIL_DOMAINS` | Optional: comma-separated allowlist of partner email domains, for example `university.edu.tr` |
| `AUTH_EPOCH` | Optional: change the value to revoke every issued partner token at once |
| `BOOTSTRAP_ADMIN_EMAIL` | Temporary: only for the first `initialiseDatabase()` run; removed automatically |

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
settings; verify the Apps Script manifest uses `USER_DEPLOYING` and the intended access policy.
Open the existing `/exec` URL with an authorised account for an authenticated UI check. An
unauthenticated sign-in redirect verifies the access gate, not successful application login.

`clasp` updates a version but does not change an existing deployment's *Execute as* setting.
After a manifest change, confirm it in **Deploy → Manage deployments → Edit** and keep the same
deployment ID so the `/exec` URL is stable.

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

## Identity and authorisation

The web app executes as the PPS owner account (`USER_DEPLOYING`). Every read and write uses that
account's permissions, so **no viewer needs access to the workbook**. Access is decided entirely by
the `Users` worksheet and `Perm.projectData()` on the server; the browser never receives rows
outside the caller's scope.

Identity still comes from the viewer's Google session:

- Accounts inside the owner's UniSZA Workspace domain are identified normally.
- The owner account itself is refused as a viewer. Set `OWNER_VIEWER_EMAIL` so a deployment that
  fails to disclose the viewer can never silently grant the owner's full access.
- A blank identity is denied, never defaulted. Personal Gmail addresses are not returned by the
  platform for this deployment, so register staff with their UniSZA accounts.
- `apiIdentityDiagnostic()` reports what the server sees for the caller without returning the owner
  address. It is safe to call from the browser console when troubleshooting sign-in.
- `bootstrapOwnerGuard_()` is the one-time helper that records the effective account in
  `OWNER_VIEWER_EMAIL` while the property is still empty. Afterwards it is a no-op and grants
  nothing. Private helpers ending in `_` do not appear in the editor's **Run** dropdown; call it
  from the browser console, or run any public function such as `doGet` when the only goal is to
  approve a new OAuth scope.

Consequences worth knowing:

- **Quotas and audit** are charged to the PPS account, while audit rows still record the viewer's
  email as the actor.
- **Drive links** in `Documents` point at files the viewer may not be able to open. Either share the
  controlled document folder with the intended audience or proxy the file through the app; decide
  before marking documents externally visible.
- **The workbook stays Restricted.** The app no longer needs collaborators, so remove individual
  Editor grants except the PPS owner and review the result in Drive.

### Operating convention

`OWNER_VIEWER_EMAIL` keeps the deployment owner out of the dashboard on purpose. If the platform
ever disclosed the owner's address for another viewer, every visitor would inherit the owner's
full access. Treat that address as a **service identity** — it authorises the script, sends
sign-in codes and holds the workbook — and give PPS staff their own named accounts for day-to-day
work. Daily use of the owner account is therefore expected to end at the access-denied screen, and
that is the control working, not a fault.

Rollback: set *Execute as* back to `User accessing the web app` on the same deployment. The code
supports both modes and identity resolution is shared.

For routine releases:

- Check the same deployment ID reports the new version and the expected description.
- Confirm the deployed source matches the local build and contains no demo fixtures.
- Confirm authorised login, scoped records and reporting through a suitable test environment.
- Keep production worksheet contents and existing access settings unchanged.
- Keep logs and screenshots containing identities or institutional records private.

## Email and invitation sign-in

Accounts outside the owner's Workspace domain arrive without a usable Google identity, so
`ExternalAuth.gs` adds a second, explicit path for them. The same path also serves staff who
signed in with an address outside the UniSZA domain, when their role is allowed to use it. Two
ways in, one outcome:

1. **Email code.** The person enters the address PPS registered, receives a six-digit code, and
   exchanges it for a session. Codes are hashed at rest, single use, valid for ten minutes, and
   limited to five attempts and five codes per address per hour.
2. **Invitation code.** PPS selects **Access code** on an eligible row under *Users & Roles* and
   shares the eight-character code through a trusted channel. It resolves to that account only,
   works once and expires after seven days.

Either way the result is a random bearer token (seven days) that the browser keeps locally. The
registry is re-read on every request, so deactivating an account, clearing its agency or faculty,
disabling `EXTERNAL_ACCESS_ENABLED` or changing `AUTH_EPOCH` ends that access immediately.

Rules worth keeping:

- Code sign-in covers the scoped roles by default — `AGENCY_VIEWER`, `FACULTY_ADMIN` and `PIC` —
  because a faculty, assignment or agency record bounds what they can reach. `SUPER_ADMIN` is
  deliberately excluded: allowing it here would turn a mailbox into an institutional administrator
  credential, so PPS super administrators stay on Google sign-in. `EXTERNAL_SIGNIN_ROLES` is an
  override for a deployment that genuinely needs a different set.
- Set `EXTERNAL_EMAIL_DOMAINS` once the partner domains are known. It is checked before any mail
  is sent and before any token is accepted. It applies to every role, so clear it if staff outside
  those domains also need codes.
- Unknown addresses receive the same response as known ones, so the endpoint cannot be used to
  enumerate accounts.
- Code sign-in needs the `script.send_mail` scope, which the owner grants once from the editor.
  The dashboard cannot send codes until that authorisation is accepted.

Operational check: register the account in `Users` with its role and scope, enable
`EXTERNAL_ACCESS_ENABLED` when an agency is involved, then either let the person request a code or
issue an invitation from the dashboard. Code sign-in never requires Drive access to the workbook.

## Retired: scheduled Google sharing

`sharing-sync/` existed so each administrator held a real Drive permission on the workbook while
the app ran in user-execution mode. Owner execution removes that requirement, so the automation is
**not installed** and the dashboard no longer reads `SharingAccess`.

To retire an existing installation: open the standalone PPS project, run `removeSharingSync()` from
the editor, then remove Direct Editor grants in Drive until only the PPS owner remains. The code and
its tests stay in the repository as a rollback path if the app is ever redeployed in user-execution
mode; read the header of `SharingSync.gs` before reinstalling.

## Troubleshooting

| Symptom | Action |
|---|---|
| `403 PERMISSION_DENIED` from clasp | Check project sharing and Apps Script API access |
| Missing `SPREADSHEET_ID` | Configure the property in the existing project |
| `You do not have permission to access the requested document` | The web app is still executing as the user; switch the deployment to owner execution |
| `IDENTITY_UNAVAILABLE` | The viewer's Google account was not disclosed; sign in with a UniSZA account |
| `OWNER_ACCOUNT` | The deployment owner signed in as a viewer; use a registered staff account |
| Unknown/inactive user | Review the Users worksheet and scope assignments |
| Partner login denied | External accounts are not identified in owner execution; plan a separate partner sign-in |
| Version conflict on save | Reload and reapply the intended edit |

Earlier public commits may retain removed identifiers, account details or source-derived
records. A normal sanitising commit does not rewrite that history.
