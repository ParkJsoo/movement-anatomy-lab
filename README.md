# 운동생리학 인터랙티브 랩

[English](README.en.md)

운동 시작과 중단에 따른 가상의 산소섭취 반응을 살펴보는 교육용 모형입니다. 계산 엔진은 Python에서 구간별 정확해를 사용하며 외부 API 키나 측정 데이터가 필요하지 않습니다.

## 실행

Python 3.11 이상이 필요합니다. 최초 의존성 설치에는 인터넷이 필요하고, 설치 후 계산은 로컬에서 실행됩니다.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m physiology fixtures/scenarios/baseline.json
.venv/bin/python -m pytest
```


## 화면과 API

웹 화면에는 Node.js 22.12 이상이 추가로 필요합니다. 저장소 루트에서 의존성을 설치하고 API와 웹을 각각 다른 터미널에서 실행합니다.

```sh
npm --prefix apps/web ci
# 터미널 1: 저장소 루트
.venv/bin/python -m uvicorn services.api.app:app --host 127.0.0.1 --port 8001
# 터미널 2: 저장소 루트
npm --prefix apps/web run dev
```

[로컬 화면](http://127.0.0.1:5173)을 엽니다. 두 서버가 실행되어 있으면 인터넷 없이 새 계산을 실행할 수 있습니다. 브라우저 단독 실행은 지원하지 않습니다. 포트가 이미 사용 중이면 해당 프로세스를 종료하지 말고 API에는 `--port`, 웹에는 `API_TARGET=http://127.0.0.1:8002 npm --prefix apps/web run dev -- --port 5174`처럼 다른 포트를 지정합니다.

- 기본 예제로 시작해 설명 단계와 선택 시점을 살펴봅니다. ‘직접 실험’으로 전환해도 같은 설정·시점·결과 ID를 유지합니다.
- 가상 파라미터·부하 전환을 편집하고 실행합니다. 두 번째 조건은 첫 조건을 복제하고 상승 τ만 60 s로 설정합니다.
- 목표선과 계산선, 시점별 값, 구간 지표와 전체 수치 표를 확인합니다. 범례는 색과 선 모양을 함께 사용합니다.
- 변경 후 미실행·취소·API 실패 시 이전 결과를 명시합니다. 초안과 이전 성공 결과를 보존하며 재실행할 수 있습니다.
- JSON 저장은 **마지막 성공 실행**의 정규화 입력·결과·버전을 저장합니다. 아직 실행하지 않은 초안은 저장 결과에 포함하지 않습니다. 새로고침하면 세션은 기본값으로 돌아갑니다.

`POST /v1/simulations`는 fixture와 같은 요청을 받습니다. 422는 필드별 입력 오류, 413은 65,536바이트 초과 요청입니다. 임의 코드 실행이나 외부 LLM 엔드포인트는 없습니다. 로컬 API 문서는 [API 계약](http://127.0.0.1:8001/api-docs), 상태 확인은 `/health`입니다.

```sh
curl -sS http://127.0.0.1:8001/v1/simulations \
  -H 'Content-Type: application/json' \
  --data-binary @fixtures/scenarios/baseline.json
npm --prefix apps/web test
npm --prefix apps/web run build
.venv/bin/python experiments/benchmark.py
```

브라우저 종단 검증은 위의 두 서버가 실행 중인 상태에서 수행합니다. 최초 Chromium 설치만 인터넷이 필요합니다.

```sh
cd apps/web
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npx playwright install chromium
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npm run test:e2e
```

Python 엔진은 `packages/physiology`, HTTP 어댑터는 `services/api`, React 화면은 `apps/web`에 있습니다. 화면은 계산식을 복제하지 않습니다. 웹 의존성은 `apps/web/package-lock.json`으로 고정합니다. 빌드는 정적 번들을 만들며 공개 배포나 서비스 운영 설정은 제공하지 않습니다.

## 모형과 입력

`vo2-lag-v1` / model version `1.0.0` / schema `1.0`.

- 시간: s, VO2: L/min, 가상 부하: 무차원 0–1. `units`는 필수입니다.
- 목표 `q=b+A×u`, 초기 상태 `y(0)=q(0)`.
- 일정한 목표 구간: `y(t+Δ)=q+(y(t)−q)×exp(−Δ/τ)`.
- 목표가 상태보다 높으면 `tau_on_s`, 낮으면 `tau_off_s`를 사용합니다. 이벤트 시점의 상태는 연속이며 목표는 새 구간 값입니다.
- 각 구간의 63.212%와 90% 이론적 도달시간은 각각 τ와 `ln(10)×τ`입니다. 실제 관찰 구간 내 도달 여부는 별도로 반환합니다. 변화가 없으면 지표는 `null`, 사유는 `NO_TRANSITION`입니다.

| 입력 | 지원 범위 |
|---|---|
| 기준값 / 증가량 (L/min) | 0.1–1 / 0–4 |
| 상승 / 하강 시간상수 (s) | 5–180 / 5–240 |
| 관찰 길이 / 샘플 간격 (s) | 30–900 / 0.1–5 |
| 이벤트 / 비교 조건 | 1–16 / 1–2 |

이벤트는 0초부터 엄격한 시간순이며 종료 시각 이하여야 합니다. 유한한 수만 허용하고, 문자열 숫자·불리언·알 수 없는 필드·누락된 단위·범위 밖 입력을 거부합니다. 범위를 조용히 보정하지 않습니다.

같은 부하가 연속되는 이벤트는 제거하고 정규화 내역을 반환합니다. 출력 시각은 **정규화된 이벤트**, 표준 격자, 종료 시각의 합집합입니다. 격자점이 이벤트에서 1e-9 s 이내이면 정확한 이벤트 시각을 우선합니다. 서로 다른 이벤트는 합치지 않습니다. 관찰 구간 내 도달 판정에도 1e-9 s 허용오차를 적용합니다. 조건당 최대 10,001점이며 현재 범위에서 가능한 최대는 이보다 작습니다.

입력과 모형 버전의 SHA256으로 결과 ID를 만듭니다. 요청 ID가 바뀌어도 정규화 입력이 같으면 계산 결과 ID는 같습니다. 결과에는 입력·단위·버전·출처·구간 지표가 포함됩니다. 결과 ID는 인증 수단이 아닙니다.

## 범위와 근거

기본 시나리오는 직접 만든 가상 값입니다. 가상 부하는 속도·와트·%VO2max가 아니며, 시간상수는 체력 점수가 아닙니다. Phase I, 시간 지연, slow component, 강도 영역 전환과 조직별 기전을 생략합니다. 폐 VO2와 근육 산소소비를 동일시하지 않습니다. 개인별 VO2max, 실제 체력, 에너지 비율, EPOC 또는 회복 완료를 추정하지 않습니다.

수학적 테스트는 식 구현만 검증합니다. 실제 생리 데이터 적합성·학습 효과·임상 효과·LLM 성능은 검증하지 않았습니다. 외부 LLM, 실측 데이터, 계정과 데이터베이스는 포함하지 않습니다.

- [McNulty & Robergs, 2017, VO2 Onset Kinetics](https://doi.org/10.3389/fphys.2017.00740): 지수 반응의 개념과 해석 한계 참고. CC BY, 원문 확인 2026-12-11.
- [On/off-transient kinetics, 2001, PMID 11410644](https://pubmed.ncbi.nlm.nih.gov/11410644/): 상승·하강 반응을 구분하는 배경. 서지·초록 수준 참고, 2026-12-11 직접 접근 제한, 전문 재사용 권리 미확인.

원문 그림·표·코드·실측 데이터는 배포하지 않습니다. 그래프와 예제는 자체 생성하며 기본값과 지원 범위는 교육용 소프트웨어 설계값입니다. 의존성의 정확한 버전은 `requirements.lock`에 기록합니다. 프로젝트 자체 코드의 별도 공개 라이선스는 아직 지정하지 않았습니다.
