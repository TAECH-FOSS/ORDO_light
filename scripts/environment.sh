# Used by the other scripts: messages and the check for the development environment.
# shellcheck shell=bash

info()  { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn()  { printf '\033[1;33mNote:\033[0m %s\n' "$*" >&2; }
error() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; }

# Puts .venv first in PATH, or says how to create it. Expects the root of the repository as the current folder.
require_environment() {
    local tool
    export PATH="${PWD}/.venv/bin:${PATH}"
    for tool in python pytest ruff mypy; do
        if [[ ! -x ".venv/bin/${tool}" ]] || ! ".venv/bin/${tool}" --version >/dev/null 2>&1; then
            error "The development environment is missing or incomplete (${tool} in .venv)."
            error "Set it up with: scripts/setup-dev.sh"
            exit 1
        fi
    done
}

# The JavaScript tests need JavaScriptCore (part of macOS) or Node.
check_javascript() {
    [[ -x /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc ]] && return
    command -v node >/dev/null 2>&1 && return
    warn "Node was not found, so the JavaScript tests are skipped."
    warn "Install it with your package manager or from https://nodejs.org"
}
