"""Controls the installed browsers with what they offer themselves, without additional drivers.

Chrome and Edge understand the DevTools protocol, Firefox understands WebDriver BiDi, and macOS
contains a driver for Safari. Every page starts with an empty, temporary profile, so the user's own
bookmarks and settings are neither read nor changed.
"""

import json
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from abc import ABC, abstractmethod
from collections.abc import Callable
from pathlib import Path
from typing import Any

from tests.browser.websocket import WebSocket

WIDTH, HEIGHT = 1440, 900
# Name: code in the DevTools protocol, character in WebDriver
_KEYS = {"Escape": (27, "\ue00c"), "Enter": (13, "\ue007"), "End": (35, "\ue010")}
_CONTROL = "\ue009"

_FIREFOX_SETTINGS = {
    "app.update.auto": False,
    "browser.aboutwelcome.enabled": False,
    "browser.shell.checkDefaultBrowser": False,
    "datareporting.healthreport.uploadEnabled": False,
    "datareporting.policy.dataSubmissionEnabled": False,
    "toolkit.telemetry.enabled": False,
}


def _wait_for[T](what: str, check: Callable[[], T], seconds: float = 30) -> T:
    """Repeats a check until it returns something."""
    end = time.monotonic() + seconds
    while not (result := check()):
        if time.monotonic() > end:
            raise TimeoutError(f"Waited {seconds:g} s for: {what}")
        time.sleep(0.05)
    return result


class Page(ABC):
    """A browser window. Clicks and keys are real input, not simulated by a script."""

    @abstractmethod
    def open(self, address: str) -> None: ...

    @abstractmethod
    def _evaluate(self, expression: str) -> str: ...

    @abstractmethod
    def _click_at(self, x: float, y: float) -> None: ...

    @abstractmethod
    def type(self, text: str) -> None:
        """Types a text into the field that has the focus."""

    @abstractmethod
    def press(self, key: str, control: bool = False) -> None:
        """Presses one of the _KEYS."""

    @abstractmethod
    def close(self) -> None: ...

    def run(self, expression: str) -> Any:
        """Evaluates a JavaScript expression in the page."""
        return json.loads(self._evaluate(f"JSON.stringify(({expression}) ?? null)"))

    def wait(self, expression: str) -> None:
        """Waits until an expression is true."""
        _wait_for(expression, lambda: self.run(f"!!({expression})"), 5)

    def click(self, selector: str) -> None:
        """Clicks the first visible element, once nothing covers it any more."""
        where = f"""(() => {{
          const e = [...document.querySelectorAll({json.dumps(selector)})]
            .find(x => x.getClientRects().length);
          if (!e) return null;
          e.scrollIntoView({{ block: "center" }});
          const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          return e.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
        }})()"""
        x, y = _wait_for(f"{selector} to click", lambda: self.run(where), 5)
        self._click_at(x, y)
        time.sleep(0.15)  # the page is only redrawn once a click is complete


class _ProcessPage(Page):
    """A browser that is started as a program and controlled through a WebSocket."""

    def __init__(self, program: Path, ready: str, *arguments: str) -> None:
        self._folder = tempfile.TemporaryDirectory(
            prefix="ordo-light-browser-", ignore_cleanup_errors=True
        )
        self.profile = Path(self._folder.name)
        self._prepare()
        self._process = subprocess.Popen(
            [str(program), *(a.format(profile=self.profile) for a in arguments)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        self._connection: WebSocket | None = None
        try:
            file = self.profile / ready

            def content() -> str:
                if self._process.poll() is not None:
                    raise RuntimeError(f"{program.name} ended right after starting")
                return file.read_text("utf-8") if file.exists() else ""

            self._connect(_wait_for(f"{program.name} to start", content))
        except BaseException:
            self.close()
            raise

    def _prepare(self) -> None:
        """Writes settings into the profile."""

    @abstractmethod
    def _connect(self, ready: str) -> None: ...

    def _command(self, method: str, **parameters: Any) -> dict[str, Any]:
        assert self._connection is not None
        return self._connection.command(method, **parameters)

    def close(self) -> None:
        if self._connection:
            self._connection.close()
        self._process.terminate()
        try:
            self._process.wait(10)
        except subprocess.TimeoutExpired:
            self._process.kill()
            self._process.wait()
        self._folder.cleanup()


class ChromiumPage(_ProcessPage):
    """Chrome or Edge."""

    def __init__(self, program: Path) -> None:
        super().__init__(
            program,
            "DevToolsActivePort",
            "--headless=new",
            "--remote-debugging-port=0",
            "--user-data-dir={profile}",
            f"--window-size={WIDTH},{HEIGHT}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-background-networking",
            "--disable-component-update",
            "--use-mock-keychain",
            "--password-store=basic",
            "about:blank",
        )

    def _connect(self, ready: str) -> None:
        port = int(ready.split()[0])

        def target() -> str:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=10) as answer:
                pages = [x for x in json.load(answer) if x["type"] == "page"]
            return str(pages[0]["id"]) if pages else ""

        self._connection = WebSocket(port, f"/devtools/page/{_wait_for('a tab', target)}")

    def open(self, address: str) -> None:
        self._command("Page.navigate", url=address)
        self.wait(f"location.href === {json.dumps(address)} && document.readyState === 'complete'")

    def _evaluate(self, expression: str) -> str:
        answer = self._command("Runtime.evaluate", expression=expression, returnByValue=True)
        if "exceptionDetails" in answer:
            raise RuntimeError(f"{expression}\n{answer['exceptionDetails']}")
        return str(answer["result"]["value"])

    def _click_at(self, x: float, y: float) -> None:
        self._command("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y)
        for kind in ("mousePressed", "mouseReleased"):
            self._command(
                "Input.dispatchMouseEvent", type=kind, x=x, y=y, button="left", clickCount=1
            )

    def type(self, text: str) -> None:
        for character in text:
            self._command("Input.dispatchKeyEvent", type="keyDown", key=character, text=character)
            self._command("Input.dispatchKeyEvent", type="keyUp", key=character)

    def press(self, key: str, control: bool = False) -> None:
        details: dict[str, Any] = {
            "key": key,
            "code": key,
            "windowsVirtualKeyCode": _KEYS[key][0],
            "modifiers": 2 if control else 0,
        }
        text = {"text": "\r"} if key == "Enter" and not control else {}
        self._command("Input.dispatchKeyEvent", type="keyDown", **details, **text)
        self._command("Input.dispatchKeyEvent", type="keyUp", **details)


def _click_actions(x: float, y: float) -> list[dict[str, Any]]:
    move = {"type": "pointerMove", "x": round(x), "y": round(y), "duration": 0}
    press = [{"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}]
    return [{"type": "pointer", "id": "mouse", "actions": [move, *press]}]


def _key_actions(characters: str, control: bool = False) -> list[dict[str, Any]]:
    keys = [
        {"type": kind, "value": character}
        for character in characters
        for kind in ("keyDown", "keyUp")
    ]
    if control:
        keys = [
            {"type": "keyDown", "value": _CONTROL},
            *keys,
            {"type": "keyUp", "value": _CONTROL},
        ]
    return [{"type": "key", "id": "keyboard", "actions": keys}]


class _WebDriverPage(Page):
    """Input as WebDriver describes it, both the old and the new version."""

    @abstractmethod
    def _perform(self, actions: list[dict[str, Any]]) -> None: ...

    def _click_at(self, x: float, y: float) -> None:
        self._perform(_click_actions(x, y))

    def type(self, text: str) -> None:
        self._perform(_key_actions(text))

    def press(self, key: str, control: bool = False) -> None:
        self._perform(_key_actions(_KEYS[key][1], control))


class FirefoxPage(_WebDriverPage, _ProcessPage):
    """Firefox."""

    def __init__(self, program: Path) -> None:
        super().__init__(
            program,
            "WebDriverBiDiServer.json",
            "--headless",
            "--no-remote",
            "--profile",
            "{profile}",
            "--remote-debugging-port=0",
            "about:blank",
        )

    def _prepare(self) -> None:
        lines = [f'user_pref("{k}", {json.dumps(v)});\n' for k, v in _FIREFOX_SETTINGS.items()]
        (self.profile / "user.js").write_text("".join(lines), encoding="utf-8")

    def _connect(self, ready: str) -> None:
        self._connection = WebSocket(json.loads(ready)["ws_port"], "/session")
        self._command("session.new", capabilities={})
        # The first tab of an invisible window never gets the focus, a new one does.
        self._context = self._command("browsingContext.create", type="tab")["context"]
        size = {"width": WIDTH, "height": HEIGHT}
        self._command("browsingContext.setViewport", context=self._context, viewport=size)
        self._command("browsingContext.activate", context=self._context)

    def open(self, address: str) -> None:
        self._command(
            "browsingContext.navigate", context=self._context, url=address, wait="complete"
        )

    def _evaluate(self, expression: str) -> str:
        answer = self._command(
            "script.evaluate",
            expression=expression,
            target={"context": self._context},
            awaitPromise=False,
        )
        if answer["type"] != "success":
            raise RuntimeError(f"{expression}\n{answer['exceptionDetails']['text']}")
        return str(answer["result"]["value"])

    def _perform(self, actions: list[dict[str, Any]]) -> None:
        self._command("input.performActions", context=self._context, actions=actions)


class SafariPage(_WebDriverPage):
    """Safari. It has no invisible mode, so a window appears while testing."""

    def __init__(self, driver: Path) -> None:
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        self._address = f"http://127.0.0.1:{port}/session"
        self._process = subprocess.Popen(
            [str(driver), "-p", str(port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        self._session = ""
        try:
            wanted = {"capabilities": {"alwaysMatch": {"browserName": "safari"}}}
            _wait_for("safaridriver to start", lambda: self._listening(port))
            self._session = "/" + self._request("POST", "", wanted)["sessionId"]
            self._request("POST", "/window/rect", {"width": WIDTH, "height": HEIGHT})
        except BaseException:
            self.close()
            raise

    @staticmethod
    def problem(driver: Path) -> str:
        """Tries to open a window. Returns what has to be done first, or nothing."""
        try:
            SafariPage(driver).close()
        except RuntimeError as error:
            if "remote automation" in str(error).lower():
                return (
                    'switch on "Show features for web developers" in the settings of Safari under '
                    '"Advanced", then "Allow remote automation" under "Developer"'
                )
            return str(error)
        except TimeoutError as error:
            return str(error)
        return ""

    @staticmethod
    def _listening(port: int) -> bool:
        with socket.socket() as test:
            return test.connect_ex(("127.0.0.1", port)) == 0

    def _request(self, method: str, path: str, content: Any = None) -> Any:
        request = urllib.request.Request(
            self._address + self._session + path,
            data=None if content is None else json.dumps(content).encode(),
            headers={"Content-Type": "application/json"},
            method=method,
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                return json.load(answer)["value"]
        except urllib.error.HTTPError as error:
            raise RuntimeError(json.load(error)["value"]["message"]) from error

    def open(self, address: str) -> None:
        self._request("POST", "/url", {"url": address})

    def _evaluate(self, expression: str) -> str:
        script = {"script": f"return {expression}", "args": []}
        return str(self._request("POST", "/execute/sync", script))

    def _perform(self, actions: list[dict[str, Any]]) -> None:
        self._request("POST", "/actions", {"actions": actions})

    def close(self) -> None:
        try:
            if self._session:
                self._request("DELETE", "")
        finally:
            self._process.terminate()
            self._process.wait()


def open_page(name: str, program: Path) -> Page:
    """Starts a browser."""
    if name == "safari":
        return SafariPage(program)
    return FirefoxPage(program) if name == "firefox" else ChromiumPage(program)
