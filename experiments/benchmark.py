"""Reproducible synthetic engine timing; no physiological or LLM evaluation."""
import json
from pathlib import Path
import platform
import statistics
import sys
from time import perf_counter

from physiology import SimulationRequest, simulate

payload = json.loads(Path("fixtures/scenarios/baseline.json").read_text())
scenario = payload["scenarios"][0]
scenario.update(duration_s=900, sample_interval_s=0.1)
scenario["events"] = [{"at_s": 0, "load": 0}] + [
    {"at_s": i * 50.123, "load": i % 2} for i in range(1, 16)]
payload["scenarios"].append({**scenario, "id": "comparison", "tau_on_s": 60})
request = SimulationRequest.model_validate(payload)
simulate(request)
elapsed = []
for _ in range(30):
    start = perf_counter()
    result = simulate(request)
    elapsed.append(perf_counter() - start)
print(json.dumps({
    "python": sys.version, "platform": platform.platform(), "processor": platform.machine(),
    "model_version": result["model_version"], "input_hash": result["input_hash"],
    "iterations": len(elapsed), "points_per_condition": [len(r["series"]) for r in result["results"]],
    "median_s": statistics.median(elapsed), "p95_s": sorted(elapsed)[28],
    "p95_method": "nearest rank", "scope": "synthetic engine only; excludes HTTP and rendering",
}, indent=2))
