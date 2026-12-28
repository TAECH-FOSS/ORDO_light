"""Puts template, style, program and texts together into one HTML file without dependencies.

Implements: ORG-001, ORG-002, ORG-003
"""

import base64
import json
from html import escape
from pathlib import Path
from typing import Any

from ordo_light.organiser import __version__

_HERE = Path(__file__).resolve().parent
TEMPLATE = _HERE / "template"
LOCALES = _HERE / "locales"
DEFAULT_LOGO = TEMPLATE / "logo.svg"

_SCRIPTS = ("i18n.js", "core.js", "richtext.js", "storage.js", "app.js")
_IMAGE_TYPES = {
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def languages() -> list[str]:
    return sorted(path.stem for path in LOCALES.glob("*.json"))


def load_texts(language: str) -> dict[str, Any]:
    texts: dict[str, Any] = json.loads((LOCALES / f"{language}.json").read_text(encoding="utf-8"))
    return texts


def texts_script(language: str) -> str:
    """JavaScript that defines the constant TEXT; "<" is escaped so that no text ends the script."""
    texts = json.dumps(load_texts(language), ensure_ascii=False).replace("<", "\\u003c")
    return f"const TEXT = {texts};\n"


def _logo_url(logo: Path) -> str:
    image_type = _IMAGE_TYPES.get(logo.suffix.lower())
    if image_type is None:
        raise ValueError(f"{logo}: the logo must be a PNG, SVG or JPEG file")
    return f"data:{image_type};base64,{base64.b64encode(logo.read_bytes()).decode()}"


def _replace(page: str, marker: str, content: str) -> str:
    if marker not in page:
        raise ValueError(f"{marker} is missing in index.html")
    return page.replace(marker, content)


def build_page(
    language: str = "en", organisation: str = "ORDO light", logo: Path = DEFAULT_LOGO
) -> str:
    page = (TEMPLATE / "index.html").read_text(encoding="utf-8")
    program = "\n".join((TEMPLATE / name).read_text(encoding="utf-8") for name in _SCRIPTS)
    # Placeholders first: the program and the texts must not be searched for them.
    for marker, content in (
        ("{{LANGUAGE}}", language),
        ("{{TITLE}}", escape(f"{organisation} Organiser")),
        ("{{ORGANISATION}}", escape(organisation)),
        ("{{VERSION}}", __version__),
        ("{{LOGO}}", _logo_url(logo)),
        ("/*STYLE*/", (TEMPLATE / "style.css").read_text(encoding="utf-8")),
        ("/*PROGRAM*/", texts_script(language) + program),
    ):
        page = _replace(page, marker, content)
    return page


def write_program(output: Path, language: str, organisation: str, logo: Path) -> Path:
    page = build_page(language, organisation, logo)
    output.mkdir(parents=True, exist_ok=True)
    path = output / f"Organiser_{__version__}_{language}.html"
    path.write_text(page, encoding="utf-8", newline="\n")
    return path
