# Exercise Physiology Interactive Lab

[한국어](README.md)

An educational model of virtual oxygen uptake responses to exercise onset and cessation. The Python engine uses exact segment solutions and requires no external API key or measured data.

## Run

Requires Python 3.11 or newer. Initial dependency installation needs internet access; calculations then run locally.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m physiology fixtures/scenarios/baseline.json
.venv/bin/python -m pytest
```

## Model and inputs

`vo2-lag-v1` / model version `1.0.0` / schema `1.0`.

- Time: s, VO2: L/min, virtual load: dimensionless 0–1. `units` is required.
- Target `q=b+A×u`, initial state `y(0)=q(0)`.
- Constant-target segment: `y(t+Δ)=q+(y(t)−q)×exp(−Δ/τ)`.
- Use `tau_on_s` when the target is above the state and `tau_off_s` when below. The state is continuous at events; the target takes the new segment value.
- Theoretical elapsed times to 63.212% and 90% of each segment's change are τ and `ln(10)×τ`. Whether the observation segment reaches them is reported separately. With no transition, metrics are `null` with reason `NO_TRANSITION`.

| Input | Supported range |
|---|---|
| Baseline / amplitude (L/min) | 0.1–1 / 0–4 |
| On / off time constant (s) | 5–180 / 5–240 |
| Duration / sample interval (s) | 30–900 / 0.1–5 |
| Events / comparison conditions | 1–16 / 1–2 |

Events must start at 0 s, strictly increase, and not exceed the duration. Only finite numbers are accepted. Numeric strings, booleans, unknown fields, missing units and out-of-range inputs are rejected, never silently clipped.

Consecutive events with identical loads are removed and reported as normalizations. Output times are the union of **normalized events**, the regular grid, and the endpoint. Grid points within 1e-9 s of an event use the exact event time. Distinct events are never merged. Observation-window threshold checks use the same 1e-9 s tolerance. Output is capped at 10,001 points per condition; current input bounds permit fewer than this cap.

Result IDs use SHA256 of the canonical input and model version. Changing the request ID preserves the calculation result ID for the same canonical input. Results include inputs, units, versions, sources and segment metrics. IDs do not grant authorization.

## Scope and references

The baseline scenario is an original virtual example. Virtual load is not speed, watts or %VO2max, and time constants are not fitness scores. Phase I, delay, slow component, intensity-domain transitions and tissue mechanisms are omitted. Pulmonary VO2 is not equated with muscle oxygen consumption. The model does not estimate personal VO2max, actual fitness, energy proportions, EPOC or recovery completion.

Mathematical tests verify implementation of the equation only. Empirical physiological fit, learning effects, clinical effects and LLM performance have not been validated. External LLMs, measured datasets, accounts and databases are not included.

- [McNulty & Robergs, 2017, VO2 Onset Kinetics](https://doi.org/10.3389/fphys.2017.00740): background on exponential responses and interpretation limits. CC BY; full text accessed 2026-12-11.
- [On/off-transient kinetics, 2001, PMID 11410644](https://pubmed.ncbi.nlm.nih.gov/11410644/): background on separating rising and falling responses. Bibliography/abstract-level reference; direct access restricted on 2026-12-11; full-text reuse rights unverified.

No article figures, tables, code or measured data are redistributed. Charts and examples are generated independently; defaults and bounds are educational software design choices. Exact dependency versions are recorded in `requirements.lock`. No separate public license has yet been designated for the project's own code.
