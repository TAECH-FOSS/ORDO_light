"""Generates fictional data for development and testing.

    python scripts/generate_synthetic_data.py [--output FOLDER]

The folder contains four versions of one plan: a start, a change and two parallel changes with a
conflict. All names are invented. Dates are relative to today, so every state occurs.

Implements: DATA-003
"""

import argparse
import copy
import random
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from ordo_light.organiser.data import (
    DATA_FOLDER,
    FILE_PATTERN,
    FORMAT,
    Plan,
    timestamp,
    write_version,
)

DEFAULT_OUTPUT = Path(__file__).resolve().parent.parent / "tests" / "testdata" / "synthetic"

PEOPLE = [
    ("Ada", "Example", "AdEx", "Chair"),
    ("Ben", "Sample", "BeSa", "Treasurer"),
    ("Cleo", "Fictional", "ClFi", "Secretary"),
    ("Dan", "Placeholder", "DaPl", "Events"),
    ("Eve", "Invented", "EvIn", "Publicity"),
]
# name, days from today to the key date (None: missing), meaning of the key date
PROJECTS = [
    ("Summer concert", 60, "Day of the concert"),
    ("Training weekend", 20, "First day"),
    ("Annual meeting", 150, "Day of the meeting"),
    ("Club trip", None, "Departure"),
]
PACKAGES = {
    "Preparation": ["Book the venue", "Set the budget", "Ask for helpers", "Draw up the timetable"],
    "Publicity": ["Design the poster", "Send the invitations", "Write to the press"],
    "Follow-up": ["Thank the helpers", "Settle the accounts"],
}
# project, days from today, name
MILESTONES = [
    ("j1", 12, "Programme decided"),
    ("j1", 40, "Ticket sales start"),
    ("j2", 10, "Final list of participants"),
    ("j3", -20, "Date agreed"),
]
START_WEEKS = {"Preparation": (-16, -4), "Publicity": (-9, -3), "Follow-up": (1, 2)}


def _first_version(rng: random.Random, today: date) -> Plan:
    people = [
        {
            "id": f"p{number}",
            "firstName": first,
            "lastName": last,
            "initials": initials,
            "role": role,
            "email": f"{first.lower()}@example.org",
        }
        for number, (first, last, initials, role) in enumerate(PEOPLE, start=1)
    ]
    everyone = {
        "id": "p0",
        "firstName": "Everyone",
        "lastName": "",
        "initials": "ALL",
        "role": "",
        "email": "",
        "everyone": True,
    }
    plan: Plan = {
        "format": FORMAT,
        "lastNumber": 0,
        "version": {},
        "people": [everyone, *people],
        "projects": [],
        "packages": [],
        "milestones": [],
        "tasks": [],
        "conflicts": [],
        "meetings": [
            {
                "id": f"m{number}",
                "date": (today + timedelta(days=days)).isoformat(),
                "time": "19:30",
                "place": "Club room",
                "topic": "Committee meeting",
                "agenda": "1. Welcome\n2. Backlog\n3. Any other business",
            }
            for number, days in enumerate((-40, 9, 65), start=1)
        ],
    }
    for number, (name, days, meaning) in enumerate(PROJECTS, start=1):
        project = f"j{number}"
        plan["projects"].append(
            {
                "id": project,
                "name": name,
                "owners": [rng.choice(people)["id"]],
                "keyDate": None if days is None else (today + timedelta(days=days)).isoformat(),
                "keyDateMeaning": meaning,
                "remark": "",
            }
        )
        for package, titles in PACKAGES.items():
            package_id = f"{project}-{package}"
            plan["packages"].append({"id": package_id, "project": project, "name": package})
            for title in titles:
                start = rng.randint(*START_WEEKS[package])
                plan["tasks"].append(
                    {
                        "id": f"t{len(plan['tasks']) + 1}",
                        "kind": "recurring",
                        "project": project,
                        "package": package_id,
                        "title": title,
                        "assignees": [p["id"] for p in rng.sample(people, rng.randint(0, 2))],
                        "status": rng.choices(
                            ["open", "in_progress", "done", "cancelled"], [8, 3, 5, 1]
                        )[0],
                        "description": "",
                        "notes": [],
                        "startWeeks": None if rng.random() < 0.1 else start,
                        "durationWeeks": rng.randint(1, 3),
                        "ownKeyDate": None,
                        "dateSource": "",
                    }
                )
    for number, (project, days, name) in enumerate(MILESTONES, start=1):
        plan["milestones"].append(
            {
                "id": f"s{number}",
                "project": project,
                "name": name,
                "date": (today + timedelta(days=days)).isoformat(),
            }
        )
    # One task per state, so that each occurs whatever the random numbers are.
    for title, status, start_days, end_days in (
        ("Renew the insurance", "open", -30, -10),
        ("Update the website", "open", -5, 15),
        ("Tidy the store room", "in_progress", -5, 15),
        ("Order new folders", "open", 7, 20),
        ("Collect ideas", "open", None, None),
    ):
        plan["tasks"].append(
            {
                "id": f"t{len(plan['tasks']) + 1}",
                "kind": "one_off",
                "project": "j3",
                "package": "",
                "title": title,
                "assignees": ["p1"],
                "status": status,
                "description": "",
                "notes": [],
                "start": start_days
                if start_days is None
                else (today + timedelta(days=start_days)).isoformat(),
                "end": end_days
                if end_days is None
                else (today + timedelta(days=end_days)).isoformat(),
            }
        )
    return plan


def generate(now: datetime, seed: int = 1) -> list[Plan]:
    """Returns the versions: start, one change, and two parallel changes based on it."""
    first = _first_version(random.Random(seed), now.date())

    def version(
        base: Plan | None, name: str, by: str, days_ago: int, change: Callable[[Plan], None]
    ) -> Plan:
        plan = copy.deepcopy(base or first)
        time = timestamp(now - timedelta(days=days_ago))
        ancestors = [*base["version"]["ancestors"], base["version"]["id"]] if base else []
        plan["version"] = {"id": name, "time": time, "by": by, "ancestors": ancestors}
        change(plan)
        return plan

    def second_change(plan: Plan) -> None:
        plan["tasks"][0]["status"] = "done"
        plan["tasks"][1]["notes"].append(
            {
                "id": "n1",
                "time": plan["version"]["time"],
                "by": "AdEx",
                "text": "Same budget as last year",
            }
        )

    def mine(plan: Plan) -> None:
        plan["tasks"][2]["title"] = "Ask the parents for help"
        plan["tasks"][3]["assignees"] = ["p1"]

    def theirs(plan: Plan) -> None:
        plan["tasks"][2]["title"] = "Ask the sponsors for help"
        plan["tasks"][4]["status"] = "in_progress"

    start = version(None, "synthetic-1", "AdEx", 6, lambda plan: None)
    second = version(start, "synthetic-2", "AdEx", 4, second_change)
    return [
        start,
        second,
        version(second, "synthetic-3a", "BeSa", 2, mine),
        version(second, "synthetic-3b", "ClFi", 1, theirs),
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description="Generates fictional data for the Organiser.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="default: %(default)s")
    folder = parser.parse_args().output / DATA_FOLDER
    for old in folder.glob(FILE_PATTERN):
        old.unlink()
    for plan in generate(datetime.now(UTC)):
        write_version(folder, plan)
    print(f"Written: {folder}")


if __name__ == "__main__":
    main()
