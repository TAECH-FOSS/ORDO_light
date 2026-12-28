"""Opens the Organiser with synthetic data in every browser that is available."""

import json
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from generate_synthetic_data import generate

from ordo_light.organiser.builder import TEMPLATE, write_program
from ordo_light.organiser.data import write_version
from tests.browser.find import NAMES, find
from tests.browser.pages import Page, open_page

# Errors are collected, and a saved file is kept in the page instead of the downloads folder.
_PREPARE = """(() => {
  window.problems = []; window.saved = null;
  addEventListener("error", e => problems.push(e.message));
  addEventListener("unhandledrejection", e => problems.push(String(e.reason)));
  Files.download = (content, name) => { saved = { content: Core.copy(content), name }; };
})()"""


@pytest.fixture(scope="session")
def files(tmp_path_factory: pytest.TempPathFactory) -> list[list[str]]:
    folder = tmp_path_factory.mktemp("synthetic")
    for plan in generate(datetime.now(UTC)):
        write_version(folder, plan)
    paths = sorted(folder.glob("*.json"))
    return [[path.name, path.read_text("utf-8")] for path in paths]


@pytest.fixture(scope="session")
def program(tmp_path_factory: pytest.TempPathFactory) -> Path:
    folder = tmp_path_factory.mktemp("program")
    return write_program(folder, "en", "Club", TEMPLATE / "logo.svg")


@pytest.fixture(params=[name for name in NAMES if find(name).program])
def page(request: pytest.FixtureRequest, program: Path, files: list[list[str]]) -> Iterator[Page]:
    browser = find(request.param)
    assert browser.program is not None
    page = open_page(request.param, browser.program)
    try:
        page.open(program.as_uri())
        page.run(_PREPARE)
        page.run(
            f"void filesChosen(Promise.resolve({json.dumps(files)}"
            ".map(([name, text]) => new File([text], name))))"
        )
        page.click("#dialog .names button")
        page.wait("!document.querySelector('#dialog').open")
        yield page
        assert page.run("problems") == []
    finally:
        page.close()
