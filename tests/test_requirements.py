"""Checks that the machine-readable requirements are well-formed."""

import json
import re
from pathlib import Path
from typing import Any

import jsonschema

REQUIREMENTS_DIR = Path(__file__).resolve().parent.parent / "requirements"


def _load(name: str) -> Any:
    return json.loads((REQUIREMENTS_DIR / name).read_text(encoding="utf-8"))


def test_requirements_match_schema() -> None:
    jsonschema.validate(_load("requirements.json"), _load("requirements.schema.json"))


def test_requirement_ids_are_unique() -> None:
    ids = [r["id"] for r in _load("requirements.json")["requirements"]]
    assert len(ids) == len(set(ids))


def test_related_ids_exist() -> None:
    requirements = _load("requirements.json")["requirements"]
    ids = {r["id"] for r in requirements}
    for r in requirements:
        for related in r.get("related", []):
            assert related in ids, f"{r['id']} refers to unknown requirement {related}"


def test_requirements_are_ordered_by_group() -> None:
    ids = [r["id"] for r in _load("requirements.json")["requirements"]]
    order = {"ORG": 0, "UI": 1, "DATA": 2, "REPO": 3}
    assert ids == sorted(ids, key=lambda i: (order[i.split("-")[0]], i))


def test_references_in_code_and_tests_exist() -> None:
    """Lines like "Implements: ORG-001, ORG-002" may only name known requirements."""
    ids = {r["id"] for r in _load("requirements.json")["requirements"]}
    root = REQUIREMENTS_DIR.parent
    for folder in ("src", "scripts", "tests"):
        for path in (root / folder).rglob("*.py"):
            for line in re.findall(
                r"^(?:Implements|Verifies): (.+)$", path.read_text("utf-8"), re.M
            ):
                unknown = set(line.split(", ")) - ids
                assert not unknown, f"{path.name}: unknown requirement {unknown}"
