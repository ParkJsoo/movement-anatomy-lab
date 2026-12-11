"""Deterministic, offline planning for a deliberately small Korean grammar.

The planner never simulates, executes code, accesses URLs, or calls an LLM.
Its output is a validated proposal; the simulation endpoint remains the engine.
"""

import re
from typing import Annotated, Literal

from pydantic import Field, ValidationError, model_validator

from physiology.schema import Contract, Identifier, Scenario, SimulationRequest, Units

PROVIDER = "offline-rules-v1"
MAX_REVISION = 9_007_199_254_740_991  # Largest exact JavaScript integer.


class SimulationInput(Contract):
    schema_version: Literal["1.0"]
    model_id: Literal["vo2-lag-v1"]
    units: Units
    scenarios: Annotated[list[Scenario], Field(min_length=1, max_length=2)]

    @model_validator(mode="after")
    def use_simulation_contract(self):
        # Reuse all cross-field validation, including IDs and future engine checks.
        SimulationRequest.model_validate({**self.model_dump(), "request_id": "offline-validation"})
        return self


class AssistantPlanRequest(Contract):
    request_id: Identifier
    revision: Annotated[int, Field(ge=0, le=MAX_REVISION)]
    prompt: Annotated[str, Field(min_length=1, max_length=500)]
    current: SimulationInput


class Change(Contract):
    scenario_id: Identifier
    field: str
    label: str
    before: str
    after: str


class AssistantPlanResponse(Contract):
    request_id: Identifier
    revision: Annotated[int, Field(ge=0, le=MAX_REVISION)]
    provider: Literal["offline-rules-v1"]
    action: Literal["run", "clarify", "unsupported"]
    message: str
    changes: list[Change]
    proposed_input: SimulationInput | None

    @model_validator(mode="after")
    def proposal_only_for_run(self):
        if (self.action == "run") != (self.proposed_input is not None):
            raise ValueError("Only run plans may contain a proposed input")
        if self.action != "run" and self.changes:
            raise ValueError("Unresolved plans cannot contain changes")
        return self


# The entire normalized prompt must match. No extraction from a larger instruction.
COMMAND = re.compile(
    r"(?:다른\s+조건은\s+유지하고\s+)?"
    r"(?:조건\s*(?P<condition>[AB])(?:의)?\s*)?"
    r"(?P<field>상승\s*시간상수|하강\s*시간상수|회복\s*시간상수|"
    r"운동\s*시작|운동\s*종료|운동\s*중단|전체\s*관찰\s*시간|관찰\s*시간|표본\s*간격)"
    r"[을를]\s*(?P<value>-?[0-9]+(?:\.[0-9]+)?)\s*(?P<unit>초|분)"
    r"(?:으로|로)\s*(?P<operation>바꿔줘|변경해줘|바꿔서\s*비교해줘)[.!?]?"
)
FIELD_MAP = {
    "상승시간상수": ("tau_on_s", "상승 시간상수"),
    "하강시간상수": ("tau_off_s", "하강 시간상수"),
    "회복시간상수": ("tau_off_s", "하강 시간상수"),
    "운동시작": ("start", "운동 시작"),
    "운동종료": ("stop", "운동 종료"),
    "운동중단": ("stop", "운동 종료"),
    "관찰시간": ("duration_s", "관찰 시간"),
    "전체관찰시간": ("duration_s", "관찰 시간"),
    "표본간격": ("sample_interval_s", "표본 간격"),
}
EXAMPLE = "예: 조건 A의 상승 시간상수를 60초로 바꿔줘"


def _seconds(value: float) -> str:
    return f"{int(value) if value.is_integer() else value}초"


def _response(request: AssistantPlanRequest, action, message, changes=None, proposed=None):
    return AssistantPlanResponse(
        request_id=request.request_id,
        revision=request.revision,
        provider=PROVIDER,
        action=action,
        message=message,
        changes=changes or [],
        proposed_input=proposed,
    )


def _range_message(field: str, label: str, original: dict) -> str:
    if field == "start":
        return f"운동 시작은 0초보다 크고 종료 {_seconds(original['events'][2]['at_s'])}보다 빨라야 합니다. 다른 전환은 자동으로 옮기지 않습니다."
    if field == "stop":
        return f"운동 종료는 시작 {_seconds(original['events'][1]['at_s'])}보다 늦고 관찰 시간 {_seconds(original['duration_s'])} 이하여야 합니다."
    bounds = Scenario.model_fields[field].metadata
    low = next(item.ge for item in bounds if hasattr(item, "ge"))
    high = next(item.le for item in bounds if hasattr(item, "le"))
    message = f"{label}은 {_seconds(float(low))} 이상 {_seconds(float(high))} 이하의 유한수여야 합니다."
    if field == "duration_s":
        message += f" 마지막 부하 전환 {_seconds(original['events'][-1]['at_s'])}보다 짧게 설정할 수 없습니다."
    return message


def plan(request: AssistantPlanRequest) -> AssistantPlanResponse:
    """Return a reviewable proposal without changing the caller's input."""
    prompt = " ".join(request.prompt.split())
    match = COMMAND.fullmatch(prompt)
    if match is None:
        # Recognizing a field only chooses a helpful error; it never produces a plan.
        recognizable = any(name in re.sub(r"\s", "", prompt) for name in FIELD_MAP)
        if not prompt:
            return _response(request, "clarify", f"변경할 항목, 숫자와 초/분 단위를 입력해 주세요. {EXAMPLE}")
        if recognizable:
            return _response(request, "clarify", f"요청 전체를 한 개의 지원 문장으로 확인할 수 없습니다. 부정문·여러 명령·추가 지시를 함께 해석하지 않습니다. {EXAMPLE}")
        return _response(request, "unsupported", "지원 항목은 상승·하강 시간상수, 운동 시작·종료, 관찰 시간, 표본 간격입니다. 코드 실행이나 임의 도구 호출은 지원하지 않습니다.")

    condition = match["condition"]
    compare = match["operation"].startswith("바꿔서")
    count = len(request.current.scenarios)
    if compare and count != 1:
        return _response(request, "clarify", "이미 두 조건이 있습니다. 새 비교 조건을 추가하지 않았습니다. 조건 A 또는 B를 지정해 한 항목을 변경해 주세요.")
    if condition is None and count == 2:
        return _response(request, "clarify", "변경할 대상이 두 개입니다. 조건 A 또는 조건 B를 지정해 주세요.")
    index = 1 if condition == "B" else 0
    if index >= count:
        return _response(request, "clarify", "조건 B가 아직 없습니다. 조건 A를 바꿀지, 조건 A를 복제해 비교할지 명시해 주세요.")

    field, label = FIELD_MAP[re.sub(r"\s", "", match["field"])]
    value = float(match["value"]) * (60 if match["unit"] == "분" else 1)
    # model_dump creates independent lists/dicts; frozen input models are never mutated.
    proposed_data = request.current.model_dump()
    original = request.current.scenarios[index].model_dump()
    changes = []
    if compare:
        clone = request.current.scenarios[0].model_dump()
        clone["id"] = "comparison" if clone["id"] != "comparison" else "comparison_2"
        proposed_data["scenarios"].append(clone)
        index = 1
        changes.append(Change(scenario_id=clone["id"], field="scenarios", label="비교 조건 추가",
                              before="1개 조건", after="2개 조건 · 조건 A 복제"))
    target = proposed_data["scenarios"][index]

    if field in ("start", "stop"):
        events = original["events"]
        if not (len(events) == 3 and events[0]["at_s"] == 0 and events[0]["load"] == 0
                and events[1]["load"] > 0 and events[2]["load"] == 0):
            return _response(request, "clarify", "운동 시작·종료 변경은 0초 휴식 → 한 번의 양의 부하 → 0부하 중단의 세 전환에서만 지원합니다. 복잡한 부하 일정은 직접 편집해 주세요.")
        event_index = 1 if field == "start" else 2
        before = target["events"][event_index]["at_s"]
        target["events"][event_index]["at_s"] = value
        changed_field = f"events[{event_index}].at_s"
    else:
        before = target[field]
        target[field] = value
        changed_field = field

    try:
        proposed = SimulationInput.model_validate(proposed_data)
    except ValidationError:
        return _response(request, "clarify", _range_message(field, label, original))
    if before == value and not compare:
        return _response(request, "clarify", f"{label}은 이미 {_seconds(value)}입니다. 변경할 내용이 없습니다.")
    if before != value:
        changes.append(Change(scenario_id=target["id"], field=changed_field, label=label,
                              before=_seconds(before), after=_seconds(value)))
    message = ("조건 A를 복제해 조건 B를 추가하는 계획입니다. " if compare else "지정한 항목만 변경하는 계획입니다. ")
    message += "다른 입력은 보존했습니다. 아직 계산하지 않았으며, 제안된 조건을 확인한 뒤 실행할 수 있습니다."
    return _response(request, "run", message, changes, proposed)
