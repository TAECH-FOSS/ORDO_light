"""Rules for the content of the repository.

Verifies: REPO-002, REPO-005
"""

import json
import re
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
REAL_DATA = REPO_ROOT / "tests" / "testdata" / "real" / "DATABASE"


def _git(*arguments: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *arguments], cwd=REPO_ROOT, capture_output=True, text=True, check=False
    )


def _repository_files() -> list[Path]:
    """Every file that is, or could be, committed."""
    listed = _git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    if listed.returncode != 0:
        pytest.skip("not a Git working copy")
    return [p for name in listed.stdout.split("\0") if name and (p := REPO_ROOT / name).is_file()]


@pytest.mark.parametrize(
    "path",
    [
        "tests/testdata/real/DATABASE/Organiser-Data_2027-01-05_09-07-03.json",
        "tests/testdata/synthetic/DATABASE/Organiser-Data_2027-01-05_09-07-03.json",
        "Organiser-Data_2027-01-05_09-07-03.json",
        "BJ-Daten_2027-01-05_09-07-03.json",
        "somewhere/DATABASE/any.json",
        "output/Organiser_4.0.0_en.html",
        "list.xlsx",
    ],
)
def test_data_is_ignored_by_git(path: str) -> None:
    result = _git("check-ignore", "--no-index", path)
    if result.returncode == 128:
        pytest.skip("not a Git working copy")
    assert result.returncode == 0, f"{path} could be committed"


def test_no_personal_data_in_the_repository() -> None:
    """Compares with the real data, if it is available on this computer."""
    terms: set[str] = set()
    for path in REAL_DATA.glob("*.json"):
        for person in json.loads(path.read_text(encoding="utf-8"))["people"]:
            if not person.get("everyone"):
                full_name = f"{person['firstName']} {person['lastName']}".strip()
                terms |= {full_name, person["lastName"], person["email"]}
    terms = {term for term in terms if len(term) > 3}
    if not terms:
        pytest.skip("no real data on this computer")
    pattern = re.compile(rf"\b(?:{'|'.join(map(re.escape, sorted(terms)))})\b")
    # The names themselves are not printed.
    found = [
        f"{path.relative_to(REPO_ROOT)}:{number}"
        for path in _repository_files()
        for number, line in enumerate(path.read_text("utf-8", "ignore").splitlines(), start=1)
        if pattern.search(line)
    ]
    assert found == [], "Personal data in: " + ", ".join(found)


def test_lf_line_endings() -> None:
    crlf = [
        str(path.relative_to(REPO_ROOT))
        for path in _repository_files()
        if b"\r\n" in (content := path.read_bytes()) and b"\0" not in content[:8192]
    ]
    assert crlf == []
