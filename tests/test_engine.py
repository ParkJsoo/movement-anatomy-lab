from copy import deepcopy
import math

import pytest
from pydantic import ValidationError

from physiology import SimulationRequest, simulate


def run(payload):
    return simulate(SimulationRequest.model_validate(payload))


def points(payload):
    return {p["time_s"]: p for p in run(payload)["results"][0]["series"]}


def test_independent_reference_and_right_continuity(payload):
    series = points(payload)
    assert series[0]["vo2_l_min"] == 0.3
    assert series[60]["vo2_l_min"] == 0.3
    assert series[60]["target_l_min"] == 1.5
    assert series[240]["vo2_l_min"] == pytest.approx(1.4970254973880004, rel=1e-9, abs=1e-12)
    assert series[240]["target_l_min"] == 0.3
    assert series[360]["vo2_l_min"] == pytest.approx(0.38317346276020886, rel=1e-9, abs=1e-12)
    assert (series[90]["vo2_l_min"] - 0.3) / 1.2 == pytest.approx(0.6321205588285577)
    assert ((series[285]["vo2_l_min"] - 0.3) /
            (series[240]["vo2_l_min"] - 0.3)) == pytest.approx(0.36787944117144233)


def test_sampling_independent_and_unit_reference(payload):
    fine = points(payload)
    payload["scenarios"][0]["sample_interval_s"] = 5
    coarse = points(payload)
    assert all(p == fine[t] for t, p in coarse.items())
    # Independent reference in minutes and mL/min, converted back to L/min.
    assert coarse[120]["vo2_l_min"] == pytest.approx((1500 - 1200 * math.exp(-1 / 0.5)) / 1000)


def test_exact_propagation_has_semigroup_property():
    from physiology.engine import _advance

    for initial, target, tau in [(0.3, 1.5, 30), (1.1, 0.3, 45)]:
        whole = _advance(initial, target, 68.75, tau)
        first = _advance(initial, target, 17.25, tau)
        split = _advance(first, target, 51.5, tau)
        assert split == pytest.approx(whole, rel=1e-9, abs=1e-12)


@pytest.mark.parametrize("amplitude,load", [(0, 0), (0, 1), (1.2, 0.6)])
def test_constant_and_no_transition(payload, amplitude, load):
    scenario = payload["scenarios"][0]
    scenario["amplitude_l_min"] = amplitude
    scenario["events"] = [{"at_s": 0, "load": load}]
    result = run(payload)["results"][0]
    assert all(p["vo2_l_min"] == pytest.approx(0.3 + amplitude * load) for p in result["series"])
    assert result["segments"][0]["reason"] == "NO_TRANSITION"
    for field in ("tau_s", "t63_s", "t90_s", "reached63", "reached90"):
        assert result["segments"][0][field] is None


def test_redundant_events_normalization_and_hash(payload):
    base = run(payload)
    payload["scenarios"][0]["events"].insert(2, {"at_s": 100.25, "load": 1})
    changed = run(payload)
    assert changed["results"] == base["results"]
    assert changed["result_id"] == base["result_id"]
    assert changed["normalizations"] == [{"scenario_id": "baseline", "code": "REDUNDANT_EVENT_REMOVED", "at_s": 100.25}]
    payload["request_id"] = "retry-2"
    assert run(payload)["result_id"] == changed["result_id"]
    payload["scenarios"][0]["events"][0]["load"] = -0.0
    assert run(payload)["result_id"] == changed["result_id"]
    payload["scenarios"][0]["tau_on_s"] = 60
    assert run(payload)["result_id"] != base["result_id"]


def test_end_event_and_short_interval(payload):
    scenario = payload["scenarios"][0]
    scenario["events"] = [{"at_s": 0, "load": 0}, {"at_s": 10, "load": 1},
                          {"at_s": 10 + 1e-10, "load": 0.5}, {"at_s": 360, "load": 0}]
    result = run(payload)["results"][0]
    series = {p["time_s"]: p for p in result["series"]}
    assert len(series) == len(result["series"])
    assert 10 + 1e-10 in series
    assert series[10]["vo2_l_min"] == 0.3
    assert series[10 + 1e-10]["vo2_l_min"] > 0.3
    assert series[360]["target_l_min"] == 0.3
    assert result["segments"][-1]["initial_l_min"] == result["segments"][-2]["final_l_min"]
    assert result["segments"][-1]["reached63"] is False


def test_float_grid_dedup_preserves_exact_event(payload):
    scenario = payload["scenarios"][0]
    scenario["sample_interval_s"] = 0.1
    scenario["events"][1]["at_s"] = 0.3
    result = run(payload)["results"][0]["series"]
    nearby = [p for p in result if abs(p["time_s"] - 0.3) < 1e-9]
    assert len(nearby) == 1
    assert nearby[0]["time_s"] == 0.3
    assert nearby[0]["target_l_min"] == 1.5


def test_metrics_are_segment_relative_and_observation_limited(payload):
    scenario = payload["scenarios"][0]
    scenario["events"][2]["at_s"] = 70
    result = run(payload)["results"][0]
    rise, recovery = result["segments"][1:]
    assert rise["t63_s"] == 30
    assert rise["t90_s"] == pytest.approx(69.07755278982138)
    assert rise["reached63"] is False
    assert recovery["initial_l_min"] == rise["final_l_min"]
    assert recovery["initial_l_min"] < 1.5
    assert recovery["tau_s"] == 45
    assert recovery["reached90"] is True


@pytest.mark.parametrize("metric,elapsed", [("reached63", 30), ("reached90", math.log(10) * 30)])
def test_threshold_at_offset_event_uses_time_tolerance(payload, metric, elapsed):
    scenario = payload["scenarios"][0]
    scenario["events"][2]["at_s"] = 60 + elapsed
    assert run(payload)["results"][0]["segments"][1][metric] is True
    scenario["events"][2]["at_s"] -= 1e-7
    assert run(payload)["results"][0]["segments"][1][metric] is False


def test_two_conditions_match_independent_runs_and_no_mutation(payload):
    original = deepcopy(payload)
    first = run(payload)["results"][0]
    second_payload = deepcopy(payload)
    second_payload["scenarios"][0].update(id="slower", tau_on_s=60)
    second = run(second_payload)["results"][0]
    payload["scenarios"].append(second_payload["scenarios"][0])
    assert run(payload)["results"] == [first, second]
    assert payload["scenarios"][0] == original["scenarios"][0]


def test_range_limits_and_monotonicity(payload):
    scenario = payload["scenarios"][0]
    scenario.update(baseline_l_min=1, amplitude_l_min=4, tau_on_s=5, tau_off_s=240,
                    duration_s=900, sample_interval_s=0.1)
    scenario["events"] = [{"at_s": 0, "load": 0}] + [
        {"at_s": i * 50.123, "load": i % 2} for i in range(1, 16)]
    result = run(payload)["results"][0]
    assert len(result["series"]) <= 10001
    for segment in result["segments"]:
        samples = [p["vo2_l_min"] for p in result["series"] if segment["start_s"] <= p["time_s"] < segment["end_s"]]
        lower, upper = sorted((segment["initial_l_min"], segment["target_l_min"]))
        assert all(math.isfinite(y) and lower <= y <= upper for y in samples)
        assert samples == sorted(samples, reverse=segment["target_l_min"] < segment["initial_l_min"])
    scenario.update(baseline_l_min=0.1, amplitude_l_min=0, tau_on_s=180, tau_off_s=5,
                    duration_s=30, sample_interval_s=5, events=[{"at_s": 0, "load": 0}])
    assert len(run(payload)["results"][0]["series"]) == 7


@pytest.mark.parametrize("field,value", [
    ("tau_on_s", 0), ("tau_off_s", -1), ("baseline_l_min", float("nan")),
    ("amplitude_l_min", float("inf")), ("duration_s", 901), ("sample_interval_s", 0.01),
    ("tau_on_s", "30"), ("tau_on_s", True), ("baseline_l_min", None),
])
def test_invalid_parameters(payload, field, value):
    payload["scenarios"][0][field] = value
    with pytest.raises(ValidationError):
        run(payload)


@pytest.mark.parametrize("events", [[], [{"at_s": 1, "load": 0}],
    [{"at_s": 0, "load": 0}, {"at_s": 0, "load": 1}],
    [{"at_s": 0, "load": 0}, {"at_s": 70, "load": 1}, {"at_s": 60, "load": 0}],
    [{"at_s": 0, "load": 0}, {"at_s": 361, "load": 1}],
    [{"at_s": -1, "load": 0}], [{"at_s": 0, "load": 1.1}],
    [{"at_s": i, "load": 0} for i in range(17)]])
def test_invalid_events(payload, events):
    payload["scenarios"][0]["events"] = events
    with pytest.raises(ValidationError):
        run(payload)


@pytest.mark.parametrize("mutation", ["units", "version", "unknown", "duplicate", "three", "zero"])
def test_contract_rejects_ambiguous_inputs(payload, mutation):
    if mutation == "units":
        del payload["units"]
    elif mutation == "version":
        payload["schema_version"] = "2.0"
    elif mutation == "unknown":
        payload["scenarios"][0]["speed"] = 10
    elif mutation == "duplicate":
        payload["scenarios"] *= 2
    elif mutation == "three":
        payload["scenarios"] *= 3
    else:
        payload["scenarios"] = []
    with pytest.raises(ValidationError):
        run(payload)


def test_revalidate_mutated_model(payload):
    request = SimulationRequest.model_validate(payload)
    request.scenarios.clear()
    with pytest.raises(ValidationError):
        simulate(request)
