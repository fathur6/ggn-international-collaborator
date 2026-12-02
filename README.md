# UniSZA Strategic Collaboration Command Centre (SCCC)

Institutional dashboard for managing, monitoring and reporting collaborations established
through MoUs and Letters of Intent — built for the Vice-Chancellor's Office (NC) and the
Graduate School (PPS), with scoped access for faculties, appointed PICs and external partners.

The first dataset is the **Türkiye Academic Collaboration Programme 2026**, sourced from the
JAPSU report *“Kertas Pelaporan Program Kolaborasi Akademik UniSZA Bersama Institusi Pengajian
Tinggi di Negara Türkiye 2026”*. The application itself is country-agnostic.

---

## 1. Status at a glance

| Item | State |
|---|---|
| Static dashboard (`index.html`, opens via `file://`) | **Working** — full UI, demo persistence |
| Source-backed Türkiye dataset (8 agencies) | **Implemented** |
| Four roles + scoped views | **Implemented** |
| Executive KPIs, health scoring, notifications | **Implemented** |
| Reporting workflow, audit trail, CSV export | **Implemented** |
| Google Apps Script backend (Sheets as database) | **Pushed, deployed and initialised** — version 3 (2026-12-02) |
| Web app deployment | **Live**: `/exec` under deployment `AKfycbz…` |
| Database initialisation | **Done** — 12 worksheets created, seed imported, revision 2 |

> **Deployment record.** 23 files pushed and deployment `AKfycbzPSioL_tZLmMPN5BNKjhoa8mKwTKdVx1ulPQ930eFLAXrPT-_PXp6b1X7WHySEXJj0`
> updated to version 3 on 2 December 2026 (v2 fixed the `doGet` frame-mode crash, v3 adds the
> audit-log tail read). Web app:
> <https://script.google.com/macros/s/AKfycbzPSioL_tZLmMPN5BNKjhoa8mKwTKdVx1ulPQ930eFLAXrPT-_PXp6b1X7WHySEXJj0/exec>
> The URL returns a Google sign-in redirect, which is expected for a "Anyone with a Google account"
> deployment. `initialiseDatabase()` ran successfully: 12 worksheets created, 8 agencies, 9 faculties,
> 8 collaborations, 12 activities, 6 milestones and 4 reports seeded; bootstrap super administrator
> `pps_tdakademik@unisza.edu.my`.

---

## 2. Launch the dashboard

No Node.js, Python, package manager or web server is required at runtime.

```
Open index.html in Chrome, Edge, Safari or Firefox
```

- `index.html` is a single, self-contained file (CSS, JS and seed data inlined).
- `_preview_mobile.html` shows the same build inside a 390 × 844 phone frame.
- Demo data is stored in `localStorage` under `sccc.demo.v2`; interface preferences under
  `sccc.prefs.v2`. **Nothing is uploaded.**

Optional developer commands (only needed to rebuild or test):

```bash
node build/build.mjs     # regenerate index.html + apps-script/*.html + SeedData.gs
node tests/run.mjs       # 72 logic/integrity/permission checks
node tools/ui-flow.mjs   # 13 scripted browser workflows (needs local Chrome)
node tools/ui-smoke.mjs  # screenshots + console error check for every route
```

---

## 3. What the dashboard does

### 3.0 Design system (v3)
The interface follows the approved UniSZA executive reference:

- **Navy command sidebar** (`#182444 → #111a31`) with the UniSZA crest, the SCCC wordmark,
  grouped navigation and a faint campus skyline; gold (`#d8b45a`) is the only accent on dark.
- **Light canvas** with a soft blue wash, white 16–18 px cards, low-contrast borders and a
  restrained shadow (`0 12px 28px -24px`).
- **Headline KPI cards**: tinted icon tile, value with a real 30-day delta (or an em dash when no
  historical signal exists), and a one-line qualifier, exactly as in the reference.
- **Analytics cards**: health donut with percentage legend, stacked delivery bars per faculty,
  country list with flags and a dotted globe motif, implementation timeline with a Today marker,
  and an Upcoming Actions list.
- The mark is the **GS monogram** (concentric C and S strokes) drawn as inline SVG in
  `App.CREST` (`src/app/80-app.js`). It signs off the bottom of the sidebar as the
  "UniSZA · Graduate School" lockup above a rule and the sync-status card, and doubles as the
  compact rail emblem when the sidebar collapses.
- Typography uses the rounded system stack (`"SF Pro Rounded", ui-rounded, …`) so it stays
  dependency-free and works from `file://`.
- Light and dark themes, 2-column mobile KPI grid, and print styles are all preserved.

> The reference's world map was replaced with a stylised dotted globe. Plotting real geography
> needs geodata; faking it would mislead. Everything else follows the reference layout.

### 3.1 Four-column register
`AGENSI | AKTIVITI | PIC | TIMELINE`

- Agency logo, country, category and archive state.
- One instrument per row — multiple faculties share the parent MoU instead of duplicating it.
- Agreement status, verification status and reference number (blank when unknown).
- Faculty chips and PIC avatars; missing assignments are flagged, not hidden.
- Micro-timeline with progress, milestone dots, current-date marker and health badge.
- Expandable hierarchy: collaboration → activities (implementation / engagement / potential).
- Sticky Agency, Activity and PIC columns on desktop; a card list replaces the table below 860 px.

### 3.2 Views
Table, Gantt (monthly / quarterly / annual) and calendar. The Gantt shows validity, activity
spans, milestones, expiry markers and a live "today" line; instantaneous engagements render as
diamonds instead of invisible one-pixel bars.

### 3.3 Executive command centre
KPI cards for partner institutions, reported vs verified MoUs and LoIs, exploratory discussions,
agreements awaiting verification, signed agreements without implementation activity, ongoing /
completed / overdue activities, activities without a PIC, activities without a timeline,
agreements approaching expiry, outdated reports, average completion and reporting compliance.

Every KPI is clickable and drills down to the exact records behind it. Exploratory discussions and
drafted LoIs are never counted as signed agreements; completion is **null**, not zero, when no
progress value exists.

### 3.4 Collaboration detail
Overview, Activities, Timeline, Documents and Reporting history tabs, plus a transparent health
panel that explains every factor, weight and threshold that produced the classification.

### 3.5 Reporting
Structured, append-only reports: reporting date, progress description, completion %, achievements,
challenges, corrective actions, next action, revised target, evidence link, visibility and the
reporting officer. Submission updates the activity, bumps the data revision and recalculates KPIs.
History is never overwritten.

### 3.6 Health monitoring
Weighted, configurable score over five factors: activity completion, overdue exposure, reporting
compliance, validity remaining and implementation readiness. Classifications: **Healthy**,
**Requires attention**, **Critical**, **Inactive**, **Not yet assessed**. Each record shows *why*.

### 3.7 Notifications
Derived alerts for overdue activities, deadlines, agreement expiry, missing/outdated reports,
instruments awaiting verification and newly assigned activities. Thresholds are configurable;
each alert deep-links to the record.

### 3.8 Administration surface
The sidebar mirrors the reference:

| Item | Purpose |
|---|---|
| Users & Roles | Authorisation registry, role matrix, add/delete users |
| Master Data | Golden records for institutions and faculties, controlled vocabulary |
| Audit Logs | Append-only mutation history with search, action filter and CSV |
| Settings | Health weights, thresholds, polling, theme, demo reset |

`Agencies / Partners` remains the browse view; `Master Data` is the management view over the same
records (no duplication of data).

### 3.9 Roles
| Capability | Super Admin | Faculty Admin | PIC | Agency Viewer |
|---|---|---|---|---|
| View all records | ✓ | own faculty | assigned | own agency, external-only |
| Create / edit collaborations | ✓ | — | — | — |
| Create activities | ✓ | own faculty | authorised collaborations | — |
| Edit activities / milestones | ✓ | own faculty | assigned only | — |
| Delete activities | ✓ | **own faculty only** | — | — |
| Submit reports | ✓ | own faculty | assigned only | — |
| Verify instruments | ✓ | — | — | — |
| Manage agencies / users / settings | ✓ | — | — | — |
| Add / delete faculty users | ✓ (PPS) | — | — | — |
| Export (permission-scoped) | ✓ | ✓ | ✓ | ✓ |
| Read-only | — | — | — | ✓ |

The same rules exist in `src/app/20-permissions.js` (UI affordances) and
`apps-script/Permissions.gs` (authoritative). `tests/run.mjs` asserts both produce identical scopes, create/edit/delete rights and deletions for eight sessions across four roles.

### 3.10 Identity model
Every user is stored **once, keyed by their institutional email** (`Users.UserID = Email`, lower-cased).
The email is therefore the relational key used by assignments, reports, creators and audit rows — so a
record always points at a human-readable identity, not an opaque code.

- PPS (super administrator) can add or delete faculty users from **User Management**.
- Deleting an account unlinks its live activity assignments and collaboration links, but **keeps**
  every report and audit entry attributed to that email. You cannot delete yourself or the last
  active super administrator.
- Email is immutable after registration (change of address = new account), which protects every
  historic reference.
- On the live sheet, `initialiseDatabase()` runs `migrateUserKeysToEmail_()` once to rewrite any
  legacy IDs and every reference to them.

### 3.11 Demo role switcher
Top-right avatar menu switches between seven seeded identities (2 super admins, 2 faculty admins,
1 PIC, 2 agency viewers). A local build only; the live deployment resolves identity from Google.

---

## 4. Project structure

```
ggn-international-collaborator/
├── index.html                  # built standalone demo (open this)
├── _preview_mobile.html        # phone-frame preview
├── build/build.mjs             # inlines CSS/JS/seed into both targets
├── data/
│   ├── seed.json               # source-backed Türkiye 2026 records
│   └── demo-extra.json         # clearly-labelled fictional overlay
├── src/
│   ├── styles.css              # design system (tokens → components → responsive → print)
│   ├── shell.html              # app shell markup
│   └── app/                    # 15 ordered modules (no bundler, no imports)
│       ├── 00-util.js          # dates, escaping, CSV, formatters
│       ├── 10-config.js        # vocabulary, roles, navigation, SVG icons
│       ├── 20-permissions.js   # client mirror of the authorisation rules
│       ├── 30-derive.js        # effective status, health, KPIs, notifications
│       ├── 40-adapter-demo.js  # localStorage adapter (demo mode)
│       ├── 41-adapter-gas.js   # google.script.run adapter (live mode)
│       ├── 50-charts.js        # inline-SVG charts and micro-gantt
│       ├── 55-store.js         # state, persistence, polling
│       ├── 60-ui.js            # atoms, modals, toasts
│       ├── 65-view-kit.js      # filters, register, gantt, calendar
│       ├── 70/71/72/73-*.js    # views, forms
│       ├── 74-views-admin.js   # master data + audit log
│       └── 80-app.js           # router, shell, event delegation, exports
├── apps-script/
│   ├── appsscript.json         # V8, execute-as-user, scopes
│   ├── Code.gs                 # doGet, bootstrap, polling, settings
│   ├── Config.gs               # spreadsheet ID, schema, vocabulary
│   ├── Database.gs             # locked, cached, injection-safe sheet access
│   ├── Migration.gs            # non-destructive schema migration
│   ├── Setup.gs                # idempotent install + diagnostics
│   ├── SeedData.gs             # GENERATED seed (source-backed only)
│   ├── Permissions.gs          # authoritative authorisation
│   ├── Auth.gs                 # Google identity resolution
│   ├── Agencies / Collaborations / Activities / Milestones / Reports / Documents / Users / Analytics / Audit / Validation .gs
│   └── Index / Styles / Components / Scripts .html
├── tests/run.mjs               # 79 checks
├── tools/ui-flow.mjs           # 13 browser workflow checks
├── tools/ui-smoke.mjs          # route screenshots + console errors
└── docs/
    ├── DATA-MODEL.md
    └── DEPLOYMENT.md
```

**Design decision:** `Dashboard.html` and `Timeline.html` were not created as separate Apps Script
partials. All views are rendered by `Scripts.html`; splitting them would have produced dead files.
`Index.html` includes `Styles`, `Components` and `Scripts` only.

---

## 5. Data model and integrity rules

Full detail in [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md). Key rules:

- Permanent IDs (`AGY-…`, `COL-…`, `ACT-…`, `USR-…`) carry every relationship. Renaming an agency
  never breaks its MoUs, activities or reports.
- One instrument → many faculties (`CollaborationAssignments`), many activities, many PICs.
- Vocabulary is closed: agreement type, agreement status, verification status, activity status,
  classification and visibility are enums validated on both sides.
- `ActivityClassification` separates **Implementation** (counts in delivery KPIs),
  **Reported engagement** (historical, does not count) and **Potential area** (never carries
  progress or dates).
- Unknown values are `null` and render as *Pending verification*, *Not yet assigned*,
  *Not yet scheduled* or *Not yet assessed*. No reference number, validity period, expiry date,
  PIC, target date or completion percentage has been invented for the Türkiye records.
- Reports are append-only; every mutation writes an audit row with before/after snapshots.

### The eight source institutions
Ibn Haldun University · Haliç University · Istanbul University · Istanbul Technical University ·
Düzce University · Dicle University · Istanbul Foundation for Knowledge and Culture (IFKC) ·
ÖNDER İmam Hatipliler Derneği — all in Türkiye, stored as editable master records.

What the seed deliberately does **not** contain: expiry dates, reference numbers, signing dates for
Ibn Haldun/Istanbul University/IFKC, an appointment date for the Dicle advisory board role, PIC
names for activities the report does not attribute, or approved implementation activities for the
ITU/Düzce/Dicle/ÖNDER instruments (their six ITU items are stored as *potential areas*).

The `DEMO`-chipped records in `data/demo-extra.json` are fictional, exist only in the browser
build, and are never written to the institutional spreadsheet.

---

## 6. Testing

```
$ node tests/run.mjs
All 79 checks passed.
```

Covers: syntax of every source file, client/server permission parity (including delete rights), seed integrity and
"no fabrication" assertions, effective-status maths, KPI/health behaviour, notification routing,
CSV formula-injection defence, and the full demo workflow (create agency → collaboration →
activity → report → scope denials → version conflict → delete → idempotent reset).

```
$ node tools/ui-flow.mjs
All 13 browser checks passed.
```

Drives real Chrome: KPI drill-down, role switch to PIC (nav + data scoping), hierarchy expansion,
report submission through the modal, persistence after a full reload, theme persistence, detail
tabs and calendar rendering — with zero uncaught exceptions.

`tools/ui-smoke.mjs` writes screenshots for every route to `.artifacts/` (git-ignored).

---

## 7. Google Apps Script backend

### 7.1 Architecture
- `apiBootstrap()` reads all sheets once, applies `Perm.projectData()` server-side, and returns only
  the rows the caller may see. Agency viewers lose internal reports, internal documents, user
  records and every collaboration not marked `EXTERNAL`.
- `apiGetRevision()` is the polling endpoint: one small Settings read. The client polls every
  30–60 s only while the tab is visible and shows last-sync time/status.
- Every mutation runs inside `LockService.getScriptLock()`, validates input, checks record versions,
  writes the audit row and increments `DATA_REVISION` in the same transaction.
- Inputs are validated server-side; spreadsheet formula injection is neutralised; all rendering is
  HTML-escaped in the client.
- Identity comes only from `Session.getActiveUser().getEmail()`. The browser never sends a role,
  email, faculty or agency as proof of access. Unknown, inactive and unauthorised accounts are
  denied by default.

### 7.2 Database
Existing spreadsheet `1DKjd0p0SQ7kKtwXYRGqdaUugXwBVgXyyOe4idFOFZ1k` — **no replacement
spreadsheet, no second Apps Script project**. `initialiseDatabase()` creates only missing
worksheets/columns, never deletes or reorders data, and is safe to run repeatedly.

Worksheet names: `Agencies`, `Collaborations`, `Faculties`, `Users`, `CollaborationAssignments`,
`Activities`, `ActivityAssignments`, `Milestones`, `ProgressReports`, `Documents`, `AuditLogs`,
`Settings`. Two columns were added to the proposed schema and are documented in
`docs/DATA-MODEL.md`: `Agencies.Version` (optimistic concurrency) and
`ProgressReports.ProgressDescription` (required by §9 of the brief).

### 7.3 Deployment
Step-by-step instructions, access settings and the verification checklist:
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

```bash
# after sharing the spreadsheet and script project with the deploying account
bash tools/deploy.sh     # build → test → clasp push → clasp deploy
# then, in the Apps Script editor:
#   initialiseDatabase()      → creates schema, seeds 8 agencies + source records
#   diagnoseIdentity()        → check Session.getActiveUser() returns an email
#   getDatabaseStatus()       → verify sheets/columns/revision
# Deploy → New deployment → Web app
#   Execute as: User accessing the web app
#   Who has access: Anyone with a Google account
```

External partner access stays **disabled** until `EXTERNAL_ACCESS_ENABLED` is set to `true` in
Script Properties, because Apps Script identity for consumer Google accounts must be verified in
the target deployment first.

---

## 8. Access restrictions encountered (resolved)

`clasp` was authenticated as **fathurrahman@unisza.edu.my**, which initially had no access to the
existing Apps Script project: every call returned `403 PERMISSION_DENIED — The caller does not have
permission`, so `clasp pull` and `clasp push` both failed and the remote script contents could not be
inspected beforehand.

**Resolution (2 Dec 2026):** the project owner added `fathurrahman@unisza.edu.my` as an **Editor**.
`clasp push --force` then uploaded all 23 files and `clasp deploy --deploymentId AKfycbz…` published
version 2. The earlier `404` on the spreadsheet was the `drive.file` OAuth scope (clasp only sees
files it created), not a sharing failure — the Apps Script runtime opens the sheet with the user's
own authority, so the sheet must still be shared with every account that will use the web app.

Still outstanding: `initialiseDatabase()` has not been run, because `clasp run` needs a standard GCP
project for the script. That is a one-click action in the editor (see §7.3).

Additional blockers to note: the Visual Design Reference (Dribbble) and the ChatGPT share link were
not machine-readable from this environment; the design follows the described conventions (premium
enterprise dashboard, collapsible sidebar, compact KPIs, dense tables) rather than a pixel copy.
The referenced `C:\Users\HP\…\_preview_mobile.html` does not exist on this machine, so
`_preview_mobile.html` was rebuilt from this codebase.

---

## 9. Known limitations

1. **Demo authentication is not security.** `localStorage` and the role switcher are UI aids. The
   server implementation is authoritative, but it has not been executed against Google.
2. **Concurrency** is optimistic (`Version` column + lock). Two users editing the same record get a
   clear conflict error rather than a merge UI.
3. **Polling, not push.** Updates appear within the configured interval, not instantly.
4. **Documents** are links. Uploads/drive permission checks exist server-side
   (`verifyDriveLinks_`) but no file picker is wired into the UI.
5. **Charts** are hand-built SVG. No cross-filtering between charts (drill-down is via KPI cards).
6. **Calendar** is a month grid, not a drag-and-drop scheduler.
7. The Türkiye dataset has no expiry dates (none exist in the source), so expiry alerts only fire
   for the fictional demo overlay.
8. External identity for consumer Google accounts is unverified; the gate exists for that reason.

---

## 10. Recommendations for production

1. Run `initialiseDatabase()` in the editor, then verify with two real accounts per role before
   opening to faculties.
2. Move the agency/agreement master data review into a short governance workflow: PPS confirms
   each reported instrument, then flips `VerificationStatus` to `VERIFIED` (the "Mark verified"
   action does this and is audited).
3. Decide the approval path for `EXTERNAL` visibility per record — today a super admin sets it.
4. Replace polling with a `CacheService`-backed revision check plus optional push if latency matters.
5. Add a Drive picker + server-side `DriveApp` permission verification before exposing evidence.
6. Migrate to a relational backend when concurrency exceeds a few dozen editors: the data layer is
   isolated behind one adapter interface (`bootstrap`, `revision`, `save*`, `submitReport`), so a
   REST/Supabase/Postgres implementation can replace `41-adapter-gas.js` without touching views.
7. Add institutional SSO (Google Workspace) and restrict external accounts by domain allow-list.
8. Schedule a quarterly "data hygiene" review: activities without PICs, without timelines and
   without fresh reports are already surfaced as KPIs and alerts.

---

## 11. Implementation decisions (documented deviations)

- **English UI with Malay column headers** (`AGENSI/AKTIVITI/PIC/TIMELINE`) to match the brief.
- **Instrument vs activity separation**: reported engagements are `ENGAGEMENT`, potential areas are
  `POTENTIAL_AREA`; only `IMPLEMENTATION` counts in delivery KPIs.
- **Health scoring** uses only implementation activities for delivery factors; a signed agreement
  with no implementation activity is classified *Requires attention* rather than *Critical*.
- **Reference numbers, expiry dates and PIC names** are left empty for source records.
- **`Agencies.Version`** and **`ProgressReports.ProgressDescription`** added to the schema.
- **Seed excludes demo users** from the server dataset; person references are null until real
  accounts are registered, so no fake identity is written to the institutional sheet.
- **Bootstrap admin**: `initialiseDatabase()` registers the deploying Google account as the first
  super administrator (review and replace it afterwards).
- **Dashboard.html / Timeline.html** intentionally omitted (no dead partials).
- `build/` uses Node at author time only; the shipped dashboard has zero dependencies.

---

## 12. Repository

Public repository: <https://github.com/fathur6/ggn-international-collaborator>

Each iteration is committed with a descriptive message; `main` always contains a buildable,
test-passing state (`node build/build.mjs && node tests/run.mjs`).
