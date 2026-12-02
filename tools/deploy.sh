#!/usr/bin/env bash
# Push the current build to the existing Apps Script project and deploy a new
# web app version. Requires clasp logged in as an account that can edit the
# project (174Lhj-…Zfc) and the spreadsheet.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .clasp.json ]; then
  cp .clasp.json.example .clasp.json
  echo "Created .clasp.json from the example."
fi

echo "→ Building and testing"
node build/build.mjs
node tests/run.mjs

echo "→ Checking clasp identity"
clasp status >/dev/null || { echo "clasp is not configured"; exit 1; }

echo "→ Pushing to Apps Script"
clasp push --force

echo "→ Creating a deployment"
STAMP="$(date +%Y%m%d-%H%M)"
clasp deploy --description "SCCC v3 ${STAMP}"

echo
echo "Next: open the Apps Script editor and run initialiseDatabase() once,"
echo "then confirm the deployment is set to 'Execute as: User accessing the web app'."
