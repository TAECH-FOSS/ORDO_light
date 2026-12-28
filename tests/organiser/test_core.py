"""Dates, states, versions and merging in core.js, texts in i18n.js, formatted
text in richtext.js.

Verifies: ORG-003, ORG-004, ORG-005, ORG-006, ORG-007, ORG-008, ORG-017, ORG-018, UI-012, DATA-001
"""

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from ordo_light.organiser.data import FORMAT, empty_plan, file_name
from tests.organiser.javascript import run


def test_core(tmp_path: Path) -> None:
    script = (Path(__file__).parent / "core_test.js").read_text(encoding="utf-8")
    assert run(tmp_path, script).startswith("OK")


def test_formatted_text(tmp_path: Path) -> None:
    script = (Path(__file__).parent / "richtext_test.js").read_text(encoding="utf-8")
    assert run(tmp_path, script).startswith("OK")


@pytest.mark.parametrize(
    ("language", "expected"), [("en", "1 task|2 tasks"), ("de", "1 Aufgabe|2 Aufgaben")]
)
def test_texts_with_plural(tmp_path: Path, language: str, expected: str) -> None:
    script = 'output([1, 2].map(n => t("count.tasks", { n })).join("|"))'
    assert run(tmp_path, script, language) == expected


def test_program_reads_an_empty_plan(tmp_path: Path) -> None:
    script = f"output(Core.check({json.dumps(empty_plan('en'))}).projects.length)"
    assert run(tmp_path, script) == "1"


def test_python_and_program_agree(tmp_path: Path) -> None:
    time = datetime(2027, 1, 5, 9, 7, 3, tzinfo=UTC).isoformat()
    result = run(tmp_path, f'output(Core.FORMAT + " " + Core.fileName("{time}"))')
    assert result == f"{FORMAT} {file_name(time)}"
