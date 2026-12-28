"""Data files: empty plan, synthetic data, conversion of the old format.

Verifies: DATA-001, DATA-003, DATA-004
"""

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from convert_legacy_data import convert, convert_folder
from generate_synthetic_data import generate

from ordo_light.organiser.data import FILE_PATTERN, empty_plan, write_first_version, write_version
from tests.organiser.javascript import run

NOW = datetime(2027, 1, 20, 12, tzinfo=UTC)


def test_existing_data_is_never_overwritten(tmp_path: Path) -> None:
    write_first_version(tmp_path, empty_plan("en"))
    with pytest.raises(ValueError, match="already exists"):
        write_first_version(tmp_path, empty_plan("en"))
    assert len(list(tmp_path.glob(FILE_PATTERN))) == 1


def test_same_file_name_is_refused(tmp_path: Path) -> None:
    plan = empty_plan("en")
    write_version(tmp_path, plan)
    with pytest.raises(FileExistsError):
        write_version(tmp_path, plan)


def test_synthetic_data_covers_every_state_and_a_conflict(tmp_path: Path) -> None:
    script = f"""
        const all = {json.dumps(generate(NOW))}.map(Core.check), first = all[0];
        const project = a => first.projects.find(p => p.id === a.project);
        const state = a => Core.state(a, Core.schedule(a, project(a)), "2027-01-20");
        const states = new Set(first.tasks.map(state));
        const [a, b] = Core.tips(all), merged = Core.merge(Core.commonAncestor(a, b, all), a, b);
        output(JSON.stringify([states.size, merged.data.conflicts.map(k => k.field)]));"""
    assert json.loads(run(tmp_path, script)) == [8, ["title"]]


def _legacy() -> dict[str, Any]:
    person = {"nachname": "", "funktion": "", "email": ""}
    task = {
        "projekt": "j1",
        "paket": "j1-X",
        "titel": "T",
        "zustaendig": ["p1"],
        "beschreibung": "B",
        "kanal": "K",
    }
    return {
        "format": 3,
        "version": {
            "id": "v2",
            "zeit": "2027-01-05T09:07:03.000Z",
            "von": "AdEx",
            "vorgaenger": ["v1"],
        },
        "personen": [
            person | {"id": "p1", "vorname": "Alle", "kuerzel": "ALLE"},
            person | {"id": "p2", "vorname": "Ada", "kuerzel": "AdEx"},
        ],
        "projekte": [
            {
                "id": "j1",
                "name": "P",
                "verantwortlich": ["p2"],
                "stichtag": "2027-01-23",
                "bedeutung": "M",
                "hinweis": "H",
            }
        ],
        "pakete": [{"id": "j1-X", "projekt": "j1", "name": "X"}],
        "aufgaben": [
            task
            | {
                "id": "w1",
                "art": "wiederkehrend",
                "status": "in Arbeit",
                "notizen": [{"id": "n", "zeit": "z", "von": "AdEx", "text": "offen"}],
                "startWochen": -2,
                "dauerWochen": 1,
                "eigenerStichtag": None,
                "braucht": "a",
                "liefert": "b",
                "terminquelle": "c",
            },
            task
            | {
                "id": "e1",
                "art": "einmalig",
                "status": "entfällt",
                "notizen": [],
                "start": "2027-01-01",
                "ende": "2027-01-02",
            },
        ],
        "sitzungen": [
            {
                "id": "s1",
                "datum": "2027-02-01",
                "uhrzeit": "19:30",
                "ort": "O",
                "thema": "T",
                "tagesordnung": "A",
            }
        ],
    }


def test_conversion_keeps_everything() -> None:
    plan = convert(_legacy())
    assert plan["version"] == {
        "id": "v2",
        "time": "2027-01-05T09:07:03.000Z",
        "by": "AdEx",
        "ancestors": ["v1"],
    }
    assert [p.get("everyone", False) for p in plan["people"]] == [True, False]
    recurring, one_off = plan["tasks"]
    assert (recurring["kind"], recurring["status"], recurring["startWeeks"]) == (
        "recurring",
        "in_progress",
        -2,
    )
    assert recurring["notes"] == [{"id": "n", "time": "z", "by": "AdEx", "text": "offen"}]
    assert recurring["description"] == "B\nKanal: K\nBraucht: a\nLiefert: b"
    assert not {"channel", "needs", "provides"} & recurring.keys()
    assert one_off["description"] == "B\nKanal: K"
    assert (one_off["kind"], one_off["status"], one_off["end"]) == (
        "one_off",
        "cancelled",
        "2027-01-02",
    )
    assert plan["projects"][0]["keyDate"] == "2027-01-23"
    assert plan["meetings"][0]["agenda"] == "A"


def test_conversion_refuses_what_it_does_not_know() -> None:
    legacy = _legacy()
    legacy["aufgaben"][0]["farbe"] = "rot"
    with pytest.raises(ValueError, match="unknown fields in tasks: farbe"):
        convert(legacy)
    with pytest.raises(ValueError, match="data format 2"):
        convert(_legacy() | {"format": 2})


def test_conversion_of_a_folder(tmp_path: Path) -> None:
    source, target = tmp_path / "old", tmp_path / "new"
    source.mkdir()
    (source / "BJ-Daten_1.json").write_text(json.dumps(_legacy()), encoding="utf-8")
    (written,) = convert_folder(source, target)
    assert json.loads(written.read_text(encoding="utf-8")) == convert(_legacy())
    with pytest.raises(ValueError, match="no files"):
        convert_folder(target, source)
