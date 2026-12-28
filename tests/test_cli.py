"""Command line ``ordo-light``.

Verifies: ORG-002, DATA-001
"""

from pathlib import Path

import pytest

import ordo_light
from ordo_light.cli import main


def test_version(capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit) as stop:
        main(["--version"])
    assert stop.value.code == 0
    assert ordo_light.__version__ in capsys.readouterr().out


def test_build_and_new(tmp_path: Path) -> None:
    output = ["--output", str(tmp_path), "--language", "de"]
    assert main(["organiser", "build", *output, "--organisation", "Club"]) == 0
    assert main(["organiser", "new", *output]) == 0
    (page,) = tmp_path.glob("Organiser_*_de.html")
    assert "<title>Club Organiser</title>" in page.read_text(encoding="utf-8")
    assert len(list((tmp_path / "DATABASE").glob("Organiser-Data_*.json"))) == 1


def test_errors_are_reported_without_traceback(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["organiser", "new", "--output", str(tmp_path)]) == 0
    assert main(["organiser", "new", "--output", str(tmp_path)]) == 1
    assert capsys.readouterr().err.startswith("Error: ")
