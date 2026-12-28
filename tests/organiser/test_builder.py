"""The generated HTML file.

Verifies: ORG-001, ORG-002, ORG-003, UI-005, UI-012, UI-019
"""

import json
import re
from pathlib import Path
from typing import Any

import pytest

from ordo_light.organiser import __version__
from ordo_light.organiser.builder import (
    TEMPLATE,
    build_page,
    languages,
    load_texts,
    write_program,
)

APP = "\n".join(
    (TEMPLATE / name).read_text("utf-8") for name in ("app.js", "storage.js", "richtext.js")
)


def _forms(text: Any) -> list[str]:
    return list(text.values()) if isinstance(text, dict) else [text]


@pytest.mark.parametrize("language", languages())
def test_page_is_a_single_file(language: str) -> None:
    page = build_page(language)
    assert "/*PROGRAM*/" not in page
    assert "/*STYLE*/" not in page
    assert "{{" not in page
    assert not any(x in page for x in ('src="http', 'href="http', "@import", "url("))
    assert page.count("</script>") == 1
    assert f'<html lang="{language}">' in page


def test_organisation_and_logo(tmp_path: Path) -> None:
    logo = tmp_path / "logo.png"
    logo.write_bytes(b"picture")
    page = build_page("en", 'Band <"A" & B>', logo)
    assert "<title>Band &lt;&quot;A&quot; &amp; B&gt; Organiser</title>" in page
    assert 'href="data:image/png;base64,cGljdHVyZQ=="' in page


def test_unknown_logo_type_is_refused(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="PNG, SVG or JPEG"):
        build_page("en", "Club", tmp_path / "logo.pdf")


def test_file_name_contains_version_and_language(tmp_path: Path) -> None:
    path = write_program(tmp_path, "de", "Club", TEMPLATE / "logo.svg")
    assert path.name == f"Organiser_{__version__}_de.html"


# --- Texts ---------------------------------------------------------------------------------------


def test_languages_have_the_same_texts() -> None:
    reference = load_texts("en")
    for language in languages():
        texts = load_texts(language)
        assert list(texts) == list(reference), f"{language}.json: other keys than en.json"
        for key, text in texts.items():
            used = {p for form in _forms(text) for p in re.findall(r"\{(\w+)\}", form)}
            expected = {p for f in _forms(reference[key]) for p in re.findall(r"\{(\w+)\}", f)}
            assert used == expected, f"{language}.json, {key}: other parameters than en.json"
            if isinstance(text, dict):
                assert "other" in text, f"{language}.json, {key}: the form 'other' is missing"
            # Texts are also used inside attributes.
            if not key.startswith("help."):
                assert '"' not in json.dumps(_forms(text), ensure_ascii=False).replace(
                    '", "', ""
                ).strip('[]"'), f"{language}.json, {key}: contains a straight quotation mark"


def test_every_text_used_by_the_program_exists() -> None:
    texts = load_texts("en")
    used = set(re.findall(r'\bt\((?:[^()"]*\? )?"([\w.]+)"', APP))
    assert len(used) > 150
    assert sorted(used - texts.keys()) == []


def test_every_text_is_used() -> None:
    """Keys put together by the program are recognised by their fixed beginning."""
    prefixes = {p for p in re.findall(r"`([\w.]+\.)\$\{", APP)} | {"start."}
    unused = [
        key
        for key in load_texts("en")
        if key != "locale" and f'"{key}"' not in APP and not key.startswith(tuple(prefixes))
    ]
    assert unused == []


def test_every_style_class_used_by_the_program_exists() -> None:
    style = (TEMPLATE / "style.css").read_text(encoding="utf-8")
    known = set(re.findall(r"\.([a-z][\w-]*)", style))
    used = {
        name
        for value in re.findall(r'class="([^"$]*)', APP)
        for name in re.findall(r"(?<![\w-])[a-z][\w-]*", value)
    }
    assert sorted(used - known) == []


# --- Design --------------------------------------------------------------------------------------


def test_colours_of_the_states() -> None:
    expected = {
        "open": "#ffec99",
        "in_progress": "#bfe5c6",
        "done": "#2e8b45",
        "cancelled": "#e4e7ec",
        "not_started": "#f59f00",
        "overdue": "#d32f2f",
        "no_date": "#d6c3f7",
        "no_key_date": "#b5d3f7",
    }
    style = (TEMPLATE / "style.css").read_text(encoding="utf-8")
    variables = dict(re.findall(r"--([\w-]+): (#\w+);", style))
    backgrounds = dict(re.findall(r"\.(s-\w+) \{ background: var\(--([\w-]+)\)", style))
    colours = re.search(r"const COLOUR = \{(.+?)\};", APP)
    assert colours is not None
    classes = dict(re.findall(r'(\w+): "(s-\w+)"', colours.group(1)))
    assert {state: variables[backgrounds[c]] for state, c in classes.items()} == expected


def test_order_of_the_fields_of_a_task() -> None:
    panel = APP[
        APP.index("function detail()") : APP.index("// ---", APP.index("function detail()"))
    ]
    fields = [
        'large("title")',
        '"description")',
        "statusSelect(a)",
        'data-field="project"',
        'data-field="package"',
        'data-do="assignee"',
        'data-field="kind"',
        'input("start"',
        'id="calculated"',
        'richHtml("tasks", a, "note"',
        "mentionsHtml(task)",
        'data-do="deleteTask"',
    ]
    positions = [panel.index(field) for field in fields]
    assert positions == sorted(positions)
