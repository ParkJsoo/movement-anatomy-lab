"""Admission and input limits for the loopback-only ASGI service."""

import asyncio
import re
import threading
from collections import deque
from time import monotonic

from fastapi.responses import JSONResponse
from starlette.datastructures import Headers, MutableHeaders

MAX_REQUEST_BYTES = 65_536
BODY_SECONDS = 5
MAX_IN_FLIGHT = 8
REQUESTS_PER_MINUTE = 240
QUESTIONS_PER_MINUTE = 12
_AUTHORITY = re.compile(r"(?:127\.0\.0\.1|localhost|\[::1\])(?::([0-9]{1,5}))?", re.ASCII)
_RESPONSE_HEADERS = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
}


def _local_request(scope, headers):
    hosts = headers.getlist("host")
    if len(hosts) != 1:
        return False
    host = hosts[0].lower()
    client = scope.get("client")
    if not client or client[0] not in {"127.0.0.1", "::1"}:
        return False
    match = _AUTHORITY.fullmatch(host)
    if not match or (match[1] and not 1 <= int(match[1]) <= 65535):
        return False
    # The Vite proxy preserves the browser's Host. Non-browser clients may omit Origin.
    origins = headers.getlist("origin")
    return (not origins or origins == [f"{scope['scheme']}://{host}"]) and all(
        site in {"same-origin", "none"} for site in headers.getlist("sec-fetch-site")
    )


class LocalHTTP:
    """Process-wide budgets without retaining client IDs, request paths or bodies."""

    def __init__(self, app):
        self.app = app
        self.slots = threading.BoundedSemaphore(MAX_IN_FLIGHT)
        self.lock = threading.Lock()
        self.requests = deque()
        self.questions = deque()

    def _admit(self, question):
        with self.lock:
            now = monotonic()
            for window in (self.requests, self.questions):
                while window and window[0] <= now - 60:
                    window.popleft()
            if len(self.requests) >= REQUESTS_PER_MINUTE:
                return False
            self.requests.append(now)
            if question:
                if len(self.questions) >= QUESTIONS_PER_MINUTE:
                    return False
                self.questions.append(now)
            return True

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def respond(message):
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message).update(_RESPONSE_HEADERS)
            await send(message)

        async def reject(status, detail):
            await JSONResponse({"detail": detail}, status_code=status)(scope, receive, respond)

        headers = Headers(scope=scope)
        if not _local_request(scope, headers):
            return await reject(403, "Local access only")
        if not self._admit(scope["path"].rstrip("/") == "/v1/anatomy/questions"):
            return await reject(429, "Request limit reached")
        if not self.slots.acquire(blocking=False):
            return await reject(429, "Service busy")
        try:
            body = bytearray()
            try:
                async with asyncio.timeout(BODY_SECONDS):
                    while True:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        chunk = message.get("body", b"")
                        if len(body) + len(chunk) > MAX_REQUEST_BYTES:
                            return await reject(413, [{"loc": ["body"], "msg": "Request exceeds 65536 bytes",
                                                       "type": "body_too_large"}])
                        body.extend(chunk)
                        if not message.get("more_body", False):
                            break
            except TimeoutError:
                return await reject(408, "Request timed out")
            if scope["method"] == "POST":
                types = headers.getlist("content-type")
                if len(types) != 1 or types[0].split(";", 1)[0].strip().lower() != "application/json":
                    return await reject(415, "JSON required")

            async def bounded_receive():
                nonlocal body
                if body is None:
                    return await receive()
                data, body = body, None
                return {"type": "http.request", "body": bytes(data), "more_body": False}

            await self.app(scope, bounded_receive, respond)
        finally:
            self.slots.release()
