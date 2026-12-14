from copy import deepcopy
import json

import pytest

from physiology import SimulationRequest, simulate
from evals.client import local_client
from services.api.app import app, MAX_REQUEST_BYTES


@pytest.fixture
def client():
    with local_client() as instance:
        yield instance


def test_http_matches_engine_and_retries(client, payload, monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "unavailable")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    response = client.post("/v1/simulations", json=payload)
    assert response.status_code == 200
    assert response.json() == simulate(SimulationRequest.model_validate(payload))
    assert client.post("/v1/simulations", json=payload).json() == response.json()
    assert client.get("/health").json()["schema_version"] == "1.0"


def test_compare_conditions(client, payload):
    other = deepcopy(payload["scenarios"][0])
    other.update(id="comparison", tau_on_s=60)
    payload["scenarios"].append(other)
    body = client.post("/v1/simulations", json=payload).json()
    assert [r["scenario_id"] for r in body["results"]] == ["baseline", "comparison"]
    assert body["results"][0]["series"][90]["vo2_l_min"] > body["results"][1]["series"][90]["vo2_l_min"]


@pytest.mark.parametrize("value", [float("nan"), float("inf"), float("-inf"), 0, "30", True])
def test_invalid_numeric_values_return_safe_field_error(client, payload, value):
    payload["scenarios"][0]["tau_on_s"] = value
    response = client.post("/v1/simulations", content=json.dumps(payload), headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    error = response.json()["detail"][0]
    assert error["loc"] == ["body", "scenarios", 0, "tau_on_s"]
    assert "input" not in error
    assert "ctx" not in error


def test_missing_units_wrong_version_unknown_fields(client, payload):
    del payload["units"]
    payload["schema_version"] = "wrong"
    payload["arbitrary_code"] = "do not execute"
    response = client.post("/v1/simulations", json=payload)
    assert response.status_code == 422
    locations = [e["loc"] for e in response.json()["detail"]]
    assert ["body", "units"] in locations
    assert ["body", "schema_version"] in locations
    assert ["body", "<extra>"] in locations
    assert "arbitrary_code" not in response.text


def test_invalid_event_order_is_422_not_500(client, payload):
    payload["scenarios"][0]["events"][1]["at_s"] = 0
    response = client.post("/v1/simulations", json=payload)
    assert response.status_code == 422
    assert "strictly increasing" in response.json()["detail"][0]["msg"]


def test_malformed_json_and_oversize_body(client):
    assert client.post("/v1/simulations", content="{", headers={"Content-Type": "application/json"}).status_code == 422
    response = client.post("/v1/simulations", content=b"x" * (MAX_REQUEST_BYTES + 1))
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

        await app({"type": "http", "asgi": {"version": "3.0"}, "method": "POST", "path": "/v1/simulations",
                   "headers": [(b"host", b"127.0.0.1")], "client": ("127.0.0.1", 50000),
                   "query_string": b"", "http_version": "1.1"}, receive, send)
        assert sent[0]["status"] == 413

    asyncio.run(exercise())


def test_offline_plan_validates_input_and_llm_explanation_is_unavailable(client):
    assert client.post("/v1/assistant/plan", json={}).status_code == 422
    assert client.post("/v1/assistant/explain", json={}).status_code == 404
