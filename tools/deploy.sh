#!/usr/bin/env bash
# Update an existing versioned web app. No spreadsheet setup or data mutations.
set -euo pipefail
cd "$(dirname "$0")/.."

DEPLOYMENT_ID="${1:-${SCCC_DEPLOYMENT_ID:-}}"
if [ ! -f .clasp.json ]; then
  echo "Configure the existing project in ignored .clasp.json before deployment." >&2
  exit 1
fi
if [[ ! "$DEPLOYMENT_ID" =~ ^AKfy[a-zA-Z0-9_-]+$ ]]; then
  echo "Usage: bash tools/deploy.sh <existing-deployment-id>" >&2
  exit 1
fi
node -e 'const c = require("./.clasp.json"); if (!c.scriptId || c.scriptId === "YOUR_EXISTING_SCRIPT_ID" || c.rootDir !== "apps-script") throw Error("Configure the existing project and apps-script rootDir first");'

DEPLOYMENT_CHECK="$(mktemp)"
trap 'rm -f "$DEPLOYMENT_CHECK"' EXIT
clasp --json deployments > "$DEPLOYMENT_CHECK"
PREVIOUS_VERSION="$(node -e 'const fs = require("node:fs"); const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8")).find(d => d.deploymentId === process.argv[2]); if (!d || !d.versionNumber) throw Error("Target must be an existing versioned deployment"); console.log(d.versionNumber);' "$DEPLOYMENT_CHECK" "$DEPLOYMENT_ID")"

echo "→ Building and testing"
node build/build.mjs
node tests/run.mjs

echo "→ Pushing to the configured Apps Script project"
clasp push --force

echo "→ Updating the existing deployment"
RELEASE_STAMP="$(date -u +%Y%m%d-%H%M)"
clasp deploy --deploymentId "$DEPLOYMENT_ID" --description "SCCC sanitized release ${RELEASE_STAMP} UTC"

clasp --json deployments > "$DEPLOYMENT_CHECK"
node -e 'const fs = require("node:fs"); const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8")).find(d => d.deploymentId === process.argv[2]); if (!d || d.versionNumber <= Number(process.argv[3])) throw Error("Deployment version did not advance"); console.log("Verified existing deployment at version " + d.versionNumber + "; /exec URL unchanged.");' "$DEPLOYMENT_CHECK" "$DEPLOYMENT_ID" "$PREVIOUS_VERSION"
echo "Spreadsheet setup, migration and seeding were not run."
