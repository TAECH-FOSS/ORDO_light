"""Data files of the Organiser. The program itself reads and writes them in the browser (core.js).

Implements: DATA-001
"""

import json
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ordo_light.organiser.builder import load_texts

FORMAT = 7  # same as FORMAT in template/core.js
DATA_FOLDER = "DATABASE"
FILE_PATTERN = "Organiser-Data*.json"

Plan = dict[str, Any]


def timestamp(moment: datetime) -> str:
    """Point in time in UTC, written like ``Date.toISOString`` in the browser."""
    utc = moment.astimezone(UTC)
    return f"{utc:%Y-%m-%dT%H:%M:%S}.{utc.microsecond // 1000:03d}Z"


def file_name(time: str) -> str:
    """Name with the version stamp in local time, like ``Core.fileName`` in the browser."""
    return f"Organiser-Data_{datetime.fromisoformat(time).astimezone():%Y-%m-%d_%H-%M-%S}.json"


def write_version(folder: Path, plan: Plan) -> Path:
    """Writes one version. An existing file is never overwritten."""
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / file_name(plan["version"]["time"])
    with path.open("x", encoding="utf-8", newline="\n") as file:
        json.dump(plan, file, ensure_ascii=False)
    return path


def empty_plan(language: str) -> Plan:
    """Initial data for an organisation that starts from scratch."""
    texts = load_texts(language)
    blank = {"lastName": "", "role": "", "email": ""}
    return {
        "format": FORMAT,
        "lastNumber": 0,  # the program numbers the entries when it opens the file
        "version": {
            "id": f"start-{uuid.uuid4().hex}",
            "time": timestamp(datetime.now(UTC)),
            "by": "Start",
            "ancestors": [],
        },
        "people": [
            {
                "id": "p1",
                "firstName": texts["start.everyone"],
                "initials": texts["start.everyoneInitials"],
                "everyone": True,
                **blank,
            },
            {
                "id": "p2",
                "firstName": texts["start.me"],
                "initials": texts["start.meInitials"],
                **blank,
            },
        ],
        "projects": [
            {
                "id": "j1",
                "name": texts["start.project"],
                "owners": [],
                "keyDate": None,
                "keyDateMeaning": "",
                "remark": "",
            }
        ],
        "packages": [],
        "milestones": [],
        "tasks": [],
        "meetings": [],
        "conflicts": [],
    }


def write_first_version(folder: Path, plan: Plan) -> Path:
    """Creates the first data file. Existing data is left untouched."""
    if existing := sorted(folder.glob(FILE_PATTERN)):
        raise ValueError(f"{existing[0]} already exists. This command is only for the first start.")
    return write_version(folder, plan)
