import argparse
import json
from pathlib import Path
from .contract import DEFAULT_ASSET, inspection, new_project


def main():
    parser = argparse.ArgumentParser(description='Prepare or inspect an anatomical authoring draft; never release a clip.')
    parser.add_argument('command', choices=['init', 'check'])
    parser.add_argument('path', type=Path)
    parser.add_argument('--asset-dir', type=Path, default=DEFAULT_ASSET)
    args = parser.parse_args()
    if args.command == 'init':
        project = new_project(args.asset_dir)
        args.path.parent.mkdir(parents=True, exist_ok=True)
        with args.path.open('x') as handle:
            json.dump(project, handle, ensure_ascii=False, indent=2, allow_nan=False)
        print(f'Created draft: {args.path}')
    else:
        report = inspection(json.loads(args.path.read_text()), args.asset_dir)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 2 if report['annotationBlockers'] else 0
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
