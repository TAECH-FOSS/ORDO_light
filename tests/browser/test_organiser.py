"""The Organiser in real browsers. Run it with scripts/check-browsers.sh.

Verifies: ORG-001, ORG-006, ORG-017, ORG-018, ORG-019, ORG-021, UI-020
"""

import json
from typing import Any

import pytest

from tests.browser.pages import Page

ROW = "#content .task"
TASK_BOX = f"{ROW} .pending"
PANEL_BOX = "#detail .pending"
PAGE_BOX = "#content .pending[data-page]"
DESCRIPTION = "#detail .editor[data-field=description]"
FIRST_TASK = f"taskOf(document.querySelector('{ROW}').dataset.id)"


def go(page: Page, view: str) -> None:
    page.click(f"#menu [data-view={view}]")


def visible(page: Page, selector: str) -> bool:
    shown = f"[...document.querySelectorAll('{selector}')].some(e => e.getClientRects().length)"
    return bool(page.run(shown))


def choose(page: Page, selector: str, value: str) -> None:
    """Changes a selection. Its list belongs to the operating system and cannot be clicked."""
    page.run(
        f"(() => {{ const e = document.querySelector('{selector}'); e.value = '{value}';"
        "for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true }));"
        "})()"
    )
    page.wait("!waiting")


def answer(page: Page, value: str) -> None:
    page.click(f'#dialog button[value="{value}"]')
    page.wait("!document.querySelector('#dialog').open")


def lists(page: Page) -> Any:
    return page.run("Core.LISTS.map(list => data[list])")


def open_first_task(page: Page) -> None:
    go(page, "tasks")
    page.click(f"{ROW} .title")
    page.wait("ui.open")


@pytest.mark.parametrize(
    "view",
    ["dashboard", "tasks", "schedule", "meeting", "meetings", "projects", "people", "changes"],
)
def test_every_page_is_shown(page: Page, view: str) -> None:
    go(page, view)
    assert page.run("ui.view") == view
    assert visible(page, "#content h1")


def test_change_in_the_list_has_to_be_confirmed(page: Page) -> None:
    go(page, "tasks")
    before = page.run(f"{FIRST_TASK}.status")
    choose(page, f"{ROW} select", "cancelled")
    assert visible(page, TASK_BOX)
    assert page.run(f"{FIRST_TASK}.status") == before
    page.click(f"{TASK_BOX} [data-do=discardEdit]")
    assert not visible(page, TASK_BOX)
    assert page.run(f"document.querySelector('{ROW} select').value") == before
    choose(page, f"{ROW} select", "cancelled")
    page.click(f"{TASK_BOX} [data-do=applyEdit]")
    assert page.run(f"{FIRST_TASK}.status") == "cancelled"


def test_one_click_applies_what_was_just_typed(page: Page) -> None:
    open_first_task(page)
    before = page.run("taskOf(ui.open).title")
    page.click("#detail textarea")
    page.press("End")
    page.type(" new")
    assert visible(page, PANEL_BOX)
    assert page.run("taskOf(ui.open).title") == before
    page.click(f"{PANEL_BOX} [data-do=applyEdit]")
    assert "new" in page.run("taskOf(ui.open).title")
    assert not visible(page, PANEL_BOX)


def test_reference_to_a_person(page: Page) -> None:
    """The list of choices has to stay open while typing."""
    open_first_task(page)
    page.click(DESCRIPTION)
    page.type("Ask @")
    page.wait("!document.querySelector('#choices').hidden")
    page.type("Ben")
    page.wait("document.querySelector('#choices button').textContent.startsWith('Ben Sample')")
    page.press("Enter")
    page.wait(f"document.querySelector('{DESCRIPTION} .reference')")
    page.press("Enter", control=True)
    assert "[[people:" in page.run("taskOf(ui.open).description")


def test_note_needs_no_further_confirmation(page: Page) -> None:
    open_first_task(page)
    count = page.run("taskOf(ui.open).notes.length")
    page.click("#detail .editor[data-field=note]")
    page.type("Called today")
    assert not visible(page, PANEL_BOX)
    page.click("#detail [data-do=addNote]")
    assert page.run("taskOf(ui.open).notes.length") == count + 1


def test_leaving_a_task_asks(page: Page) -> None:
    open_first_task(page)
    page.click("#detail textarea")
    page.type("x")
    page.press("Escape")
    page.wait("document.querySelector('#dialog').open")
    answer(page, "")
    assert visible(page, PANEL_BOX)
    go(page, "people")
    answer(page, "discard")
    assert page.run("ui.view") == "people"
    assert page.run("ui.edits.size") == 0


def test_changes_of_a_page_are_collected(page: Page) -> None:
    go(page, "projects")
    before = lists(page)
    page.click("#content input[data-list=projects][data-field=name]")
    page.press("End")
    page.type(" new")
    page.click("#content [data-do=move][data-list=projects][data-no='1']")
    assert lists(page) == before
    assert len(page.run("[...ui.pageEdits.keys()]")) == 2
    page.click(f"{PAGE_BOX} [data-do=discardEdit]")
    assert lists(page) == before
    assert not visible(page, PAGE_BOX)
    page.click("#content [data-do=move][data-list=projects][data-no='1']")
    page.click(f"{PAGE_BOX} [data-do=applyEdit]")
    order = [project["id"] for project in before[1]]
    assert page.run("data.projects.map(p => p.id)") == [order[1], order[0], *order[2:]]


def test_saving_asks_and_contains_everything(page: Page) -> None:
    go(page, "people")
    page.click("#content input[data-list=people][data-field=role]")
    page.press("End")
    page.type(" and more")
    page.click("#save")
    page.click("#dialog button[value=apply]")  # the instructions for the upload follow at once
    page.wait("saved")
    assert any("and more" in person["role"] for person in page.run("saved.content.people"))
    answer(page, "finished")
    assert not page.run("unsaved()")


def test_conflict_is_decided_by_the_people_responsible(page: Page) -> None:
    """The synthetic data contains a title changed by two people at the same time."""
    conflict = page.run("Core.openConflicts(data)[0]")
    task = f"taskOf('{conflict['entry']}')"
    owners = page.run(f"projectOf({task}.project).owners")
    other = page.run(
        f"data.people.find(p => !p.everyone && !{json.dumps(owners)}.includes(p.id)).id"
    )
    assert page.run(f"{task}.title") == conflict["before"]

    choose(page, "#header [data-do=me]", other)
    assert not visible(page, "#content .conflicts")
    page.run(f"onClick.open({{ dataset: {{ id: '{conflict['entry']}' }} }})")
    assert visible(page, "#detail .conflicts")
    assert not visible(page, "#detail .conflicts input")
    page.click("#detail textarea")
    page.type("x")
    page.click(f"{PANEL_BOX} [data-do=applyEdit]")
    assert page.run(f"{task}.title") == conflict["before"]
    page.click("#detail [data-do=close]")

    choose(page, "#header [data-do=me]", owners[0])
    page.click("#content [data-do=decide]")
    assert page.run("Core.openConflicts(data).length") == 1
    page.click("#content .conflicts label:nth-of-type(2)")
    page.click("#content [data-do=decide]")
    assert page.run(f"{task}.title") == conflict["values"][1]["value"]
    assert page.run("Core.openConflicts(data).length") == 0
    assert not visible(page, "#content .conflicts")
    page.click("#save")
    page.wait("saved")
    (decided,) = page.run("saved.content.conflicts")
    assert decided["decided"]["by"] == page.run("myInitials()")


def test_completed_project_is_only_shown_for_reference(page: Page) -> None:
    project = "data.projects[0]"
    name = page.run(f"{project}.name")
    tasks = page.run(f"data.tasks.filter(a => a.project === {project}.id).length")
    texts = "[...document.querySelectorAll('#content .group h2')].map(e => e.textContent)"
    go(page, "tasks")
    assert name in page.run(texts)
    go(page, "projects")
    page.click("#content [data-do=packages]")
    page.click("#content [data-do=closeProject]")
    answer(page, "yes")
    for view in ("dashboard", "tasks", "schedule", "meeting"):
        go(page, view)
        assert name not in page.run("document.querySelector('#content').innerText"), view
    assert page.run(f"data.tasks.filter(a => a.project === {project}.id).length") == tasks

    go(page, "projects")
    page.click("#content [data-do=pastProjects]")
    page.click("#content .read-only [data-do=packages]")
    page.click("#content .read-only [data-do=packageTasks]")
    changing = "input:enabled, select:enabled, [contenteditable=true], [data-do=deleteBase]"
    assert not visible(page, f"#content .read-only :is({changing})")
    page.click("#content .read-only .task .title")
    assert visible(page, "#detail .closed-note")
    assert not visible(page, f"#detail :is({changing}, textarea:enabled, [data-do=deleteTask])")
    page.click("#detail [data-do=close]")
    page.click("#content [data-do=reopen]")
    go(page, "tasks")
    assert name in page.run(texts)


def test_numbers_have_four_digits(page: Page) -> None:
    go(page, "tasks")
    numbers = page.run("[...document.querySelectorAll('#content .id')].map(e => e.dataset.number)")
    assert numbers
    assert all(len(number) == 6 and number.startswith("ID") for number in numbers)
