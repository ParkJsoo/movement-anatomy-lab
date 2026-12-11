"""Usage: python -m evals --output results/reports/assistant-evaluation/run-name"""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

from fastapi.testclient import TestClient
from evals.runner import DEFAULT_DATASET, ROOT, app, evaluate, exit_code, load_dataset, markdown, provenance


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='외부 API 없이 실험 조수의 고정 요청과 계산 결과를 평가합니다.')
    parser.add_argument('--dataset', type=Path, default=DEFAULT_DATASET)
    parser.add_argument('--suite', choices=['all', 'contract', 'capability'], default='all')
    parser.add_argument('--split', choices=['all', 'development', 'regression'], default='all')
    parser.add_argument('--fail-on', choices=['all', 'contract'], default='all')
    parser.add_argument('--output', type=Path, default=None, help='새 로컬 보고서 폴더. 기존 폴더는 덮어쓰지 않습니다.')
    args = parser.parse_args(argv)
    try:
        dataset = load_dataset(args.dataset)
        metadata = provenance(args.dataset)
        with TestClient(app) as client:
            report = evaluate(dataset, client, suite=args.suite, split=args.split)
        code = exit_code(report, args.fail_on)
        report.update(provenance=metadata, fail_on=args.fail_on, exit_code=code,
                      created_at=datetime.now(timezone.utc).isoformat())
        output = args.output or ROOT / 'results/reports/assistant-evaluation' / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        output.mkdir(parents=True, exist_ok=False)
        (output / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
        (output / 'report.md').write_text(markdown(report), encoding='utf-8')
    except (OSError, ValueError) as exc:
        print(f'평가 설정/보고서 오류: {type(exc).__name__}: {exc}', file=sys.stderr)
        return 2
    for suite, stats in report['by_suite'].items():
        print(f"{suite}: {stats['passed']}/{stats['total']} 성공, {stats['failed']} 실패, {stats['errors']} 실행 오류")
    print(f"판정 기준: {args.fail_on} / 종료 코드 {code}. 보고서: {output / 'report.md'}")
    print('규칙 기반 조수의 고정 사례 평가입니다. 실제 LLM 성능·학습 효과는 평가하지 않았습니다.')
    return code


if __name__ == '__main__':
    raise SystemExit(main())
