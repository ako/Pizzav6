#!/bin/sh
# Journeys command of mxcli verify: runs every browser test against MXCLI_APP_URL, results as JUnit in MXCLI_JUNIT.
# Extra arguments go to Playwright, e.g. tests/browser/run.sh ep01 -g US-004
cd "$(dirname "$0")" || exit 2
if [ -x node_modules/.bin/playwright ]; then pw=node_modules/.bin/playwright; else
  NODE_PATH="$(npm root -g)"; export NODE_PATH; pw=playwright; fi
exec "$pw" test --trace off "$@"
