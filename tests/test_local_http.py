"""Exercise the local ASGI boundary in memory with synthetic peers and clocks."""

import asyncio

import pytest
from fastapi.testclient import TestClient

from evals.client import local_client
from services.api import local_http
from services.api.app import create_app


@pytest.mark.parametrize(("authority", "peer"), [
    ("127.0.0.1:5173", "127.0.0.1"), ("localhost:5375", "127.0.0.1"), ("[::1]:8001", "::1"),
])
def test_local_proxy_and_direct_clients(authority, peer, payload):
    base = "http://" + authority
    # Starlette's in-memory transport splits base URLs at the first colon.
    with TestClient(create_app(), base_url="http://localhost", client=(peer, 50000),
                    headers={"host": authority}) as client:
        headers = {"origin": base, "sec-fetch-site": "same-origin"}
        assert client.post("/v1/simulations", headers=headers, json=payload).status_code == 200
        assert client.get("/health").status_code == 200
        contract = client.get("/api-docs")
        assert contract.json() == client.get("/openapi.json").json()
        assert "/v1/anatomy/questions" in contract.json()["paths"]
        assert contract.headers["cache-control"] == "no-store"
        assert contract.headers["referrer-policy"] == "no-referrer"
        assert contract.headers["x-content-type-options"] == "nosniff"
        assert "default-src 'none'" in contract.headers["content-security-policy"]


@pytest.mark.parametrize("headers", [
    {"host": "outside.invalid"},
    {"host": "localhost:65536"},
    {"origin": "null"},
    {"origin": "https://outside.invalid"},
    {"origin": "http://127.0.0.1:5173"},
    {"sec-fetch-site": "cross-site"},
    [("origin", "http://127.0.0.1:8001"), ("origin", "https://outside.invalid")],
    [("host", "127.0.0.1:8001"), ("host", "localhost:8001")],
])
def test_reject_nonlocal_or_mismatched_headers(headers):
    with local_client() as client:
        response = client.post("/v1/simulations", json={}, headers=headers)
        assert response.status_code == 403
        assert response.headers["cache-control"] == "no-store"


def test_nonlocal_peer_is_denied_even_with_loopback_host():
    with TestClient(create_app(), base_url="http://localhost", client=("192.0.2.1", 6000)) as client:
        assert client.get("/health").status_code == 403


def test_body_requires_json_and_error_report_does_not_echo_unknown_keys(payload):
    with local_client() as client:
        assert client.post("/v1/simulations", content=b"{}").status_code == 415
        assert client.post("/v1/simulations", data={"one": "two"}).status_code == 415
        payload["scenarios"][0].update({f"unknown{i}": "unused" for i in range(20)})
        result = client.post("/v1/simulations", json=payload)
        assert result.status_code == 422
        assert "unknown" not in result.text and "unused" not in result.text
        assert len(result.json()["detail"]) == 16


def test_rate_window_is_shared_and_recovers(monkeypatch):
    monkeypatch.setattr(local_http, "REQUESTS_PER_MINUTE", 3)
    monkeypatch.setattr(local_http, "QUESTIONS_PER_MINUTE", 1)
    now = 0
    monkeypatch.setattr(local_http, "monotonic", lambda: now)
    with local_client() as client:
        assert client.post("/v1/anatomy/questions", json={}).status_code == 422
        assert client.post("/v1/anatomy/questions", json={}).status_code == 429
        assert client.get("/health").status_code == 200
        assert client.post("/v1/simulations", json={}).status_code == 429
        now = 60
        assert client.post("/v1/anatomy/questions", json={}).status_code == 422


def test_body_deadline_and_disconnect_release_capacity(monkeypatch):
    monkeypatch.setattr(local_http, "BODY_SECONDS", 0.01)
    monkeypatch.setattr(local_http, "MAX_IN_FLIGHT", 1)

    async def exercise():
        app = create_app()
        scope = {"type": "http", "method": "POST", "path": "/v1/simulations", "query_string": b"",
                 "headers": [(b"host", b"127.0.0.1"), (b"content-type", b"application/json")],
                 "client": ("127.0.0.1", 50000)}
        statuses = []

        async def send(message):
            if message["type"] == "http.response.start":
                statuses.append(message["status"])

        async def disconnected():
            return {"type": "http.disconnect"}

        async def pending():
            await app(scope.copy(), disconnected, send)
            await asyncio.Event().wait()

        async def complete():
            return {"type": "http.request", "body": b"{}"}

        await app(scope.copy(), pending, send)
        await app(scope.copy(), disconnected, send)
        await app(scope.copy(), complete, send)
        assert statuses == [429, 408, 422]

    asyncio.run(exercise())
