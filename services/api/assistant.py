"""Deterministic, offline planning for a deliberately small Korean grammar.

The planner never simulates, executes code, accesses URLs, or calls an LLM.
Its output is a validated proposal; the simulation endpoint remains the engine.
"""

from dataclasses import dataclass
import math
import re
from typing import Annotated, Literal

from pydantic import Field, ValidationError, model_validator

from physiology.schema import Contract, Identifier, Scenario, SimulationRequest, Units

PROVIDER = "offline-rules-v1"
GRAMMAR_VERSION = "1.1.0"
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


# Each grammar matches the entire normalized prompt. Shared fragments describe
# syntax only; no prefix extraction or ignored trailing instruction is allowed.
NUMBER = r"-?[0-9]+(?:\.[0-9]+)?"
QUANTITY = rf"(?P<quantity>{NUMBER}\s*분(?:\s*{NUMBER}\s*초)?|{NUMBER}\s*초)"
PREFIX = (r"(?:(?:다른\s+조건은\s+유지하고|나머지는\s+그대로\s+두고)|"
          r"(?:조건\s*)?(?P<preserved>[AB])는\s*그대로\s*두고)\s+")
PREFIX = rf"(?:{PREFIX})?"
TARGET = r"(?:(?:조건\s*)?(?P<condition>[AB])(?:의)?\s*)?"
FIELD = (r"(?P<field>상승\s*시간상수|하강\s*시간상수|회복\s*시간상수|"
         r"운동\s*시작|운동\s*종료|운동\s*중단|전체\s*관찰\s*시간|관찰\s*시간|표본\s*간격)")
PLEASE = r"\s*(?:줘|주세요)"
# An explicit preservation sentence is the only permitted second clause.
SUFFIX = (r"(?:[.]?\s*나머지는\s*그대로\s*(?:둬|두세요))?[.!?]?")
SET_OPERATION = rf"(?P<operation>(?:바꿔|변경해|설정해){PLEASE}|바꿔서\s*비교해{PLEASE})"
GRAMMARS = (
    ("set", re.compile(rf"{PREFIX}{TARGET}{FIELD}(?:[을를]|만)\s*{QUANTITY}(?:으로|로)\s*{SET_OPERATION}{SUFFIX}")),
    ("sample", re.compile(rf"{PREFIX}{TARGET}{QUANTITY}마다\s*표본을\s*찍어{PLEASE}{SUFFIX}")),
    ("stop", re.compile(rf"{PREFIX}{TARGET}운동을\s*{QUANTITY}에\s*(?:끝내|종료해|중단해){PLEASE}{SUFFIX}")),
    ("advance", re.compile(rf"{PREFIX}{TARGET}운동\s*시작을\s*{QUANTITY}\s*(?:만큼\s*)?앞당겨{PLEASE}{SUFFIX}")),
    ("extend", re.compile(rf"{PREFIX}{TARGET}(?:전체\s*)?관찰\s*시간을\s*{QUANTITY}\s*(?:만큼\s*)?(?:더\s*)?늘려{PLEASE}{SUFFIX}")),
    ("clone", re.compile(rf"{PREFIX}(?:기준\s*조건|조건\s*(?P<condition>[AB]))[을를]\s*(?:복사해서|복제해서)\s*{FIELD}[이가]\s*{QUANTITY}인\s*조건\s*(?P<clone_target>[AB])를\s*만들어{PLEASE}{SUFFIX}")),
)
DURATION = re.compile(rf"(?:(?P<minutes>{NUMBER})\s*분(?:\s*(?P<mixed_seconds>{NUMBER})\s*초)?|(?P<seconds>{NUMBER})\s*초)")


@dataclass(frozen=True)
class ParsedCommand:
    field_name: str
    quantity_s: float
    condition: str | None
    preserved: str | None
    operation: str  # set, advance, or extend
    compare: bool
    clone_target: str | None


def _parse(prompt: str) -> ParsedCommand | None:
    for grammar, pattern in GRAMMARS:
        match = pattern.fullmatch(prompt)
        if match is None:
            continue
        parts = match.groupdict()
        duration = DURATION.fullmatch(parts["quantity"])
        assert duration is not None  # The same quantity grammar has already matched.
        components = duration.groupdict()
        # Inspect lexical signs before float conversion: a negative decimal can
        # underflow to -0.0, which would incorrectly pass a numeric >= 0 check.
        negative = any(value is not None and value.startswith("-") for value in components.values())
        if negative:
            quantity = math.nan
        else:
            minutes = float(components["minutes"] or 0)
            seconds = float(components["seconds"] or components["mixed_seconds"] or 0)
            quantity = minutes * 60 + seconds
        default_field = {"sample": "표본간격", "stop": "운동종료", "advance": "운동시작", "extend": "관찰시간"}
        field_name = re.sub(r"\s", "", parts.get("field") or default_field.get(grammar, ""))
        return ParsedCommand(
            field_name=field_name,
            quantity_s=quantity,
            condition=parts.get("condition"),
            preserved=parts.get("preserved"),
            operation=grammar if grammar in ("advance", "extend") else "set",
            compare=grammar == "clone" or (parts.get("operation") or "").startswith("바꿔서"),
            clone_target=parts.get("clone_target"),
        )
    return None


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
    command = _parse(prompt)
    if command is None:
        # Recognizing a field only chooses a helpful error; it never produces a plan.
        recognizable = any(name in re.sub(r"\s", "", prompt) for name in FIELD_MAP)
        if not prompt:
            return _response(request, "clarify", f"변경할 항목, 숫자와 초/분 단위를 입력해 주세요. {EXAMPLE}")
        if recognizable:
            return _response(request, "clarify", f"요청 전체를 한 개의 지원 문장으로 확인할 수 없습니다. 부정문·여러 명령·추가 지시를 함께 해석하지 않습니다. {EXAMPLE}")
        return _response(request, "unsupported", "지원 항목은 상승·하강 시간상수, 운동 시작·종료, 관찰 시간, 표본 간격입니다. 코드 실행이나 임의 도구 호출은 지원하지 않습니다.")

    condition = command.condition
    compare = command.compare
    count = len(request.current.scenarios)
    if command.clone_target == "A":
        return _response(request, "clarify", "기존 조건 A는 덮어쓰지 않습니다. 조건 A를 복제해 새 조건 B를 만들지 확인해 주세요.")
    if compare and count != 1:
        return _response(request, "clarify", "이미 두 조건이 있습니다. 새 비교 조건을 추가하지 않았습니다. 조건 A 또는 B를 지정해 한 항목을 변경해 주세요.")
    if condition is None and count == 2:
        return _response(request, "clarify", "변경할 대상이 두 개입니다. 조건 A 또는 조건 B를 지정해 주세요.")
    index = 1 if condition == "B" else 0
    if index >= count:
        return _response(request, "clarify", "조건 B가 아직 없습니다. 조건 A를 바꿀지, 조건 A를 복제해 비교할지 명시해 주세요.")

    if command.preserved is not None:
        preserved_index = 1 if command.preserved == "B" else 0
        if preserved_index >= count:
            return _response(request, "clarify", f"보존할 조건 {command.preserved}가 아직 없습니다. 변경 대상과 보존할 대상을 확인해 주세요.")
        if preserved_index == (1 if compare else index):
            return _response(request, "clarify", f"조건 {command.preserved}를 보존하면서 동시에 변경할 수 없습니다. 한 대상을 명확히 지정해 주세요.")

    field, label = FIELD_MAP[command.field_name]
    if not math.isfinite(command.quantity_s):
        return _response(request, "clarify", "시간은 음수가 아닌 유한한 초/분 값이어야 합니다. 혼합 단위의 각 값도 음수일 수 없습니다.")
    if command.operation != "set" and command.quantity_s <= 0:
        return _response(request, "clarify", "앞당기거나 늘릴 시간은 0보다 큰 유한한 값으로 지정해 주세요.")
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
        changed_field = f"events[{event_index}].at_s"
    else:
        before = target[field]
        changed_field = field

    value = command.quantity_s
    if command.operation == "advance":
        value = before - value
    elif command.operation == "extend":
        value = before + value
    if field in ("start", "stop"):
        target["events"][event_index]["at_s"] = value
    else:
        target[field] = value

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
