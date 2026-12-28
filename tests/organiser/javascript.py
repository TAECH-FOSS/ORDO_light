"""Runs parts of the Organiser's JavaScript without a browser."""

import shutil
import subprocess
from pathlib import Path

import pytest

from ordo_light.organiser.builder import TEMPLATE, texts_script

_JAVASCRIPT_CORE = Path(
    "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
)
_SCRIPTS = ("i18n.js", "core.js", "richtext.js")
_OUTPUT = 'const output = typeof print === "function" ? print : console.log;\n'


def run(tmp_path: Path, script: str, language: str = "en") -> str:
    """Runs a script after the _SCRIPTS and returns what it passes to ``output``."""
    program = str(_JAVASCRIPT_CORE) if _JAVASCRIPT_CORE.exists() else shutil.which("node")
    if program is None:
        pytest.skip("neither JavaScriptCore nor Node available")
    source = "\n".join((TEMPLATE / name).read_text("utf-8") for name in _SCRIPTS)
    file = tmp_path / "test.js"
    file.write_text(texts_script(language) + source + "\n" + _OUTPUT + script, encoding="utf-8")
    result = subprocess.run([program, str(file)], capture_output=True, text=True, check=False)
    assert result.returncode == 0, result.stdout + result.stderr
    return result.stdout.strip()
