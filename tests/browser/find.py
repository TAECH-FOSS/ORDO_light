"""Finds the browsers on this computer and says what is missing. Never installs anything.

    python -m tests.browser.find

Verifies: REPO-007
"""

import functools
import os
import plistlib
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

NAMES = ("chrome", "edge", "firefox", "safari")


@dataclass(frozen=True)
class _Browser:
    title: str
    app: str  # path on macOS, below the folder with the applications
    commands: tuple[str, ...]  # names on Linux
    website: str


_BROWSERS = {
    "chrome": _Browser(
        "Chrome",
        "Google Chrome.app/Contents/MacOS/Google Chrome",
        ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"),
        "https://www.google.com/chrome/",
    ),
    "edge": _Browser(
        "Edge",
        "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ("microsoft-edge", "microsoft-edge-stable"),
        "https://www.microsoft.com/edge",
    ),
    "firefox": _Browser(
        "Firefox",
        "Firefox.app/Contents/MacOS/firefox",
        ("firefox", "firefox-esr"),
        "https://www.mozilla.org/firefox/",
    ),
}


@dataclass(frozen=True)
class Found:
    """A browser. Without a program, ``hint`` says what to do."""

    title: str
    program: Path | None
    version: str = ""
    hint: str = ""
    installed: bool = False  # it is there, but something has to be set up first


def _version(program: Path) -> str:
    information = program.parent.parent / "Info.plist"
    if information.is_file():
        return str(plistlib.loads(information.read_bytes()).get("CFBundleShortVersionString", ""))
    if sys.platform == "darwin":
        return ""
    result = subprocess.run(
        [str(program), "--version"], capture_output=True, text=True, check=False, timeout=20
    )
    return next((word for word in result.stdout.split() if word[0].isdigit()), "")


def _find_safari() -> Found:
    if sys.platform != "darwin":
        return Found("Safari", None, hint="only exists on macOS")
    driver = shutil.which("safaridriver")
    if driver is None:
        return Found("Safari", None, hint="safaridriver is missing, it is part of macOS")
    from tests.browser.pages import SafariPage  # it needs this module as well

    problem = SafariPage.problem(Path(driver))
    if problem:
        return Found("Safari", None, hint=problem, installed=True)
    return Found(
        "Safari", Path(driver), _version(Path("/Applications/Safari.app/Contents/MacOS/x"))
    )


@functools.cache
def find(name: str) -> Found:
    """Looks for a browser. A variable such as CHROME=/path/to/program comes first."""
    if name == "safari":
        return _find_safari()
    browser, variable = _BROWSERS[name], name.upper()
    if chosen := os.environ.get(variable):
        path = shutil.which(chosen)
        if path is None:
            return Found(browser.title, None, hint=f"{variable}={chosen} is not a program")
        return Found(browser.title, Path(path), _version(Path(path)))
    places = [Path("/Applications") / browser.app, Path.home() / "Applications" / browser.app]
    places += [Path(path) for command in browser.commands if (path := shutil.which(command))]
    for place in places:
        if place.is_file():
            return Found(browser.title, place, _version(place))
    hint = f"install it from {browser.website} or set {variable}=/path/to/program"
    return Found(browser.title, None, hint=hint)


def main() -> int:
    """Lists the browsers. Returns 1 if there is none to test with."""
    found = [find(name) for name in NAMES]
    for browser in found:
        state = "ready" if browser.program else "not ready" if browser.installed else "missing"
        print(f"  {browser.title:<8} {state:<10} {browser.version or browser.hint}")
    return 0 if any(browser.program for browser in found) else 1


if __name__ == "__main__":
    sys.exit(main())
