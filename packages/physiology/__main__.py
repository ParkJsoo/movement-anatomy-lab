"""Run a local JSON scenario: python -m physiology fixtures/scenarios/baseline.json."""

import argparse
import json
from pathlib import Path

from . import SimulationRequest, simulate

parser = argparse.ArgumentParser(description="Run the educational VO2 model locally")
parser.add_argument("scenario", type=Path)
args = parser.parse_args()
print(json.dumps(simulate(SimulationRequest.model_validate_json(args.scenario.read_text())),
                 ensure_ascii=False, allow_nan=False, indent=2))
