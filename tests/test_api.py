import pytest

from services.api.app import app
from services.api.local_http import MAX_REQUEST_BYTES
from .client import local_client


@pytest.fixture
def client():
    with local_client() as instance:
        yield instance


def test_api_contract(client):
    assert client.get("/health").json() == {"status": "ok"}
    contract = client.get("/api-docs").json()
    assert contract["info"]["title"] == "Movement Anatomy Lab"
    assert set(contract["paths"]) == {"/health", "/v1/anatomy/questions"}


def test_malformed_json_and_oversize_body(client):
    assert client.post("/v1/anatomy/questions", content="{", headers={"Content-Type": "application/json"}).status_code == 422
    response = client.post("/v1/anatomy/questions", content=b"x" * (MAX_REQUEST_BYTES + 1))
    assert response.status_code == 413


def test_chunked_body_limit_without_content_length():
    import asyncio

    async def exercise():
        sent = []
        chunks = iter([
            {"type": "http.request", "body": b"x" * MAX_REQUEST_BYTES, "more_body": True},
            {"type": "http.request", "body": b"x", "more_body": False},
        ])

        async def receive():
            return next(chunks)

        async def send(message):
            sent.append(message)

        await app({"type": "http", "asgi": {"version": "3.0"}, "method": "POST", "path": "/v1/anatomy/questions",
                   "headers": [(b"host", b"127.0.0.1")], "client": ("127.0.0.1", 50000),
                   "query_string": b"", "http_version": "1.1"}, receive, send)
        assert sent[0]["status"] == 413

    asyncio.run(exercise())
