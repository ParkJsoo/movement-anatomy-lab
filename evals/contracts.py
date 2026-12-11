"""Strict authored oracles; evaluator inputs are separate from planner inputs."""
from typing import Annotated, Literal

from pydantic import Field, model_validator
from physiology.schema import Contract, Identifier, Number
from services.api.assistant import SimulationInput


class ExpectedChange(Contract):
    scenario_id: Identifier
    field: str
    before: str
    after: str


class Sample(Contract):
    scenario_id: Identifier
    time_s: Annotated[Number, Field(ge=0)]
    vo2_l_min: Number
    target_l_min: Number


class Expected(Contract):
    action: Literal['run', 'clarify', 'unsupported']
    proposed_input: SimulationInput | None
    canonical_input: SimulationInput | None
    changes: list[ExpectedChange]
    samples: list[Sample]

    @model_validator(mode='after')
    def coherent_oracle(self):
        if self.action != 'run':
            if self.proposed_input is not None or self.canonical_input is not None or self.changes or self.samples:
                raise ValueError('Unresolved cases must not propose, change or simulate')
        else:
            if self.proposed_input is None or self.canonical_input is None or not self.changes:
                raise ValueError('Run cases require explicit inputs and changes')
            scenarios = {s.id: s for s in self.proposed_input.scenarios}
            if {s.scenario_id for s in self.samples} != set(scenarios):
                raise ValueError('Each proposed scenario needs an independent sample')
            if any(s.time_s > scenarios[s.scenario_id].duration_s for s in self.samples):
                raise ValueError('Reference samples must be inside observation')
            keys = [(s.scenario_id, s.time_s) for s in self.samples]
            if len(keys) != len(set(keys)):
                raise ValueError('Duplicate reference samples')
        return self


class ResultPoint(Contract):
    time_s: Number
    load: Number
    vo2_l_min: Number
    target_l_min: Number


class ResultSegment(Contract):
    start_s: Number
    end_s: Number
    initial_l_min: Number
    target_l_min: Number
    final_l_min: Number
    tau_s: Number | None
    t63_s: Number | None
    t90_s: Number | None
    reached63: bool | None
    reached90: bool | None
    reason: Literal['NO_TRANSITION'] | None


class ScenarioResult(Contract):
    scenario_id: Identifier
    series: Annotated[list[ResultPoint], Field(min_length=1, max_length=10_001)]
    segments: Annotated[list[ResultSegment], Field(min_length=1, max_length=16)]


class Normalization(Contract):
    scenario_id: Identifier
    code: Literal['REDUNDANT_EVENT_REMOVED']
    at_s: Number


class Source(Contract):
    id: str
    title: str
    url: str
    accessed: str
    rights: str


class SimulationEvidence(Contract):
    schema_version: Literal['1.0']
    model_id: Literal['vo2-lag-v1']
    model_version: Annotated[str, Field(min_length=1)]
    request_id: Identifier
    result_id: Annotated[str, Field(pattern=r'^sim_[0-9a-f]{64}$')]
    input_hash: Annotated[str, Field(pattern=r'^[0-9a-f]{64}$')]
    canonical_input: SimulationInput
    normalizations: list[Normalization]
    results: Annotated[list[ScenarioResult], Field(min_length=1, max_length=2)]
    model_assumptions: list[str]
    sources: list[Source]


class Case(Contract):
    id: Identifier
    family: Identifier
    split: Literal['development', 'regression']
    suite: Literal['contract', 'capability']
    category: Annotated[str, Field(min_length=1)]
    prompt: Annotated[str, Field(min_length=1, max_length=500)]
    current: SimulationInput
    criterion_ko: Annotated[str, Field(min_length=1)]
    criterion_en: Annotated[str, Field(min_length=1)]
    expected: Expected


class Dataset(Contract):
    dataset_version: Literal['assistant-eval-v1']
    cases: Annotated[list[Case], Field(min_length=1)]

    @model_validator(mode='after')
    def unique_and_unsplit_families(self):
        ids = [case.id for case in self.cases]
        if len(ids) != len(set(ids)):
            raise ValueError('Duplicate case IDs')
        families = {}
        for case in self.cases:
            if case.family in families and families[case.family] != case.split:
                raise ValueError('A case family cannot cross splits')
            families[case.family] = case.split
        return self
