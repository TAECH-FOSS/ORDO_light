#!/usr/bin/env bash
#
# Sets up the local development environment for ORDO light.
#
#   1. Finds a Python interpreter that satisfies the minimum version in .python-version.
#   2. Creates a local virtual environment in .venv (recreated from scratch every run).
#   3. Installs the project in editable mode together with all development dependencies.
#   4. Generates synthetic data in tests/testdata/synthetic/.
#
# Usage:
#   scripts/setup-dev.sh                         # automatic interpreter detection
#   PYTHON=/path/to/python scripts/setup-dev.sh  # use a specific interpreter
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="${REPO_ROOT}/.venv"
REQUIRED_VERSION="$(tr -d '[:space:]' < "${REPO_ROOT}/.python-version")"
REQUIRED_MAJOR="${REQUIRED_VERSION%%.*}"
REQUIRED_MINOR="${REQUIRED_VERSION#*.}"
REQUIRED_MINOR="${REQUIRED_MINOR%%.*}"

source "${REPO_ROOT}/scripts/environment.sh"

# Prints "major.minor" of the given interpreter, or nothing if it cannot be run.
python_version() {
    "$1" -c 'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")' 2>/dev/null || true
}

is_sufficient() {
    local version="$1" major minor
    [[ -n "${version}" ]] || return 1
    major="${version%%.*}"
    minor="${version#*.}"
    (( major > REQUIRED_MAJOR || (major == REQUIRED_MAJOR && minor >= REQUIRED_MINOR) ))
}

# --- 1. Check Python version ---------------------------------------------------------------------
info "Required Python version: >= ${REQUIRED_VERSION}"

# The environment is about to be deleted, so its interpreter must not be used to recreate it.
# Remove .venv from PATH in case it is currently activated (e.g. in a VS Code terminal).
PATH="$(printf '%s' "${PATH}" | tr ':' '\n' | grep -vxF "${VENV_DIR}/bin" | paste -sd ':' -)"
export PATH
unset VIRTUAL_ENV

if [[ -n "${PYTHON:-}" && "$(command -v "${PYTHON}" || true)" == "${VENV_DIR}/"* ]]; then
    error "PYTHON points into .venv, which is recreated by this script. Use a system interpreter."
    exit 1
fi

if [[ -n "${PYTHON:-}" ]]; then
    candidates=("${PYTHON}")
else
    candidates=(python3.14 python3.13 python3.12 python3 python)
fi

PYTHON_BIN=""
for candidate in "${candidates[@]}"; do
    command -v "${candidate}" >/dev/null 2>&1 || continue
    version="$(python_version "${candidate}")"
    if is_sufficient "${version}"; then
        PYTHON_BIN="$(command -v "${candidate}")"
        break
    fi
    [[ -n "${version}" ]] && info "Skipping ${candidate} (Python ${version} is too old)"
done

if [[ -z "${PYTHON_BIN}" ]]; then
    error "No Python >= ${REQUIRED_VERSION} found."
    error "Install a suitable version (e.g. 'brew install python@${REQUIRED_VERSION}' or via pyenv)"
    error "or point to one explicitly: PYTHON=/path/to/python scripts/setup-dev.sh"
    exit 1
fi

info "Using ${PYTHON_BIN} (Python $(python_version "${PYTHON_BIN}"))"

# --- 2. Create virtual environment ---------------------------------------------------------------
if [[ -d "${VENV_DIR}" ]]; then
    info "Removing existing virtual environment"
    rm -rf "${VENV_DIR}"
fi

info "Creating virtual environment in .venv"
"${PYTHON_BIN}" -m venv "${VENV_DIR}"

# --- 3. Install dependencies ---------------------------------------------------------------------
info "Installing project and development dependencies"
"${VENV_DIR}/bin/python" -m pip install --quiet --upgrade pip
"${VENV_DIR}/bin/python" -m pip install --quiet --editable "${REPO_ROOT}[dev]"

# --- 4. Synthetic data -----------------------------------------------------------------------------
# Dates are relative to today, so the data is generated anew every time.
info "Generating synthetic data in tests/testdata/synthetic/"
"${VENV_DIR}/bin/python" "${REPO_ROOT}/scripts/generate_synthetic_data.py"

check_javascript
info "Done. Activate the environment with:  source .venv/bin/activate"
