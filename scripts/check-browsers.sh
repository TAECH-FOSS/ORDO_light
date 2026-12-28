#!/usr/bin/env bash
#
# Tests the Organiser in the installed browsers. Never installs or downloads anything: it lists which
# browsers were found and what to do about missing ones, then tests with those that are there.
#
# Usage:
#   scripts/check-browsers.sh                    # all browsers that are found
#   scripts/check-browsers.sh -k firefox         # only one; other options of pytest work as well
#   CHROME=/path/to/chrome scripts/check-browsers.sh    # also EDGE and FIREFOX
#
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/environment.sh
require_environment

info "Browsers on this computer"
if ! python -m tests.browser.find; then
    error "No browser found to test with. See the hints above."
    exit 1
fi

info "Testing with the browsers that were found"
pytest -q tests/browser "$@"
