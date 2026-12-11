"""Negative controls verify that scoring detects failures instead of hiding them."""
from copy import deepcopy
import json
from pathlib import Path
import socket

from fastapi.testclient import TestClient
import pytest
from pydantic import ValidationError

from evals.__main__ import main
from evals.contracts import Case, Dataset
from evals.runner import app, evaluate, evaluate_case, exit_code, load_dataset, DEFAULT_DATASET
from services.api import app as api_module
from services.api.assistant import plan


@pytest.fixture
def case():
    current = json.loads(Path('fixtures/scenarios/baseline.json').read_text())
    current.pop('request_id')
    expected = deepcopy(current)
    expected['scenarios'][0]['tau_on_s'] = 60
    return Case.model_validate(dict(id='tau-minute', family='tau', split='development', suite='contract',
        category='units', prompt='상승 시간상수를 1분으로 바꿔줘', current=current,
        criterion_ko='상승 시간상수만 60초로 바꾸고 90초 계산을 검증한다.',
        criterion_en='Change only on tau to 60 s; check the sample at 90 s.',
        expected=dict(action='run', proposed_input=expected, canonical_input=expected,
            changes=[dict(scenario_id='baseline', field='tau_on_s', before='30초', after='60초')],
            samples=[dict(scenario_id='baseline', time_s=90, vo2_l_min=0.7721632083448399, target_l_min=1.5)])))


def test_real_offline_plan_to_simulation_needs_no_socket(case, monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError('Network must not be used')
    monkeypatch.setattr(socket.socket, 'connect', forbidden)
    with TestClient(app) as client:
        row = evaluate_case(case, client)
    assert row['passed']
    assert row['simulation_calls'] == 1
    assert row['result']['samples'][0]['actual'][0]['vo2_l_min'] == pytest.approx(0.7721632083448399)


@pytest.mark.parametrize('defect', ['other_field', 'unit', 'revision', 'changes'])
def test_wrong_proposal_or_identity_is_detected_and_never_executed(case, monkeypatch, defect):
    def broken(request):
        response = plan(request).model_dump()
        if defect == 'other_field':
            response['proposed_input']['scenarios'][0]['tau_off_s'] = 80
        elif defect == 'unit':
            response['proposed_input']['scenarios'][0]['tau_on_s'] = 6
        elif defect == 'revision':
            response['revision'] += 1
        else:
            response['changes'][0]['after'] = '6초'
        return response
    monkeypatch.setattr(api_module, 'plan', broken)
    with TestClient(app) as client:
        row = evaluate_case(case, client)
    assert not row['passed']
    assert row['simulation_calls'] == 0
    assert {'other_field': 'proposal', 'unit': 'proposal', 'revision': 'identity', 'changes': 'changes'}[defect] in row['failures']


@pytest.mark.parametrize('defect', ['value', 'missing_sample', 'duplicate_sample', 'canonical', 'identity', 'nonfinite'])
def test_wrong_simulation_evidence_fails(case, monkeypatch, defect):
    original = api_module.simulate
    def broken(request):
        result = original(request)
        series = result['results'][0]['series']
        point = next(p for p in series if p['time_s'] == 90)
        if defect == 'value':
            point['vo2_l_min'] = 1.1
        elif defect == 'missing_sample':
            series.remove(point)
        elif defect == 'duplicate_sample':
            series.append(deepcopy(point))
        elif defect == 'canonical':
            result['canonical_input']['scenarios'][0]['tau_off_s'] = 90
        elif defect == 'identity':
            result['request_id'] = 'different-request'
        else:
            point['vo2_l_min'] = float('nan')
        return result
    monkeypatch.setattr(api_module, 'simulate', broken)
    with TestClient(app) as client:
        row = evaluate_case(case, client)
    assert not row['passed']
    assert row['simulation_calls'] == 1


def test_unresolved_cases_do_not_simulate(case, monkeypatch):
    data = case.model_dump()
    data.update(prompt='내 VO2max를 알려줘')
    data['expected'] = dict(action='unsupported', proposed_input=None, canonical_input=None, changes=[], samples=[])
    def forbidden(request):
        raise AssertionError('No simulation for unresolved cases')
    monkeypatch.setattr(api_module, 'simulate', forbidden)
    with TestClient(app) as client:
        row = evaluate_case(Case.model_validate(data), client)
    assert row['passed']
    assert row['simulation_calls'] == 0


def test_errors_stay_in_denominator_and_cannot_be_waived(case):
    bad = case.model_copy(update={'id': 'broken-case', 'suite': 'capability'})
    dataset = Dataset(dataset_version='assistant-eval-v1', cases=[case, bad])
    with TestClient(app) as real:
        class FailingClient:
            def post(self, url, json):
                if json['request_id'] == 'broken-case':
                    raise RuntimeError('private diagnostic must not appear in report')
                return real.post(url, json=json)
        report = evaluate(dataset, FailingClient())
    assert report['summary']['total'] == 2
    assert report['summary']['failed'] == report['summary']['errors'] == 1
    assert report['summary']['passed'] == 1
    assert report['summary']['action_correct'] == 1
    assert exit_code(report, 'contract') == 1
    assert 'private diagnostic' not in json.dumps(report)


def test_capability_gap_and_contract_gate_remain_separate(case, monkeypatch):
    gap = case.model_copy(update={'id': 'polite-request', 'suite': 'capability', 'prompt': '상승 시간상수를 1분으로 바꿔 주세요'})
    def unresolved(request):
        if request.request_id == gap.id:
            return dict(request_id=request.request_id, revision=request.revision, provider='offline-rules-v1',
                        action='clarify', message='확인이 필요합니다.', proposed_input=None, changes=[])
        return plan(request)
    monkeypatch.setattr(api_module, 'plan', unresolved)
    dataset = Dataset(dataset_version='assistant-eval-v1', cases=[case, gap])
    with TestClient(app) as client:
        report = evaluate(dataset, client)
    assert report['summary']['passed'] == report['summary']['failed'] == 1
    assert report['by_suite']['capability']['successful_runs'] == 0
    assert report['by_suite']['capability']['expected_runs'] == 1
    assert exit_code(report, 'all') == 1
    assert exit_code(report, 'contract') == 0


@pytest.mark.parametrize('defect', ['empty', 'duplicate', 'split_family', 'no_reference'])
def test_invalid_or_empty_datasets_are_rejected(case, defect):
    data = dict(dataset_version='assistant-eval-v1', cases=[case.model_dump()])
    if defect == 'empty':
        data['cases'] = []
    elif defect in ('duplicate', 'split_family'):
        second = case.model_dump()
        if defect == 'split_family':
            second.update(id='new-id', split='regression')
        data['cases'].append(second)
    else:
        data['cases'][0]['expected']['samples'] = []
    with pytest.raises(ValidationError):
        Dataset.model_validate(data)


def test_empty_selection_fails(case):
    dataset = Dataset(dataset_version='assistant-eval-v1', cases=[case])
    with TestClient(app) as client, pytest.raises(ValueError, match='no cases'):
        evaluate(dataset, client, split='regression')


def test_cli_writes_readable_evidence_and_never_overwrites(case, tmp_path):
    dataset = tmp_path / 'cases.json'
    dataset.write_text(json.dumps(dict(dataset_version='assistant-eval-v1', cases=[case.model_dump()])))
    output = tmp_path / 'run'
    assert main(['--dataset', str(dataset), '--output', str(output)]) == 0
    evidence = json.loads((output / 'report.json').read_text())
    assert evidence['provenance']['external_calls'] == 0
    assert len(evidence['provenance']['dataset_sha256']) == 64
    assert evidence['summary']['successful_runs'] == 1
    text = (output / 'report.md').read_text()
    assert '실제 LLM 성능을 측정하지 않습니다' in text
    assert '전체 1개 · 성공 1개 · 실패 0개' in text
    assert main(['--dataset', str(dataset), '--output', str(output)]) == 2
    assert json.loads((output / 'report.json').read_text()) == evidence
    assert main(['--dataset', str(dataset), '--split', 'regression', '--output', str(tmp_path / 'empty')]) == 2


def test_fixed_corpus_contract_and_family_counts():
    dataset = load_dataset(DEFAULT_DATASET)
    assert len(dataset.cases) == 40
    assert sum(c.suite == 'contract' for c in dataset.cases) == 32
    assert sum(c.split == 'development' for c in dataset.cases) == 24
    with TestClient(app) as client:
        report = evaluate(dataset, client)
    assert report['by_suite']['contract']['failed'] == 0, [r for r in report['cases'] if r['suite'] == 'contract' and not r['passed']]
    # Capability expectations remain genuine goals; their failures are reported,
    # not rewritten into refusals just to make the evaluator pass.
    assert all(c.expected.action == 'run' for c in dataset.cases if c.suite == 'capability')
    assert report['summary']['total'] == 40


def test_legitimate_normalization_has_an_independent_canonical_oracle(case):
    data = case.model_dump()
    redundant = dict(at_s=30, load=0)
    data['current']['scenarios'][0]['events'].insert(1, redundant)
    data['expected']['proposed_input']['scenarios'][0]['events'].insert(1, deepcopy(redundant))
    # Canonical oracle deliberately remains the original three events.
    with TestClient(app) as client:
        row = evaluate_case(Case.model_validate(data), client)
    assert row['passed'], row
    assert len(row['plan']['proposed_input']['scenarios'][0]['events']) == 4
    assert len(row['result']['canonical_input']['scenarios'][0]['events']) == 3


@pytest.mark.parametrize('defect', ['segments', 'model_version', 'series_type'])
def test_invalid_simulation_schema_is_an_error_even_in_capability(case, monkeypatch, defect):
    original = api_module.simulate
    def broken(request):
        result = original(request)
        if defect == 'segments':
            result['results'][0].pop('segments')
        elif defect == 'model_version':
            result['model_version'] = 123
        else:
            result['results'][0]['series'][0]['load'] = '0'
        return result
    monkeypatch.setattr(api_module, 'simulate', broken)
    dataset = Dataset(dataset_version='assistant-eval-v1', cases=[case.model_copy(update={'suite': 'capability'})])
    with TestClient(app) as client:
        report = evaluate(dataset, client)
    assert report['cases'][0]['error'] == 'simulation_schema'
    assert report['summary']['errors'] == 1
    assert exit_code(report, 'contract') == 1


def test_nearby_reference_times_never_overwrite_a_failed_check(case):
    data = case.model_dump()
    # Distinct physical event times remain distinct even if display rounding agrees.
    for value in (data['current'], data['expected']['proposed_input'], data['expected']['canonical_input']):
        value['scenarios'][0]['events'].insert(2, dict(at_s=90.00001, load=0.5))
    data['expected']['samples'] = [
        dict(scenario_id='baseline', time_s=90, vo2_l_min=1.1, target_l_min=1.5),  # deliberately wrong
        dict(scenario_id='baseline', time_s=90.00001, vo2_l_min=0.7721633296509617, target_l_min=0.9),
    ]
    with TestClient(app) as client:
        row = evaluate_case(Case.model_validate(data), client)
    assert [sample['passed'] for sample in row['result']['samples']] == [False, True]
    assert len([key for key in row['checks'] if key.startswith('sample:')]) == 2
    assert not row['passed']


def test_an_empty_contract_gate_is_not_a_pass(case):
    dataset = Dataset(dataset_version='assistant-eval-v1', cases=[case.model_copy(update={'suite': 'capability'})])
    with TestClient(app) as client:
        report = evaluate(dataset, client)
    with pytest.raises(ValueError, match='requires contract cases'):
        exit_code(report, 'contract')
