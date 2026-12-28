"""A minimal WebSocket client, so that controlling a browser needs no further packages."""

import base64
import json
import os
import socket
import struct
from typing import Any


class WebSocket:
    """Sends commands as JSON and waits for the answer with the same number."""

    def __init__(self, port: int, path: str, timeout: float = 30) -> None:
        self._socket = socket.create_connection(("127.0.0.1", port), timeout=timeout)
        self._buffer = b""
        self._number = 0
        key = base64.b64encode(os.urandom(16)).decode()
        self._socket.sendall(
            f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n".encode()
        )
        while b"\r\n\r\n" not in self._buffer:
            self._receive()
        head, self._buffer = self._buffer.split(b"\r\n\r\n", 1)
        if b" 101 " not in head.split(b"\r\n")[0]:
            raise ConnectionError(head.decode(errors="replace"))

    def close(self) -> None:
        self._socket.close()

    def command(self, method: str, **parameters: Any) -> dict[str, Any]:
        """Carries out a command and returns its result."""
        self._number += 1
        message = {"id": self._number, "method": method, "params": parameters}
        self._send(0x1, json.dumps(message).encode())
        while True:
            answer = json.loads(self._message())
            if answer.get("id") != self._number:
                continue  # an event
            if "error" in answer:
                raise RuntimeError(f"{method}: {answer.get('message') or answer['error']}")
            result: dict[str, Any] = answer["result"]
            return result

    def _receive(self) -> None:
        part = self._socket.recv(65536)
        if not part:
            raise ConnectionError("The browser closed the connection.")
        self._buffer += part

    def _take(self, count: int) -> bytes:
        while len(self._buffer) < count:
            self._receive()
        taken, self._buffer = self._buffer[:count], self._buffer[count:]
        return taken

    def _send(self, kind: int, content: bytes) -> None:
        size = len(content)
        if size < 126:
            head = struct.pack("!BB", 0x80 | kind, 0x80 | size)
        elif size < 65536:
            head = struct.pack("!BBH", 0x80 | kind, 0x80 | 126, size)
        else:
            head = struct.pack("!BBQ", 0x80 | kind, 0x80 | 127, size)
        # Clients have to mask what they send. Firefox does not accept a mask of zeros.
        mask = os.urandom(4)
        masked = bytes(byte ^ mask[i % 4] for i, byte in enumerate(content))
        self._socket.sendall(head + mask + masked)

    def _message(self) -> str:
        content = b""
        while True:
            first, second = self._take(2)
            size = second & 0x7F
            if size == 126:
                size = struct.unpack("!H", self._take(2))[0]
            elif size == 127:
                size = struct.unpack("!Q", self._take(8))[0]
            part, kind = self._take(size), first & 0x0F
            if kind == 0x9:
                self._send(0xA, part)  # answer to a ping
            elif kind == 0x8:
                raise ConnectionError("The browser closed the connection.")
            elif kind < 0x8:
                content += part
                if first & 0x80:
                    return content.decode()
