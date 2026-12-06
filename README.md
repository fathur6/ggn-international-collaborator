# UniSZA Strategic Collaboration Command Centre (SCCC)

Dashboard for managing MoUs, Letters of Intent, implementation activities, progress reports
and role-scoped collaboration records. The standalone demo and Apps Script application share
the same UI and permission rules.

## Public demo

Open `index.html` in a browser. It is self-contained and works from `file://`.
`_preview_mobile.html` previews the same build in a phone frame.

All institutions, identities, agreements, activities, reports and dates in `data/seed.json`
and `data/demo-extra.json` are synthetic examples. They do not describe actual partnerships or
institutional decisions. Demo emails and URLs use `example.org`. All fixture rows are labelled
`IsDemo`; the optional extra examples also carry `IsDemoExtra`.

Browser changes persist locally under `sccc.demo.v2`; preferences use `sccc.prefs.v2`.
The demo schema version invalidates older cached datasets on first load of this build.
Resetting the demo affects browser storage only.

## Build and verify

Node.js is required for development; no package installation is needed.

```bash
node build/build.mjs
node tests/run.mjs
node tools/ui-flow.mjs
node tools/ui-smoke.mjs
```

The browser checks require local Chrome (`CHROME_BIN` can override its location) and write
ignored screenshots and profiles to `.artifacts/`.

The build produces the standalone demo, mobile preview and Apps Script HTML partials.
`apps-script/SeedData.gs` is a generated no-op: **neither demo fixture is included in production
seeding or the live bundle**. Existing spreadsheet rows are managed separately and remain in
place when the application is redeployed.

Tests cover syntax, client/server permission parity, fixture relationships, derived KPIs,
health scoring, reporting, user management, concurrency checks, mandatory spreadsheet
configuration and production fixture isolation.

## Features and access

- Executive indicators with drill-down, health explanations, notifications and scoped exports.
- **Activity lifecycle** — In Preparation, Pending Approval, Approved Not Started, Ongoing, On Hold,
  Completed, Not Approved, Cancelled. The executive dashboard shows one card per stage; hovering or
  focusing a card explains the stage. Legacy statuses fold into the stage they describe.
- **Partners** — one page with three categories (University, Non-Government Organization (NGO),
  Other Agency). Each category filters the register; older agency types map into these groups and
  `reclassifyAgencies()` rewrites an existing workbook once.
- **Preset activities** — New activity offers the recurring collaborations (international
  co-supervisor, external examiner, cultural exchange, student mobility) and fills the title and
  category, which stay editable.
- Register, timeline and calendar; collaboration details, documents and report history.
- Master data, users, settings and audit logs.
- Responsive layouts, themes and print styles. English and Turkish interface.

| Role | Scope |
|---|---|
| Super administrator | All records and administration |
| Faculty administrator | Own faculty; activity creation, editing, deletion and reporting |
| PIC | Assigned activities and permitted collaborations |
| Agency viewer | Own agency, externally visible records, read-only |

The live backend runs as the PPS owner account, so viewers never need Drive access to the
workbook; the Users registry and server-side scope are the only gate. Identity still comes from
each viewer's Google session, and an unidentified account is denied rather than defaulted.
Unknown or inactive accounts are denied. External partner access is gated by Script Properties and
uses a separate email-code or invitation-code sign-in, because accounts outside the Workspace
domain have no Google identity the deployment can read. The deployment owner account is refused as
a viewer. Email is the immutable user key; account deletion keeps historical report and audit
attribution. The demo role switcher is available only in the standalone build.

## Source layout

| Path | Purpose |
|---|---|
| `src/app/`, `src/shell.html`, `src/styles.css` | Shared UI, demo/live adapters, permissions and derived intelligence |
| `data/` | Browser-only synthetic fixtures |
| `build/build.mjs` | Dependency-free build for demo and Apps Script |
| `apps-script/` | Backend, schema, mandatory environment configuration and generated UI |
| `sharing-sync/` | Standalone PPS project for scheduled Google sharing (retired) |
| `tests/run.mjs` | Logic, integrity, permission and isolation checks |
| `tools/` | Deployment and browser checks |
| `docs/DATA-MODEL.md` | Schema, vocabulary and integrity rules |
| `docs/DEPLOYMENT.md` | Private configuration and existing-deployment update procedure |

## Production configuration

Production IDs and account details belong in ignored local configuration or Apps Script
Properties. `.clasp.json.example` contains a placeholder; configure the existing project in
an ignored `.clasp.json`. `SPREADSHEET_ID` is required in Script Properties and has no source-code
fallback. Do not replace a configured property during a routine application update.

Use `bash tools/deploy.sh <existing-deployment-id>` to build, test, push and update an existing
versioned deployment while retaining its `/exec` URL. The script does not initialise, migrate,
seed or reset the spreadsheet. See [the deployment guide](docs/DEPLOYMENT.md) for setup and
verification.

Removing data from the current branch does not erase earlier public commits. Review repository
history separately before treating previously published identifiers or records as private.
