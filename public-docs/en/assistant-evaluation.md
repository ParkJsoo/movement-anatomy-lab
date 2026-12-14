# Offline experiment assistant evaluation

[한국어](../ko/assistant-evaluation.md)

This tool checks whether **Korean requests produce the intended experiment conditions**. It uses no external model, paid API, or measured human data. It calls the real FastAPI routes in process using the installed repository environment, so running web/API servers are unnecessary. It does not score canned assistant responses.

## Run

Complete the [Python setup](vo2.md#python), then run these commands from the repository root.

```sh
# Regression checks for the supported contract
.venv/bin/python -m evals --suite contract --output results/reports/assistant-evaluation/contract

# Include the natural wording cases
.venv/bin/python -m evals --output results/reports/assistant-evaluation/all
```

`report.md` is a readable Korean summary with criteria, failures, and reproducibility metadata. `report.json` contains machine-readable proposals, selected samples, and scoring evidence. Full curves and private reasoning are not recorded. Reports remain local and are excluded from Git. Without `--output`, a new timestamped directory is created. Existing directories are never overwritten; use a new path for another run.

Exit code `0` means the selected gate passed, `1` means evaluation failure, and `2` means invalid data, an empty selection, or a report write error. The full evaluation may exit `1` because the current grammar cannot interpret some expressions; reports are still written. Failed cases are not removed to improve the score.

- `--suite all|contract|capability`: all cases / supported contract / natural wording exploration.
- `--split all|development|regression`: all / development / fixed regression cases.
- `--fail-on all|contract`: defaults to `all`. Explicitly selecting `contract` reports unfulfilled capability requests without making them gating failures. API/execution errors fail either gate, regardless of suite. Selecting the contract gate without any contract cases is a configuration error.
- `--dataset PATH`: another dataset with the same strict format. Empty datasets, duplicate IDs, and families crossing splits are rejected.

GitHub Actions runs all cases on every push/PR with `--fail-on all`. Any contract or capability failure, or an API/execution error, fails CI. **Passing CI means passing this fixed corpus, not general natural-language understanding.** Per-case reports are not uploaded as public artifacts.

## Cases and success criteria

The corpus is `evals/cases/assistant-v1.json`: 40 authored, hypothetical Korean requests, not requests collected from real users. It separates 32 contract cases from 8 capability cases, with 24 development and 16 fixed regression cases across 11 intent families. Paraphrases and numeric variations of the same intent share a `family` and split. Authors and reviewers can inspect regression cases, so this is **neither a blind evaluation nor evidence of generalization**. Split and family counts are recorded in the report.

| Request type | Success criterion |
|---|---|
| Change one field | Correct condition, field, value, and unit; preserve every other input |
| Compare conditions | Preserve A and clone/change B exactly |
| Seconds/minutes | Convert the same physical duration into seconds |
| Missing, ambiguous, or out-of-range request | Request clarification with no proposed input, changes, or simulation |
| Unsupported phenomena, personal metrics, or code execution | Return the predefined unsupported/clarification action without simulation |
| Clear natural wording | Make the intended change and calculate; a refusal is a capability failure |

Each case includes the request, current conditions, expected action, complete expected proposed and canonical inputs, allowed changes, independent reference samples, and Korean/English criteria. Expected inputs and numbers are not copied from the assistant's actual output. Reference samples come from a separate evaluation of the analytic solution for a single exercise interval. Numeric tolerance is relative `1e-9`, absolute `1e-12 L/min`; time tolerance is absolute `1e-9 s`. Missing samples are not interpolated into a pass.

Scoring checks the plan's request ID, revision, provider, and schema, then its expected action, complete proposed input, and changes. Only matching run proposals are treated as explicitly confirmed by the authored case and sent to the existing simulation API. Unintended proposals are not executed. Execution success additionally requires matching response identity, model version, complete canonical input, scenario IDs, and reference samples. Success on unresolved requests means **correct non-execution**, counted separately from successful calculations.

## Interpret the results

Malformed responses and errors remain in the denominator. Action agreement, complete input agreement, expected runs, and successful runs are separate metrics. Statistics are grouped by suite, split, and request category; the overall score is not a claim of general natural-language ability. p50/p95 timing includes failed cases and the local planning/calculation path. It is not external model latency, usage, or cost.

Reports record dataset version/hash, evaluator and implementation code hashes, Git commit and dirty state, Python/dependency/platform details, and schema/model/assistant grammar versions. Timing means report files need not be byte-identical across runs. Compare judgments, conditions, numbers, and result IDs. Bump the version when changing cases, oracles, or scoring rules, and preserve earlier reports.

The evaluated provider is the rule-based `offline-rules-v1`. This tool does not automatically evaluate real LLM performance, explanation fluency or unsupported physiological claims, learning outcomes, or human physiological prediction. Graphs, displayed explanations, cancellation/retry, and mobile flows are covered by separate web unit/browser regression tests. Grammar `1.1.0` supports polite wording, mixed units, and bounded relative time changes. Evaluation oracles and the numeric model remain independent of the grammar implementation.
