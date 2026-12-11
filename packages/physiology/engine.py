"""Deterministic segment-exact solution, independent of the display sample grid."""

from bisect import bisect_left
from hashlib import sha256
import json
import math

from .notes import MODEL_ASSUMPTIONS, SOURCES
from .schema import MAX_POINTS, MODEL_VERSION, TIME_ABS_TOL_S, Scenario, SimulationRequest


def _advance(initial: float, target: float, elapsed: float, tau: float | None) -> float:
    # expm1 preserves changes for very short intervals; no Euler time stepping.
    if tau is None or elapsed == 0:
        return initial
    return initial + (target - initial) * -math.expm1(-elapsed / tau)


def _times(scenario: Scenario) -> list[float]:
    anchors = sorted({event.at_s for event in scenario.events} | {scenario.duration_s})
    grid = []
    for i in range(math.floor(scenario.duration_s / scenario.sample_interval_s) + 1):
        time = i * scenario.sample_interval_s
        j = bisect_left(anchors, time)
        nearby = anchors[max(0, j - 1):j + 1]
        if not any(abs(time - anchor) <= TIME_ABS_TOL_S for anchor in nearby):
            grid.append(time)
    # Distinct user events are never merged, even when closer than the grid tolerance.
    times = sorted(grid + anchors)
    if len(times) > MAX_POINTS:
        raise ValueError(f"output exceeds {MAX_POINTS} points per scenario")
    return times


def _scenario(scenario: Scenario) -> dict:
    segments = []
    initial = scenario.baseline_l_min + scenario.amplitude_l_min * scenario.events[0].load
    for index, event in enumerate(scenario.events):
        end = scenario.events[index + 1].at_s if index + 1 < len(scenario.events) else scenario.duration_s
        target = scenario.baseline_l_min + scenario.amplitude_l_min * event.load
        tau = None if target == initial else (scenario.tau_on_s if target > initial else scenario.tau_off_s)
        t63 = tau
        t90 = math.log(10) * tau if tau is not None else None
        final = _advance(initial, target, end - event.at_s, tau)
        segments.append({
            "start_s": event.at_s, "end_s": end,
            "initial_l_min": initial, "target_l_min": target, "final_l_min": final,
            "tau_s": tau, "t63_s": t63, "t90_s": t90,
            "reached63": None if t63 is None else end - event.at_s + TIME_ABS_TOL_S >= t63,
            "reached90": None if t90 is None else end - event.at_s + TIME_ABS_TOL_S >= t90,
            "reason": "NO_TRANSITION" if tau is None else None,
        })
        initial = final

    series = []
    index = 0
    for time in _times(scenario):
        while index + 1 < len(segments) and time >= segments[index + 1]["start_s"]:
            index += 1
        segment = segments[index]
        series.append({
            "time_s": time, "load": scenario.events[index].load,
            "target_l_min": segment["target_l_min"],
            "vo2_l_min": _advance(segment["initial_l_min"], segment["target_l_min"],
                                  time - segment["start_s"], segment["tau_s"]),
        })
    return {"scenario_id": scenario.id, "series": series, "segments": segments}


def simulate(request: SimulationRequest) -> dict:
    # Revalidate even model_copy/model_construct inputs; no mutable validation bypass.
    request = SimulationRequest.model_validate(request.model_dump())
    canonical = request.model_dump(exclude={"request_id"})
    normalizations = []
    for scenario in canonical["scenarios"]:
        events = []
        for event in scenario["events"]:
            if events and event["load"] == events[-1]["load"]:
                normalizations.append({"scenario_id": scenario["id"],
                                       "code": "REDUNDANT_EVENT_REMOVED", "at_s": event["at_s"]})
            else:
                events.append(event)
        scenario["events"] = events

    # Signed zeros have identical semantics; normalize them for stable fingerprints.
    def normalize(value):
        if isinstance(value, float) and value == 0:
            return 0.0
        if isinstance(value, list):
            return [normalize(item) for item in value]
        if isinstance(value, dict):
            return {key: normalize(item) for key, item in value.items()}
        return value

    canonical = normalize(canonical)
    fingerprint = sha256(json.dumps({"model_version": MODEL_VERSION, "input": canonical},
                                    sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
    return {
        "schema_version": request.schema_version, "model_id": request.model_id,
        "model_version": MODEL_VERSION, "request_id": request.request_id,
        "result_id": f"sim_{fingerprint}", "input_hash": fingerprint,
        "canonical_input": canonical, "normalizations": normalizations,
        "results": [_scenario(Scenario.model_validate(item)) for item in canonical["scenarios"]],
        "model_assumptions": list(MODEL_ASSUMPTIONS), "sources": [dict(source) for source in SOURCES],
    }
