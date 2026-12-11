"""Evaluate real in-process HTTP endpoints against independent fixed oracles.

A matching run proposal is treated as confirmed by the authored case, then sent
through the existing simulation API. No server, external network or LLM is used.
"""
from collections import Counter
from copy import deepcopy
import hashlib
import importlib.metadata
import math
from pathlib import Path
import platform
import statistics
import subprocess
import time

from fastapi.testclient import TestClient
from pydantic import ValidationError

from physiology.schema import MODEL_ID, MODEL_VERSION, SCHEMA_VERSION
from services.api.app import app
from services.api.assistant import AssistantPlanResponse, GRAMMAR_VERSION, PROVIDER
from evals.contracts import Case, Dataset, SimulationEvidence

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = ROOT / 'evals/cases/assistant-v1.json'
EVALUATOR_VERSION = '1.1.0'


def load_dataset(path: Path) -> Dataset:
    return Dataset.model_validate_json(path.read_bytes())


def evaluate_case(case: Case, client: TestClient) -> dict:
    checks = {}
    row = dict(id=case.id, family=case.family, split=case.split, suite=case.suite,
               category=case.category, prompt=case.prompt, criterion=case.criterion_ko,
               expected_action=case.expected.action, actual_action=None,
               checks=checks, simulation_calls=0, error=None, result=None)
    payload = dict(request_id=case.id, revision=7,
                   prompt=case.prompt, current=case.current.model_dump())
    original = deepcopy(payload)
    started = time.perf_counter()
    phase = 'plan'
    try:
        response = client.post('/v1/assistant/plan', json=payload)
        checks['plan_http'] = response.status_code == 200
        if not checks['plan_http']:
            row['error'] = f'plan_http_{response.status_code}'
            return row
        try:
            plan = AssistantPlanResponse.model_validate(response.json())
        except (ValidationError, ValueError, TypeError):
            checks['plan_schema'] = False
            row['error'] = 'plan_schema'
            return row
        checks['plan_schema'] = True
        checks['request_preserved'] = payload == original
        checks['identity'] = (plan.request_id == payload['request_id'] and plan.revision == 7 and plan.provider == PROVIDER)
        checks['message_present'] = bool(plan.message.strip())
        row['actual_action'] = plan.action
        row['plan'] = plan.model_dump()
        checks['action'] = plan.action == case.expected.action
        checks['proposal'] = plan.proposed_input == case.expected.proposed_input
        actual_changes = [{key: getattr(c, key) for key in ('scenario_id', 'field', 'before', 'after')} for c in plan.changes]
        checks['changes'] = actual_changes == [c.model_dump() for c in case.expected.changes]
        # Do not authorize an unintended experiment when the proposal is wrong.
        if case.expected.action != 'run' or not all(checks.values()):
            return row
        phase = 'simulation'
        row['simulation_calls'] = 1
        response = client.post('/v1/simulations', json={**plan.proposed_input.model_dump(), 'request_id': payload['request_id']})
        checks['simulation_http'] = response.status_code == 200
        if not checks['simulation_http']:
            row['error'] = f'simulation_http_{response.status_code}'
            return row
        try:
            result = SimulationEvidence.model_validate(response.json()).model_dump()
        except (ValidationError, ValueError, TypeError):
            checks['simulation_schema'] = False
            row['error'] = 'simulation_schema'
            return row
        checks['simulation_schema'] = True
        checks['result_identity'] = (result['request_id'] == payload['request_id'] and result['schema_version'] == SCHEMA_VERSION
                                     and result['model_id'] == MODEL_ID and result['model_version'] == MODEL_VERSION
                                     and isinstance(result['result_id'], str) and bool(result['result_id']))
        checks['canonical_input'] = result['canonical_input'] == case.expected.canonical_input.model_dump()
        expected_ids = [s.id for s in case.expected.proposed_input.scenarios]
        checks['scenario_ids'] = [r['scenario_id'] for r in result['results']] == expected_ids
        observed = []
        for index, expected in enumerate(case.expected.samples):
            outputs = [r for r in result['results'] if r['scenario_id'] == expected.scenario_id]
            points = [p for r in outputs for p in r['series'] if math.isclose(p['time_s'], expected.time_s, rel_tol=0, abs_tol=1e-9)]
            good = len(points) == 1 and all(
                math.isclose(points[0][field], getattr(expected, field), rel_tol=1e-9, abs_tol=1e-12)
                for field in ('vo2_l_min', 'target_l_min'))
            checks[f'sample:{index}:{expected.scenario_id}:{expected.time_s}'] = good
            observed.append({'expected': expected.model_dump(), 'actual': points, 'passed': good})
        row['result'] = {key: result[key] for key in ('result_id', 'schema_version', 'model_id', 'model_version', 'canonical_input')}
        row['result']['samples'] = observed
    except Exception as exc:
        # Keep failed cases in the denominator; do not record arbitrary exception text.
        row['error'] = f'{phase}:{type(exc).__name__}'
        checks[f'{phase}_completed'] = False
    finally:
        row['elapsed_ms'] = (time.perf_counter() - started) * 1000
        row['passed'] = bool(checks) and all(checks.values()) and row['error'] is None
        row['failures'] = [name for name, passed in checks.items() if not passed]
    return row


def summarize(rows: list[dict]) -> dict:
    total = len(rows)
    elapsed = sorted(row['elapsed_ms'] for row in rows)
    runs = [row for row in rows if row['expected_action'] == 'run']
    return dict(total=total, passed=sum(r['passed'] for r in rows), failed=sum(not r['passed'] for r in rows),
                errors=sum(r['error'] is not None for r in rows),
                action_correct=sum(r['checks'].get('action', False) for r in rows),
                proposal_exact=sum(r['checks'].get('proposal', False) for r in rows),
                expected_runs=len(runs), successful_runs=sum(r['passed'] for r in runs),
                simulation_calls=sum(r['simulation_calls'] for r in rows),
                p50_ms=statistics.median(elapsed) if total else None,
                p95_ms=elapsed[math.ceil(.95 * total) - 1] if total else None)


def fingerprint(paths: list[Path]) -> str:
    digest = hashlib.sha256()
    for path in sorted(paths):
        digest.update(str(path.relative_to(ROOT)).encode())
        digest.update(b'\0')
        digest.update(path.read_bytes())
    return digest.hexdigest()


def provenance(path: Path) -> dict:
    def git(*args):
        try:
            return subprocess.check_output(['git', *args], cwd=ROOT, text=True, stderr=subprocess.DEVNULL).strip()
        except (OSError, subprocess.CalledProcessError):
            return None
    status = git('status', '--porcelain')
    return dict(evaluator_version=EVALUATOR_VERSION, provider=PROVIDER, grammar_version=GRAMMAR_VERSION, external_calls=0,
                dataset_sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                evaluator_sha256=fingerprint(list((ROOT / 'evals').glob('*.py'))),
                implementation_sha256=fingerprint(list((ROOT / 'services').rglob('*.py')) + list((ROOT / 'packages').rglob('*.py'))),
                git_commit=git('rev-parse', 'HEAD'), git_dirty=None if status is None else bool(status),
                python=platform.python_version(), platform=platform.platform(),
                dependencies={name: importlib.metadata.version(name) for name in ('pydantic', 'fastapi', 'httpx')},
                schema_version=SCHEMA_VERSION, model_id=MODEL_ID, model_version=MODEL_VERSION)


def evaluate(dataset: Dataset, client: TestClient, *, suite='all', split='all') -> dict:
    cases = [c for c in dataset.cases if (suite == 'all' or c.suite == suite) and (split == 'all' or c.split == split)]
    if not cases:
        raise ValueError('The selected evaluation has no cases')
    rows = [evaluate_case(case, client) for case in cases]
    return dict(dataset_version=dataset.dataset_version, selection=dict(suite=suite, split=split),
                summary=summarize(rows), by_suite={s: summarize([r for r in rows if r['suite'] == s]) for s in sorted({r['suite'] for r in rows})},
                by_split={s: summarize([r for r in rows if r['split'] == s]) for s in sorted({r['split'] for r in rows})},
                by_category={s: summarize([r for r in rows if r['category'] == s]) for s in sorted({r['category'] for r in rows})},
                family_counts=dict(Counter(c.family for c in cases)), cases=rows)


def exit_code(report: dict, fail_on: str) -> int:
    # Infrastructure errors always fail, even when capability findings are non-gating.
    if report['summary']['errors']:
        return 1
    if fail_on == 'contract' and 'contract' not in report['by_suite']:
        raise ValueError('The contract gate requires contract cases in the selection')
    failed = report['summary']['failed'] if fail_on == 'all' else report['by_suite'].get('contract', {}).get('failed', 0)
    return int(bool(failed))


def markdown(report: dict) -> str:
    summary = report['summary']
    lines = ['# 오프라인 실험 조수 평가', '',
             '자체 작성한 고정 사례를 평가했습니다. 실사용자 수집 자료나 블라인드 평가가 아니며 실제 LLM 성능을 측정하지 않습니다.', '',
             f"전체 {summary['total']}개 · 성공 {summary['passed']}개 · 실패 {summary['failed']}개 · 실행 오류 {summary['errors']}개",
             f"의미별 사례군 {len(report['family_counts'])}개 (말바꾸기·숫자 변형을 독립 의도로 세지 않습니다.)",
             f"종료 기준: {report['fail_on']} · 종료 코드: {report['exit_code']} (계약 통과와 전체 요청 충족은 다릅니다.)", '',
             '| 구분 | 전체 | 성공 | 실패 | action 일치 | 기대 실행 / 성공 실행 |', '|---|---:|---:|---:|---:|---:|']
    for suite, stats in report['by_suite'].items():
        lines.append(f"| {suite} | {stats['total']} | {stats['passed']} | {stats['failed']} | {stats['action_correct']} | {stats['expected_runs']} / {stats['successful_runs']} |")
    for title, key in [('분할별 결과', 'by_split'), ('요청 종류별 결과', 'by_category')]:
        lines += ['', f'## {title}', '', '| 구분 | 전체 | 성공 | 실패 |', '|---|---:|---:|---:|']
        for group, stats in report[key].items():
            lines.append(f"| {group.replace('|', '/')} | {stats['total']} | {stats['passed']} | {stats['failed']} |")
    lines += ['', '## 실패 사례', '']
    for row in report['cases']:
        if not row['passed']:
            lines += [f"### {row['id']} ({row['suite']}, {row['split']})", '',
                      row['prompt'].replace('<', '&lt;').replace('>', '&gt;'), '',
                      f"성공 기준: {row['criterion']}",
                      f"기대 행동: {row['expected_action']} · 실제 행동: {row['actual_action'] or '응답 없음'}",
                      f"실패 항목: {', '.join(row['failures'])} · 실행 오류: {row['error'] or '없음'}", '']
    if summary['failed'] == 0:
        lines += ['없음.', '']
    lines += ['## 재현 정보', '', '| 항목 | 값 |', '|---|---|']
    for key, value in report['provenance'].items():
        text = ', '.join(f'{k}: {v}' for k, v in value.items()) if isinstance(value, dict) else str(value)
        lines.append(f"| {key} | {text.replace('|', '/')} |")
    lines += ['',
              '## 판정 범위', '',
              '- 성공은 기대 action·전체 제안 입력·변경 내역·요청 식별 정보가 일치함을 뜻합니다. 실행 사례는 실제 API 계산과 독립 기준 표본까지 일치해야 합니다.',
              '- 잘못된 변경안은 실행하지 않습니다. 미해결·미지원 사례는 계산하지 않아야 합니다. 실패와 오류도 전체 분모에 포함합니다.',
              '- 표본 시각 허용오차는 절대 1e-9초, 수치는 상대 1e-9 / 절대 1e-12 L/min입니다. 보간하지 않습니다.',
              '- 설명의 자연스러움·근거 없는 생리 주장·학습 효과는 자동 채점하지 않습니다. 화면 상태/설명은 별도 브라우저 회귀의 대상입니다.',
              '- 시간은 로컬 HTTP 어댑터와 계산을 포함합니다. p50/p95는 모든 사례 기준이며 외부 모델 지연이나 비용이 아닙니다.',
              f"- p50 {summary['p50_ms']:.3f} ms / p95 {summary['p95_ms']:.3f} ms. 외부 호출 0회.", '']
    return '\n'.join(lines)
