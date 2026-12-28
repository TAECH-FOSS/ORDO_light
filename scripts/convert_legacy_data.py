"""Converts data files of the predecessor (Organisator 3.x, data format 3) to the Organiser.

    python scripts/convert_legacy_data.py SOURCE_FOLDER TARGET_FOLDER

Every file ``BJ-Daten_*.json`` becomes one file ``Organiser-Data_*.json``. Version IDs and ancestors
are kept, so the history stays complete and parallel versions can still be merged. The Organiser no
longer has some fields of tasks (REMOVED_FIELDS); their content is appended to the description.
The source files are only read. German names appear here only because the old format uses them.

Implements: DATA-004
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from ordo_light.organiser.data import FORMAT, write_version

LEGACY_FORMAT = 3
LEGACY_PATTERN = "BJ-Daten*.json"
EVERYONE = "ALLE"

STATUS = {
    "offen": "open",
    "in Arbeit": "in_progress",
    "erledigt": "done",
    "entfällt": "cancelled",
}
KIND = {"wiederkehrend": "recurring", "einmalig": "one_off"}

REMOVED_FIELDS = {"kanal": "Kanal", "braucht": "Braucht", "liefert": "Liefert"}

LISTS = {
    "personen": "people",
    "projekte": "projects",
    "pakete": "packages",
    "aufgaben": "tasks",
    "sitzungen": "meetings",
}
FIELDS = {
    "version": {"id": "id", "zeit": "time", "von": "by", "vorgaenger": "ancestors"},
    "people": {
        "id": "id",
        "vorname": "firstName",
        "nachname": "lastName",
        "kuerzel": "initials",
        "funktion": "role",
        "email": "email",
    },
    "projects": {
        "id": "id",
        "name": "name",
        "verantwortlich": "owners",
        "stichtag": "keyDate",
        "bedeutung": "keyDateMeaning",
        "hinweis": "remark",
    },
    "packages": {"id": "id", "projekt": "project", "name": "name"},
    "tasks": {
        "id": "id",
        "art": "kind",
        "projekt": "project",
        "paket": "package",
        "titel": "title",
        "zustaendig": "assignees",
        "status": "status",
        "beschreibung": "description",
        "notizen": "notes",
        "startWochen": "startWeeks",
        "dauerWochen": "durationWeeks",
        "eigenerStichtag": "ownKeyDate",
        "terminquelle": "dateSource",
        "start": "start",
        "ende": "end",
    },
    "notes": {"id": "id", "zeit": "time", "von": "by", "text": "text"},
    "meetings": {
        "id": "id",
        "datum": "date",
        "uhrzeit": "time",
        "ort": "place",
        "thema": "topic",
        "tagesordnung": "agenda",
    },
}


def _rename(kind: str, entry: dict[str, Any]) -> dict[str, Any]:
    if unknown := entry.keys() - FIELDS[kind].keys():
        raise ValueError(f"unknown fields in {kind}: {', '.join(sorted(unknown))}")
    return {FIELDS[kind][key]: value for key, value in entry.items()}


def _convert_task(entry: dict[str, Any]) -> dict[str, Any]:
    kept = {key: value for key, value in entry.items() if key not in REMOVED_FIELDS}
    task = _rename("tasks", kept)
    removed = [f"{label}: {entry[key]}" for key, label in REMOVED_FIELDS.items() if entry.get(key)]
    task["description"] = "\n".join(filter(None, [task["description"], *removed]))
    task["status"] = STATUS[task["status"]]
    task["kind"] = KIND[task["kind"]]
    task["notes"] = [_rename("notes", note) for note in task["notes"]]
    return task


def _convert_person(entry: dict[str, Any]) -> dict[str, Any]:
    person = _rename("people", entry)
    return person | {"everyone": True} if person["initials"] == EVERYONE else person


def convert(legacy: dict[str, Any]) -> dict[str, Any]:
    if legacy.get("format") != LEGACY_FORMAT:
        raise ValueError(
            f"data format {legacy.get('format')} instead of {LEGACY_FORMAT}; "
            "please open and save it once with the latest Organisator 3.x"
        )
    if unknown := legacy.keys() - LISTS.keys() - {"format", "version"}:
        raise ValueError(f"unknown entries: {', '.join(sorted(unknown))}")
    plan: dict[str, Any] = {"format": FORMAT, "version": _rename("version", legacy["version"])}
    converters = {"people": _convert_person, "tasks": _convert_task}
    for old, new in LISTS.items():
        plan[new] = [
            converters[new](entry) if new in converters else _rename(new, entry)
            for entry in legacy[old]
        ]
    plan["milestones"] = []  # did not exist in the old format, nor did the conflicts
    plan["conflicts"] = []
    return plan


def convert_folder(source: Path, target: Path) -> list[Path]:
    """Converts everything first and only then writes, so that an error leaves nothing half done."""
    files = sorted(source.glob(LEGACY_PATTERN))
    if not files:
        raise ValueError(f"no files {LEGACY_PATTERN} in {source}")
    plans = []
    for path in files:
        try:
            plans.append(convert(json.loads(path.read_text(encoding="utf-8"))))
        except (KeyError, ValueError) as error:
            raise ValueError(f"{path.name}: {error}") from error
    return [write_version(target, plan) for plan in plans]


def main() -> int:
    parser = argparse.ArgumentParser(description="Converts data files of the Organisator 3.x.")
    parser.add_argument("source", type=Path, help="folder with BJ-Daten_*.json")
    parser.add_argument("target", type=Path, help="folder for Organiser-Data_*.json")
    args = parser.parse_args()
    try:
        written = convert_folder(args.source, args.target)
    except (OSError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    print(f"{len(written)} files written to {args.target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
