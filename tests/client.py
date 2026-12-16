"""In-process loopback client with an isolated request budget per test client."""

from fastapi.testclient import TestClient

from services.api.app import create_app


def local_client():
    return TestClient(create_app(), base_url="http://127.0.0.1:8001", client=("127.0.0.1", 50000))
