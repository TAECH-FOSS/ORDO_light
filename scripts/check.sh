#!/usr/bin/env bash
#
# Runs all quick checks: format, linter, types and tests. Needs scripts/setup-dev.sh to have been run.
# The tests in real browsers are separate: scripts/check-browsers.sh
#
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
source scripts/environment.sh
require_environment
check_javascript

info "Format and linter"
ruff format --check src tests scripts
ruff check src tests scripts
info "Types"
mypy
info "Tests"
pytest -q -rs
info "All checks passed. In real browsers: scripts/check-browsers.sh"
