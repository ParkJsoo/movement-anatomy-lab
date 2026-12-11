import json
from pathlib import Path

import pytest


@pytest.fixture
def payload():
    return json.loads((Path(__file__).parents[1] / "fixtures/scenarios/baseline.json").read_text())
