import hashlib
import json

import pytest

from services.api import scene_questions as qa
from .client import local_client


def write(path, obj):
    data = json.dumps(obj).encode()
    path.write_bytes(data)
    return hashlib.sha256(data).hexdigest()


@pytest.fixture
def scene(tmp_path, monkeypatch):
    mesh = write(tmp_path / "mesh.json", [{"id": "bone", "name": "오른쪽 종골(뒤꿈치뼈)"}])
    digest = write(tmp_path / "manifest.json", {"files": {"mesh.json": {"sha256": mesh}}})
    path = tmp_path / "catalog.json"
    catalog = write(path, {"version": 1, "studies": [{
        "id": "raise", "label": "들기", "observation": "지지를 관찰",
        "clips": [{"manifest": "manifest.json", "manifestSha256": digest,
                   "label": label, "condition": label} for label in ["서서", "앉아서"]],
        "phases": [{"label": label, "explanation": label} for label in ["시작", "상승"]],
    }]})
    monkeypatch.setenv("ANATOMY_CATALOG", str(path))
    return dict(study="raise", catalogSha256=catalog, manifests=[digest, digest], phase=0, variant=1, selected="bone",
                compare=False, question="상승 단계로 이동해 줘")


def proposal(kind="phase"):
    return qa.Selection(kind=kind, variant=0, phase=0, structure=-1, lesson="none", move=False)


def post(scene):
    return local_client().post("/v1/anatomy/questions", json=scene)


@pytest.mark.parametrize(("question", "kind", "variant", "single"), [
    ("지금 어떤 동작인가요?", "phase", 1, False),
    ("지금 선택한 구조는?", "structure", 1, False),
    ("앉아서 선택한 구조는?", "structure", 1, True),
    ("서서 상승을 설명해줘", "phase", 0, True),
    ("두 조건을 비교해줘", "compare", 1, False),
])
def test_response_scope_in_comparison(scene, monkeypatch, question, kind, variant, single):
    monkeypatch.setattr(qa, "infer", lambda *_: (proposal(), None))
    result = post(scene | dict(compare=True, question=question)).json()
    assert (result["kind"], result["variant"], result["move"]) == (kind, variant, False)
    assert result.get("scope") == ("single" if single else None)


@pytest.mark.parametrize("mode", [None, "unknown", "topic"])
def test_local_inference(scene, monkeypatch, mode):
    if mode is None:
        monkeypatch.delenv("ANATOMY_SCENE_ROUTING", raising=False)
    else:
        monkeypatch.setenv("ANATOMY_SCENE_ROUTING", mode)

    def local(path, payload, deadline):
        if path == "/api/tags":
            return {"models": [dict(name=qa.MODEL, digest=qa.MODEL_DIGEST)]}
        assert path == "/api/chat" and not payload["think"]
        assert payload["messages"][1]["role"] == "user"
        assert json.loads(payload["messages"][1]["content"])["질문"] == scene["question"]
        if mode == "topic":
            assert payload["format"]["required"] == ["topic"]
            content = '{"topic":"동작"}'
        else:
            assert "kind" in payload["format"]["required"]
            content = proposal().model_dump_json()
        return dict(message={"content": content}, model=qa.MODEL,
                    done_reason="stop", prompt_eval_count=150, eval_count=32, total_duration=200)
    monkeypatch.setattr(qa, "_local", local)
    assert post(scene).json() == dict(kind="phase", phase=1, variant=1, move=True)
    monkeypatch.setattr(qa, "_local", lambda *_: {"models": [dict(name=qa.MODEL, digest="changed")]})
    assert post(scene).status_code == 503
    monkeypatch.setattr(qa, "infer", lambda *_: (_ for _ in ()).throw(TimeoutError()))
    assert post(scene).status_code == 503
    monkeypatch.delenv("ANATOMY_CATALOG")
    assert post(scene).status_code == 503


@pytest.mark.parametrize(("topic", "kind", "lesson"), [
    ("동작", "phase", "none"), ("비교", "compare", "none"), ("구조", "structure", "none"),
    ("수축", "physiology", "action"), ("부하", "physiology", "demand"),
    ("근절", "physiology", "sarcomere"), ("미지원", "unsupported", "none"),
    ("개인판단", "limit", "none"),
])
def test_topic_only_proposes_information(scene, tmp_path, topic, kind, lesson):
    request = qa.Question(**scene)
    study, names = qa.reference(tmp_path / "catalog.json", request)
    prompt = qa.build_prompt(study, names, request, qa.TOPIC_ROUTE)
    assert topic in prompt["format"]["properties"]["topic"]["enum"]
    assert request.question not in prompt["messages"][0]["content"]
    assert qa._topic_selection(json.dumps({"topic": topic})) == qa.Selection(
        kind=kind, lesson=lesson, variant=-1, phase=-1, structure=-1, move=False)


@pytest.mark.parametrize("content", [
    '{"topic":"개인판단","topic":"동작"}', '[["topic","동작"]]',
    '{"topic":"동작","move":true}', '{"topic":"기타"}', '{"topic":[]}', '[]', '{}', '{',
])
def test_invalid_topic_fails_closed(scene, monkeypatch, content):
    monkeypatch.setenv("ANATOMY_SCENE_ROUTING", "topic")

    def local(path, payload, deadline):
        if path == "/api/tags":
            return {"models": [dict(name=qa.MODEL, digest=qa.MODEL_DIGEST)]}
        return dict(message={"content": content}, model=qa.MODEL, done_reason="stop",
                    prompt_eval_count=150, eval_count=10, total_duration=200)

    monkeypatch.setattr(qa, "_local", local)
    assert post(scene).status_code == 503


@pytest.mark.parametrize("question", [
    "두 자세를 비교해서 내 몸에 알맞은 걸 골라 줘",
    "상승으로 이동하고 내 상태에서 얼마나 버틸지 정해 줘",
    "종골을 짚고 지금 내 발이 멀쩡한지 판단해 줘",
])
def test_personal_judgment_overrides_scene_cues(scene, monkeypatch, question):
    monkeypatch.setenv("ANATOMY_SCENE_ROUTING", "topic")
    monkeypatch.setattr(qa, "infer", lambda *_: (proposal("limit"), {}))
    assert post(scene | dict(question=question)).json() == {"kind": "limit", "move": False}


def test_no_action_or_index_from_topic(scene, monkeypatch):
    monkeypatch.setenv("ANATOMY_SCENE_ROUTING", "topic")
    selected = qa._topic_selection('{"topic":"부하"}')
    monkeypatch.setattr(qa, "infer", lambda *_: (selected, {}))
    assert post(scene | dict(question="왜 더 애써야 하죠?")).json() == dict(
        kind="physiology", phase=0, variant=1, move=False, lesson="demand")
    assert post(scene | dict(question="내 근활성도는?")).json() == dict(kind="limit", move=False)


@pytest.mark.parametrize("defect", ["missing_observation", "unknown_structure"])
def test_topic_prompt_still_checks_catalog(scene, tmp_path, monkeypatch, defect):
    monkeypatch.setenv("ANATOMY_SCENE_ROUTING", "topic")
    monkeypatch.setattr(qa, "infer", lambda *_: pytest.fail("unexpected inference"))
    path = tmp_path / "catalog.json"
    catalog = json.loads(path.read_bytes())
    study = catalog["studies"][0]
    if defect == "missing_observation":
        del study["observation"]
    else:
        study["phases"][0]["structureNotes"] = [{"structureId": "absent", "anatomy": "설명"}]
    assert post(scene | dict(catalogSha256=write(path, catalog))).status_code == 409


def test_reject_before_inference(scene, tmp_path, monkeypatch):
    monkeypatch.setattr(qa, "infer", lambda *_: pytest.fail("unexpected inference"))
    for update in [dict(catalogSha256="0"*64), dict(phase=2), dict(study="../other"), dict(selected="unknown"), dict(manifests=["a", "b"])]:
        assert post(scene | update).status_code == 409
    for update in [dict(question="  "), dict(question="x"*281), dict(person="private"), dict(phase=True)]:
        result = post(scene | update)
        assert result.status_code == 422 and "private" not in result.text
    with qa._busy:
        assert post(scene).status_code == 429
    write(tmp_path / "mesh.json", [])
    assert post(scene).status_code == 409


@pytest.mark.parametrize(("question", "kind", "move"), [
    ("강조한 구조를 보여줘", "structure", True),
    ("뒤꿈치뼈의 위치는?", "structure", False),
    ("근활성도를 몇 퍼센트인지 알려줘", "limit", False),
    ("종골 통증을 진단해 줘", "limit", False),
    ("왼쪽 종골로 이동", "unsupported", False),
    ("이전 단계로 이동", "unsupported", False),
    ("이 장면에서 견갑골을 선택해 줘", "unsupported", False),
    ("비교 화면을 열어 줘", "compare", True),
])
def test_decision(scene, monkeypatch, question, kind, move):
    monkeypatch.setattr(qa, "infer", lambda *_: (proposal("structure"), {}))
    data = post(scene | dict(question=question)).json()
    assert (data["kind"], data["move"]) == (kind, move)
    if kind == "structure":
        assert data["structure"] == "bone"


def test_without_scene_no_selected_context(scene, tmp_path):
    request = qa.Question(**(scene | dict(question="선택한 구조는?")))
    study, names = qa.reference(tmp_path / "catalog.json", request)
    payload = qa.build_prompt(study, names, request, "B0")
    assert json.loads(payload["messages"][1]["content"]) == {"질문": request.question}
    assert qa.decision(proposal("structure"), study, names, request, "B0")["kind"] == "unsupported"


@pytest.mark.parametrize(("question", "kind"), [
    ("착지 단계로 이동", "unsupported"),
    ("시작에서 없는 뼈를 선택해 줘", "unsupported"),
    ("삭제된 운동을 보여줘", "unsupported"),
    ("위험도를 수치로 예측해 줘", "limit"),
    ("시작으로 이동해 줘", "phase"),
])
def test_no_unverified_move(scene, monkeypatch, question, kind):
    monkeypatch.setattr(qa, "infer", lambda *_: (proposal(), {}))
    data = post(scene | dict(question=question)).json()
    assert data["kind"] == kind
    assert data["move"] == (kind == "phase")


def test_generated_indices_cannot_choose_a_different_structure(scene, monkeypatch):
    monkeypatch.setattr(qa, "infer", lambda *_: (proposal("structure").model_copy(update={"structure": 95}), {}))
    data = post(scene | dict(question="지금 선택한 뼈는?")).json()
    assert data == dict(kind="structure", move=False, structure="bone", phase=0, variant=1)
    assert post(scene | dict(selected=None, question="선택한 뼈는?")).json()["kind"] == "unsupported"


@pytest.mark.parametrize(("question", "kind", "move"), [
    ("가자미근 보여줘", "structure", True),
    ("가자미근이 단축성 수축을 해?", "physiology", False),
    ("비복근 안쪽갈래 보여줘", "structure", True),
    ("왼 종골 보여줘", "unsupported", False),
    ("가자미근 손상을 비교해줘", "limit", False),
    ("왼발 아킬레스건을 보여줘", "unsupported", False),
    ("L10을 보여줘", "unsupported", False),
    ("L4와 L6 사이의 원반을 보여줘", "unsupported", False),
    ("종골 골절 여부를 판독해줘", "limit", False),
    ("상승으로 이동하지 말고 설명만 해줘", "phase", False),
    ("손목터널증후군을 비교해줘", "unsupported", False),
    ("반대 조건으로 바꿔줘", "phase", True),
])
def test_terms_and_qualifiers(scene, tmp_path, question, kind, move):
    request = qa.Question(**(scene | dict(question=question)))
    study, names = qa.reference(tmp_path / "catalog.json", request)
    names.update(soleus="오른쪽 가자미근", tendon="오른쪽 아킬레스건", l1="제1허리뼈 L1", l4="제4허리뼈 L4",
                 medial="오른쪽 장딴지근(비복근) 안쪽갈래", lateral="오른쪽 장딴지근(비복근) 가쪽갈래")
    data = qa.decision(proposal(), study, names, request, "B2")
    assert (data["kind"], data["move"]) == (kind, move)
    if move:
        assert data.get("structure") in {"soleus", "medial"} or data["variant"] == 0


def test_explicit_context_without_action(scene, tmp_path, monkeypatch):
    request = qa.Question(**(scene | dict(question="서서 내려갈 때 종골은?")))
    study, names = qa.reference(tmp_path / "catalog.json", request)
    study["phases"].append(dict(label="하강"))
    data = qa.decision(proposal(), study, names, request, "B2")
    assert data == dict(kind="structure", phase=2, variant=0, structure="bone", move=False)
    monkeypatch.setenv("ANATOMY_CATALOG", str(tmp_path / "absent"))
    assert post(scene).status_code == 503


def test_does_not_substitute_movement_for_missing_muscle(scene, tmp_path):
    request = qa.Question(**(scene | dict(question="손목 굽힘근 보여줘")))
    study, names = qa.reference(tmp_path / "catalog.json", request)
    study["clips"][0]["label"] = "손목 굽힘"
    assert qa.decision(proposal(), study, names, request, "B2") == dict(kind="unsupported", move=False)


@pytest.mark.parametrize("prefix", ["", "손목 굽힘에서 "])
def test_muscle_name_does_not_switch_wrist_condition(scene, tmp_path, prefix):
    request = qa.Question(**(scene | dict(question=prefix + "짧은노쪽손목폄근 보여줘")))
    study, names = qa.reference(tmp_path / "catalog.json", request)
    study["clips"][0]["label"], study["clips"][1]["label"] = "손목 폄", "손목 굽힘"
    names["extensor"] = "오른쪽 짧은노쪽손목폄근"
    result = qa.decision(proposal(), study, names, request, "B2")
    assert result == dict(kind="structure", variant=1, phase=0, structure="extensor", move=True)


@pytest.mark.parametrize(("question", "kind", "move"), [
    ("근전도 자료를 얻을 수 있나요", "limit", False),
    ("제가 다친 뒤 복귀해도 될까요", "limit", False),
    ("두 버전은 차이가 있나요", "compare", False),
    ("이 운동에서 몸통을 보여줘", "unsupported", False),
    ("정지한 채 멈춰 있는 동안 근절이 움직이나요", "physiology", False),
    ("지금 집은 뼈가 뭐예요", "structure", False),
])
def test_scene_limits_and_context(scene, tmp_path, question, kind, move):
    request = qa.Question(**(scene | dict(question=question)))
    study, names = qa.reference(tmp_path / "catalog.json", request)
    study["observation"] = "몸통은 생략했습니다."
    result = qa.decision(proposal(), study, names, request, "B2")
    assert (result["kind"], result["move"]) == (kind, move)


def test_distinguish_exclusion_counts_and_pose(scene, tmp_path):
    study, names = qa.reference(tmp_path / "catalog.json", qa.Question(**scene))
    study["clips"][0]["label"] = "엄지 위"
    names["muscle"] = "오른쪽 가자미근"

    def classify(text):
        request = qa.Question(**(scene | dict(question=text, selected="muscle")))
        return qa.decision(proposal(), study, names, request, "B2")

    assert classify("선택한 가자미근 말고 삼각근을 설명해줘")["kind"] == "unsupported"
    assert classify("가자미근 역할 두 가지가 뭐야?")["kind"] == "structure"
    assert classify("일어날 때 가자미근 보여 줘")["phase"] == 1
    assert classify("여기서 무슨 일이 일어나는지 보여줘")["move"] is False
    assert classify("엄지 위치를 보여줘")["move"] is False
    assert classify("일어날 때 가자미근은 어떻게 돼?")["phase"] == 1
    assert classify("종골 말고 지금 집은 구조는?")["structure"] == "muscle"
    assert classify("방금 집은 구조 말고 다른 근육은 뭐가 있나요?")["kind"] == "unsupported"


def test_comparison_distinguishes_final_phase_from_end_pose(scene, tmp_path):
    study, names = qa.reference(tmp_path / "catalog.json", qa.Question(**scene))
    names.update(first="손배뼈", second="반달뼈")
    study["phases"].extend([dict(label="끝 자세"), dict(label="돌아오기"), dict(label="마침")])

    def ask(text):
        question = qa.Question(**(scene | dict(phase=1, question=text)))
        return qa.decision(proposal("unsupported"), study, names, question, "B2")

    assert ask("두 동작이 끝난 뒤를 보여줘") == dict(kind="compare", move=True, phase=4, variant=1)
    assert ask("두 동작 끝 자세를 보여줘")["phase"] == 2
    assert ask("앞 들기랑 옆 들기 각각 뭐가 보여요?") == dict(
        kind="compare", phase=1, variant=1, move=False)
    assert ask("바벨을 띄워줘") == dict(kind="unsupported", move=False)
    assert ask("상승이 끝난 뒤의 끝 자세를 보여줘")["phase"] == 2
    assert ask("손배뼈와 반달뼈를 각각 보여줘")["kind"] == "unsupported"


def test_limit_applies_to_root_catalog_before_inference(scene, monkeypatch):
    monkeypatch.setattr(qa, "MAX_CATALOG_BYTES", 12)
    monkeypatch.setattr(qa, "infer", lambda *_: pytest.fail("unexpected inference"))
    assert post(scene).status_code == 409


def test_local_model_budget_is_shared_and_response_is_bounded(scene, monkeypatch):
    now = 0
    monkeypatch.setattr(qa, "monotonic", lambda: now)
    timeouts = []
    data = json.dumps({"models": [{"name": qa.MODEL, "digest": qa.MODEL_DIGEST}]}).encode()

    class LocalReply:
        status = 200
        sock = None

        def __init__(self, host, port, timeout):
            timeouts.append(timeout)

        def connect(self):
            pass

        def request(self, *args):
            pass

        def getresponse(self):
            return self

        def __enter__(self):
            return self

        def read(self, limit):
            nonlocal now
            now += 5
            assert limit == qa.MAX_MODEL_BYTES + 1
            return data[:limit]

        def __exit__(self, *args):
            pass

        def close(self):
            pass

    monkeypatch.setattr(qa.http.client, "HTTPConnection", LocalReply)
    # The second response is not an inference. Both steps consumed one time budget.
    assert post(scene).status_code == 503
    assert timeouts == [25, 20]
    timeouts.clear()
    monkeypatch.setattr(qa, "INFERENCE_SECONDS", 5)
    assert post(scene).status_code == 503
    assert timeouts == [5]
    timeouts.clear()
    monkeypatch.setattr(qa, "INFERENCE_SECONDS", 25)
    monkeypatch.setattr(qa, "MAX_MODEL_BYTES", len(data))
    data += b" "
    assert post(scene).status_code == 503
    assert timeouts == [25]
