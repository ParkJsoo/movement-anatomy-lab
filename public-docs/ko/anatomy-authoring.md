# 전신 운동과 해부학 클립 제작

[English](../en/anatomy-authoring.md) · [Movement Anatomy Lab](../../README.md)

전신 운동은 웹 앱이 재생 시점마다 자세를 계산합니다. 아래 [전신 운동 추가](#전신-3d-운동-추가)부터 시작하세요. 오른쪽 하지 모형을 Blender에서 편집하려면 [저작본 준비](#시작)를, 미리 만든 클립을 연결하려면 [클립 형식](development.md#카탈로그와-클립)을 참고하세요.

## 전신 3D 운동 추가

1. [MotionDefinition](../../apps/web/src/anatomy/fullBody/types.ts)을 구현한 모듈을 만듭니다. 한 주기의 길이 `durationMs`, 초기 카메라 `initialFocus`, 화면 폭에 따른 구도 `widthRatio`, 조작법과 모형의 한계 `info`를 지정합니다. 대표 자세 `cue`는 생략할 수 있습니다.
2. `bind(meshes)`에서 장면별 상태를 한 번 준비합니다. `apply(phase)`는 0부터 1 사이의 어느 시점으로 이동해도 같은 자세를 재현해야 합니다. 0과 1은 동일한 자세입니다. [bindSurface](../../apps/web/src/anatomy/fullBody/bindSurface.ts)를 쓰면 뼈에 강체 변환을 적용하고, 근육의 정점마다 두 변환을 섞거나 모양을 바꿀 수 있습니다. 행렬은 같은 객체를 갱신합니다. 모형 내부 좌표와 고리 이동 거리는 m, 카메라와 장면 좌표는 mm 단위입니다.
3. 직접 조작하려면 `control`과 `anchor(view)`를 함께 제공합니다. 가로 또는 세로로 끈 거리와 방향키 입력을 재생 위치로 바꿉니다. 선택한 구조의 회전을 상쇄하려면 `orientation(mesh)`에서 기준 뼈의 현재 회전을 쿼터니언으로 반환합니다. 추가한 장면 자원은 `dispose()`에서 해제합니다.
4. [운동 목록](../../apps/web/src/anatomy/motions.ts)에 고유 ID, 이름, 관련 부위, 검색어와 로컬 모듈을 불러오는 `load`를 등록합니다. `/?motion=squat&structure=FJ3381`처럼 선택한 구조를 전달할 수 있습니다. 같은 ID의 비교 자료는 기존 판본과 링크를 유지합니다. 제한 데모는 전신 운동을 포함하지 않습니다.

저장소 루트에서 `npm --prefix apps/web test -- fullBody`를 실행합니다. 등록별 검사는 모델 좌표와 반복 경계, 조작 범위를 확인합니다. 운동별 관절 연결, 지지면, 근육 변형은 따로 검사하고 실제 속도와 근접 시점에서도 확인하세요.

### 운동별 구현 예시

[스쿼트](../../apps/web/src/anatomy/fullBody/squat.ts)와 [데드리프트](../../apps/web/src/anatomy/fullBody/deadlift.ts)는 재생기와 [양발 지지 리그](../../apps/web/src/anatomy/fullBody/standingRig.ts)를 공유합니다. 발 간격, 팔 정렬과 관절 경로는 [스쿼트 리그](../../apps/web/src/anatomy/squatRig.ts)와 [데드리프트 리그](../../apps/web/src/anatomy/fullBody/deadliftRig.ts)에서 정합니다. 데드리프트는 처음에 손가락을 봉에 맞추고 매 프레임 양손과 바벨에 같은 높이를 적용합니다. 별도 카탈로그의 클립은 장면에 포함할 구조별 움직임을 미리 제작합니다.

[벤치프레스](../../apps/web/src/anatomy/fullBody/benchPress.ts)는 같은 재생기, 다리 리그와 데드리프트의 손가락 정렬·바벨·높이 조작을 사용합니다. 누운 자세는 `placement`에 장면 원점(mm)과 회전 쿼터니언을 지정합니다. 관절·근육 변형과 `anchor`는 모형 좌표를 유지하고, 기구는 장면 좌표로 배치합니다. `followDirection(mesh)`은 구조를 처음 따라갈 때 모형에서 카메라를 향하는 방향을 정합니다. 기구가 근접 시야를 가리면 `hideEquipmentOnFollow`로 기구와 고리를 함께 숨길 수 있습니다.

[철봉 동작](../../apps/web/src/anatomy/fullBody/hanging.ts)은 양손 중점을 고정하고 매 프레임 `placement.origin`을 갱신합니다. `addSurfaces`에서 해당 운동에만 쓰는 표면을 추가하면 지도와 함께 선택·추적·해제됩니다. 기본 지도 파일은 그대로 유지합니다.

[행잉 레이즈](../../apps/web/src/anatomy/fullBody/hangingRaise.ts)는 손과 팔을 한 번 배치하고 공통 하체 변형 함수 `bindLegs`로 다리를 움직입니다. 봉을 축으로 기울 때는 `placement.rotation`과 `placement.origin`을 함께 갱신하세요. 단독 보기에는 부위의 로컬 방향을 반환하면 재생기가 몸통 회전을 합성합니다.

## 풀업과 벤치프레스의 근육 두께 자동 보정

Node.js 22.12 이상에서 `npm --prefix apps/web ci`로 의존성을 설치하고 저장소 루트에서 실행합니다.

```sh
node apps/web/autofit.mjs
```

실행할 때마다 새 `.local/autofit-*` 폴더에 두 운동의 검수 자료를 만듭니다. 기존 앱과 모델은 그대로 유지합니다. WebGL 2와 gzip 압축 해제를 지원하는 브라우저에서 `index.html`을 직접 여세요.

1. 운동을 고르고 **두께 보정 때 생긴 경고**에서 근육과 백분율을 선택하세요. 진행도 100%는 풀업 최고점 또는 벤치프레스에서 봉이 가슴에 가장 가까운 자세입니다.
2. **기존**, **두께만**, **경고 보정**, **구간 보정 전**, **최종 후보**를 번갈아 누르세요. 노란 점은 가려진 위치도 표시합니다. 교차가 사라지면 해당 점도 사라집니다. **전체 검토 대상**에서 기존에 있던 문제도 확인할 수 있습니다.
3. **관통 보정 적용**에서 근육 쌍을 고르고 **경고 보정**과 **최종 후보**를 비교하세요. **관통 확대**는 노란 점과 가장 가까운 상대 표면을 잇는 선을 확대합니다. **경고 보정 최대**과 **최종 최대 관통으로**는 각 후보에서 가장 깊게 겹친 자세로 이동합니다. **관통 추정**은 보정하지 않은 쌍도 경고 보정 후 최대 깊이순으로 보여 줍니다.
4. **전 구간 보정**에서는 **구간 보정 전**과 **최종 후보**를 비교합니다. 그래프를 누르거나 슬라이더를 움직여 513개 자세를 살펴보세요. 파선은 보정 전, 실선은 최종 관통 깊이 추정치입니다. 두 최댓값은 서로 다른 자세에서 나타날 수 있습니다. 적용할 조정이 없는 운동에서는 이 필터가 표시되지 않습니다.

[공통 중심선](../../apps/web/src/anatomy/fullBody/armProfiles.ts)을 쓰는 21개 부위에서 9개 자세의 좌우 평균 부피 오차를 줄이는 반경을 구하고 2차식으로 근사합니다. 광배근과 큰원근은 보정하지 않습니다. 기존 73개 자세와 각 구간 중간값을 합친 145개 자세에서 다음 검사를 수행합니다.

- 같은 쪽 주변 근육과 지정 뼈 7종의 표면 횡단, 인접하지 않은 면의 자기 교차, [표지](../../apps/web/src/authoring/links.ts) 간격 3 mm 이상, 모서리 길이 2배 이상, 면적 감소 80% 이상, 부피 오차 5% 이상을 표시합니다. 간격은 고정한 정점 쌍의 거리입니다. 큰가슴근 배부분의 몸통 쪽과 자쪽손목굽힘근 자갈래의 손목 쪽은 양측 표지가 없어 `unavailable`에 기록합니다.
- [보정 도구](../../apps/web/src/authoring/resolve.ts)는 두께 조절로 새로 생긴 변형 경고에 맞춰 반경 변화를 줄입니다. 새 교차가 있는 부위는 위팔뼈를 기준으로 한 방향으로 최대 2 mm까지 국소 이동을 시험합니다. 표지 반경 2 mm는 이 이동에서 제외합니다. 교차 자세 수와 해당 구조 쌍의 교차 및 이동한 근육의 자기 교차 면 쌍 수 합계가 모두 줄어드는 후보만 선택합니다. 전체를 다시 검사하고 새 경고가 남으면 관련 부위 양쪽의 기존 계수로 복귀해 재검사합니다.
- [관통 보정](../../apps/web/src/authoring/balance.ts)은 이 단계의 후보에서 횡단한 근육·뼈 쌍을 양방향으로 검사합니다. 닫힌 상대 표면을 지나는 광선의 교차 횟수가 홀수인 내부 정점에서 가장 가까운 상대 삼각형까지의 거리 중 최댓값을 씁니다. 표면이 접히면 안팎 판정이 달라질 수 있습니다. 내부 정점 없이 면만 교차하면 깊이를 표시하지 않습니다.
- 공통 근육끼리 1 mm 이상 겹치면 교차 면 쌍이 늘어난 부위를 우선해 한 근육당 한 쌍을 고릅니다. 최대 관통 자세 근처에서 가용 이동량에 따라 한쪽 또는 양쪽을 조정합니다. 추가 이동은 한쪽 최대 1 mm, 이전 보정과 합쳐 최대 2 mm입니다. 해당 자세에서 0.05 mm 이상 개선되고 깊이 합계가 줄어야 채택합니다. 주변을 포함해 새 경고, 측정점 소실을 동반한 잔여 교차, 자세별 깊이 증가가 0.05 mm를 넘는 경우, 구조 쌍별 깊이 합계가 0.001 mm를 초과해 증가하거나 교차 면 쌍 합계가 늘어난 경우를 제외합니다. 첫 실패 시 이동량을 ¼로 줄이고, 탈락한 쌍을 빼고 남은 조합을 다시 검사합니다. 이 값들은 제작용 기준입니다.
- [전 구간 보정](../../apps/web/src/authoring/sequence.ts)은 145개 자세에서 공통 근육끼리 최대 관통이 1 mm 이상인 쌍 중 좌우 각각 가장 깊은 한 쌍을 고릅니다. 높은 값이 이어지는 구간에서 상대 삼각형의 꼭짓점 주변을 이동하고, 가장 깊은 자세 부근에서는 작은 이동도 시험합니다. 145개와 513개 자세에서 모두 최대 관통이 0.05 mm 이상 줄고 깊이 합계도 줄어야 합니다. 앞 단계와 합친 근육별 이동 한도는 2 mm입니다. 주변 구조는 145개 자세와 추가 64개 자세 중 이동이 적용되는 곳에서 다시 검사합니다. 한쪽당 최대 세 번 조정하며 매번 최대 구간을 다시 찾습니다.
- 신규 경고는 같은 자세와 구조에서 기존 값이 기준 미만이고 후보가 기준 이상인 건입니다. 이미 기준 이상이던 교차의 면 쌍 수가 늘어도 신규로 세지 않습니다. 접선·공면 접촉과 완전한 포함은 검출하지 않으며, 자세 사이의 교차와 해부학적 정확성을 보장하지 않습니다. 별도 64개 자세에서 한쪽이라도 최종 메시 부피 오차가 5% 이상이면 실패 상태로 종료합니다.

`pull-up.json`과 `bench-press.json`의 `current`·`rawRadii`·`radii`는 기존·두께만·최종 계수(시작·최대·중간 순)입니다. 최종 형상은 `radii`에 `patches`를 함께 적용합니다. `traces`에는 `depths` 순으로 `before`·`raw`·`local`·`balanced`·`after` 값과 해당하는 모형 좌표 `pointMm`·면 번호 `faces`를 기록합니다. 두께만 보정했을 때와 최종 후보의 신규 경고는 각각 `rawStats.newFlags`와 `stats.newFlags`에 있습니다. `initialGrid`는 초기 두께 검사에 썼던 64개 자세이며 이번 보정에 포함됩니다. `initialGridPeak`는 이때의 최대 오차입니다. 경고 보정 후 `localPatches`, 구간 보정 전 `balancedPatches`, 최종 `patches`에 대응하는 `local`, `balanced`, `after`에는 측정된 경우 `pen.mm`, 내부 정점과 최근접점 좌표가 있습니다. `pairs`와 `rejected`는 각각 채택한 쌍과 제외한 쌍입니다. 전 구간 보정의 적용 내역은 `steps`, 513개 자세의 전후 비교는 `fineGrid` 순서의 `curves`, 주변 구조 추가 검사 지점은 `neighbourGrid`에 있습니다. 별도 부피 검증 결과는 `validation`에서 확인하세요.

## Blender에서 여러 운동의 근육을 함께 편집하기

[공통 제작 도구](../../apps/web/author-muscles.mjs)는 풀업과 견갑 풀업의 양쪽 넓은등근(광배근)과 큰원근을 한 장면에서 편집합니다. 몸통을 고정하고 어깨뼈·위팔뼈·빗장뼈와 갈비뼈를 기준으로 표시합니다. 운동별로 같은 메시와 변형 형태를 서로 다른 가중치로 재생합니다. 기본 앱과 공개 카탈로그는 그대로 유지됩니다.

저장소 루트에서 Node.js 22.12 이상, `npm --prefix apps/web ci`로 설치한 의존성, Blender 4.5 LTS를 사용합니다. 실행 파일은 `blender` 또는 환경 변수 `BLENDER_BIN`에 지정한 경로입니다. 직접 제작한 신뢰할 수 있는 원본과 매번 새 출력 폴더를 사용하세요.

```sh
node apps/web/author-muscles.mjs build .local/shoulder-v1
node apps/web/author-muscles.mjs export .local/shoulder-check .local/edited.blend
node apps/web/author-muscles.mjs build .local/shoulder-v2 .local/edited.blend
```

1. 첫 명령으로 만든 `.local/shoulder-v1/source.blend`를 엽니다. 30 fps에서 풀업은 1–127(최고점 64), 견갑 풀업은 128–218(최고점 173)입니다.
2. 근육을 선택하고 데이터 속성 → 셰이프 키에서 `Edit.All`(전체), `Edit.Hang`(매달림), `Edit.Mid`(양방향 중간), `Edit.Top`(최고점) 중 하나를 고릅니다. 상승 진행률을 t로 두면 각 변위의 가중치는 1, 1−t, 4t(1−t), t입니다. 편집 모드에서 정점을 이동하세요. 광배근의 Trunk(몸통)·Fold(겨드랑이 접힘)·Arm(위팔 쪽 근복)·Tendon(힘줄) 그룹으로 영역을 고르세요. 마지막 단면의 32개 정점은 각 위팔뼈의 앞안쪽 표면에 비스듬히 투영한 Anchor 그룹입니다. 뼈를 따라 움직이는 이 점들은 유지하고 앞쪽 단면에서 변형을 조절하세요. 이전 파일은 보관하고 새 원본을 생성하세요. 정점 수가 2,208개로 같아도 겨드랑이와 힘줄의 기본 좌표가 바뀌면 기존 파일의 편집을 그대로 불러올 수 없습니다. 새 큰원근은 한쪽에 정점이 1,032개입니다. 어깨뼈와 위팔뼈의 Anchor 그룹은 각각 24개 지점에 단면과 끝면 정점이 겹쳐 48개씩입니다. 두 그룹은 그대로 두고 그 사이를 편집하세요. 이전 큰원근과는 정점 구성이 다릅니다.
3. 정점 순서·면·기준 뼈·Basis·Motion·키 설정과 곡선을 유지하세요. 셰이프 키 고정을 끄고 오브젝트 모드에서 `.local/edited.blend`로 다른 이름으로 저장한 뒤 두 번째 명령을 실행합니다.
4. 세 번째 명령은 운동 경로가 바뀌어도 구조와 기본 메시가 동일하면 네 Edit 키의 변위만 새 원본으로 옮깁니다. 다른 설정은 옮기지 않습니다. 같은 구조를 쓰는 운동을 추가할 때는 도구의 `exercises`에 모듈과 ID를 등록하고 주기·최고점·진행률과 표지를 다시 검사하세요. 현재는 한 주기의 중간이 최고점인 철봉 동작을 지원합니다.

각 명령은 `muscles.glb`와 `report.json`을 만듭니다. GLB를 Three.js로 다시 읽어 30 fps의 모든 표본에서 근육 정점 재생 오차를 검사합니다(0.1 mm 미만). 기준 대비 표지 변화가 0.1 mm 초과이거나 시작·끝 차이가 0.02 mm 초과이면 출력을 중단합니다. 보고서의 `volumeRange`는 시작 대비 메시 부피 범위, `overlapPairs`는 다섯 자세에서 같은 쪽 뼈 또는 함께 내보낸 같은 쪽 근육과 겹치는 삼각형 쌍의 수입니다. 부착부 접촉과 관통을 구분하려면 해당 프레임을 직접 확인하세요. 광배근과 큰원근의 근사 모형이 포함된 [검수용 자료](anatomy-assets.md)입니다. 실제 부착면·힘줄·근력·해부학적 정확성은 별도 검증이 필요합니다.

## 시작

이 도구는 배포된 오른쪽 하지 34개 표면에 부착영역·관절 좌표계·접촉 근사면을 기록하고 Blender에서 편집하는 개발용 도구입니다. 운동 리그나 검수된 클립을 자동 생성하지 않습니다. 웹 뷰어의 운동 재생을 활성화하지 않으며 실행 엔진을 결정하지 않습니다.

저장소 루트에서 Python 3.11 이상과 별도로 설치한 Blender 4.5 LTS를 사용합니다. 아래 `blender`는 해당 실행 파일입니다. 의존성 설치는 [Python 설치 안내](anatomy-guide.md#python)를 참고하세요. 원본의 권리·구조·변환은 [해부 자산 안내](anatomy-assets.md)에 있습니다.

```sh
.venv/bin/python -m authoring init .local/authoring/draft.json
blender --background --factory-startup --disable-autoexec --python-exit-code 9 \
  --python authoring/blender_scene.py -- build \
  --project .local/authoring/draft.json --output .local/authoring/source.blend
```

`source.blend`를 Blender에서 열어 편집합니다. 기존 출력 파일은 덮어쓰지 않습니다. JSON 좌표는 mm·Z-up, Blender 좌표는 m·Z-up이며 회전 quaternion 순서는 WXYZ입니다. 초기 관절축·지면·접촉면·가중치는 미작성 상태입니다. 생성된 표시용 원점을 해부학적 위치로 사용하지 마세요.

## 편집 항목

| 항목 | 편집 방법 |
|---|---|
| 부착·관절 표면 영역 | `01_SOURCE_STRUCTURES`의 해당 구조에서 이름이 지정된 vertex group을 편집합니다. 가중치가 0.5보다 큰 정점만 membership으로 추출합니다. 이는 근육 리그 가중치가 아닙니다. |
| 영역 근거 | 대응하는 `region::<id>`의 Custom Properties에서 `state`, `author`, `evidence`, `method`를 기록합니다. 숨겨진 메타데이터 객체이며 위치는 의미가 없습니다. |
| 관절 좌표계 | `frame::<id>::parent/child`를 표시하고 각각의 구조에 대한 로컬 위치·방향을 편집한 뒤 `frame_defined`를 켭니다. `joint::<id>`에 운동 규칙과 근거를 기록합니다. |
| 근육–뼈·근육–건 연결 | `link::<id>`의 `preservationRule`에 경계 보존 규칙과 생략을 기록합니다. 각 연결의 두 영역을 따로 편집합니다. |
| 지면·접촉 | 독립적인 `GROUND_FRAME`과 `contact::heel/forefoot/toes` mesh를 저작합니다. 접촉면은 초기에는 비어 있습니다. `intervalRule`에 접촉·들림·미끄러짐 구간을 기록합니다. 뼈의 최저점을 피부 접촉점으로 간주하지 않습니다. |
| 실제 변형 | 원본 basis 정점과 topology를 유지하고 armature·shape key 등으로 저작합니다. 원본 교정이 필요하면 자산 버전과 영역 매핑을 별도로 갱신해야 합니다. |
| 단계·조건 | 6개 timeline marker와 fps·시작/종료 프레임을 편집합니다. 조건·생략·클립 근거는 `ANATOMY_DRAFT.json` text block에서 기록합니다. |

기본 접촉 record는 뒤꿈치, 제1 중족골, 엄지 근위지골에만 연결됩니다. 다섯 발가락 전체의 접촉을 대표하지 않습니다. 독립적으로 움직이는 다른 발가락·중족골에는 JSON `contacts`에 record를 추가한 뒤 `build`하세요. 기존 record를 복사하되 고유 `id`(영문 소문자로 시작하는 소문자·숫자·밑줄, 최대 40자)와 실제 원본 뼈 `structure`를 지정합니다. 예: `forefoot5` / `FJ3359`. 초기 points/triangles는 비우고 근거와 접촉면을 따로 저작합니다.

상태는 `unassigned`, `candidate`, `authored`, `blocked`, `stale`입니다. `authored`는 작성됐다는 뜻이며 검수 통과가 아닙니다. 검토 기록은 **추출된 외부 `draft.json`**의 별도 `reviews` 배열에서 현재 `contentHash`에 연결합니다. 이를 `.blend`의 text block에 다시 넣으면 파일 지문 자체가 바뀌므로 검토를 재사용할 수 없습니다. 수정으로 hash가 바뀌면 기존 기록은 stale로 보존합니다. 검토자의 AI/사람 구분과 작성자와의 독립성·범위·날짜·결과를 근거에 명시하세요.

관절 좌표계는 정적인 강체 변환만 지원합니다. scale/shear·애니메이션·constraint는 거부합니다. 접촉 annotation에는 modifier·shape key·애니메이션·constraint를 적용하지 않습니다. 동적 표면은 실제 해부 mesh의 리그에 작성합니다. 현재 계약은 정수 fps만 지원합니다.

## 저장과 검토 자료 추출

먼저 편집한 `.blend`를 저장하고 별도 background process로 실행합니다. 추출기는 디스크에 저장된 파일을 다시 읽습니다. 다른 편집 창의 미저장 변경은 포함하지 않습니다. 외부 linked library와 cache file을 사용하는 원본은 거부합니다.

```sh
blender --background --factory-startup --disable-autoexec \
  .local/authoring/source.blend --python-exit-code 9 \
  --python authoring/blender_scene.py -- capture --output .local/authoring/capture-01
.venv/bin/python -m authoring check .local/authoring/capture-01/draft.json
```

기존 추출본에 검토 기록을 추가했다면 다음 추출에 `--review-draft .local/authoring/capture-01/draft.json`을 지정하고 새로운 출력 경로를 사용하세요. 저장된 원본·annotation·추출된 6개 pose의 지문이 같을 때만 기록을 유지하며, 바뀌면 stale로 남깁니다. 이 경로는 검토 승인 여부를 판정하지 않습니다.

새 출력 디렉터리에 `draft.json`, `inspection.json`, `keyposes.json`을 만듭니다. 추출물은 원본 hash, 저장된 `.blend` hash, annotations, 6개 단계의 evaluated world-space 정점(mm)을 포함합니다. 원본 변형·topology 변경·잘못된 참조를 거부합니다. Blender 변환 오차 0.001mm 검사는 파일 교환 정밀도 검사이며 해부학적 허용오차가 아닙니다.

`check`는 미작성 annotation이 있으면 종료 코드 2를 반환합니다. 모든 annotation을 채워도 `releaseAllowed`는 항상 `false`입니다. 6개 pose 사이에 변화가 발견됐다는 값은 움직임의 정확성·연속성·접촉·부착 검증이 아닙니다. 전체 재생·스크럽·루프 경계, 근육/건의 변형, 내보내기 일치, 실제 PC·태블릿·휴대폰의 품질·조작·성능 검증은 별도로 필요합니다.

**실제 리그·애니메이션의 원본은 `.blend`입니다.** 추출 JSON으로 `build`를 다시 실행하면 annotation만 복원하며 리그·shape key를 복원하지 않습니다. 이전 rig 지문을 제거하고 관련 검토를 stale로 처리합니다. 원래 `.blend`를 보관하세요. 현재 도구는 실행 엔진용 완성 클립 내보내기를 제공하지 않습니다.

## 소프트웨어 검증

```sh
.venv/bin/python -m pytest tests/test_anatomy_authoring.py -q
BLENDER_BIN=/absolute/path/to/blender .venv/bin/python -m pytest tests/test_anatomy_authoring.py -q
```

첫 명령은 계약 검증을 수행하고 Blender 통합 시험은 건너뜁니다. 두 번째는 실제 Blender에서 편집·저장·추출·annotation 재구성과 원본 손상 거부를 검사합니다. 시험용 shape key는 교환 기능 확인용이며 운동 콘텐츠나 해부학 검수 결과가 아닙니다.

## 전신 지도와 운동 구조 연결

두 조건의 클립을 준비한 뒤 로컬 카탈로그에 선택 항목 `atlasIndex`를 추가할 수 있습니다. 원본과 같은 폴더에 새 이름으로 저장합니다.

```sh
python3 scripts/index-anatomy-catalog.py path/to/catalog.json path/to/indexed.json
```

클립의 `manifest`는 카탈로그 폴더 내부의 상대 파일 경로여야 합니다. 도구는 클립 파일 목록과 `mesh.json`의 SHA-256을 확인합니다. 각 조건의 `atlasIndex.manifestSha256`은 해당 클립 판본을 가리키며 `links`에는 지도 표면 ID별 운동 표면 ID를 기록합니다. 좌우·이름·구조 종류가 충돌하면 생성을 중단하고, 대응하는 지도 표면이 없는 구조는 건너뜁니다. 클립이나 지도가 변경되면 새 파일을 생성하세요. 이 색인은 표면의 포함 여부를 나타내며 근육 역할과 부착 정확성은 별도 검수가 필요합니다.

## 뼈 동작 파일 경량화

[변환 도구](../../scripts/pack-rigid-motion.py)는 기존 2판 Float32 클립에서 뼈의 첫 형상과 프레임별 회전·이동을 추출합니다. 근육·힘줄 등 나머지 좌표와 표면 인덱스, 단계별 그림은 그대로 복사합니다. 별도 저작 환경에서 Python 3.12, NumPy 2.5.5, SciPy 1.18.1로 확인했습니다. 아래 예시는 저장소 루트에서 실행합니다.

```sh
python3 scripts/pack-rigid-motion.py path/to/catalog.json path/to/packed.json
```

입력과 출력은 같은 폴더에 두고 영문자·숫자·밑줄·하이픈으로 구성한 이름에 `.json`을 붙입니다. 출력 파일과 `packed-clips/` 폴더는 새 이름이어야 합니다. 원본 목록과 파일을 유지하세요. 도구는 원본을 첫 번째 보관 판본으로 추가하며 기존 보관 목록은 최대 7개까지 허용합니다. 이전에 저장한 장면은 원래 판본으로 복원합니다. 새 단계 링크는 변환 후 다시 복사하세요.

도구는 목록이 지정한 파일의 SHA-256과 좌표 크기를 확인합니다. 어느 한 뼈라도 복원 후 정점 오차가 모형 기준 0.001 mm를 넘거나 클립 크기가 줄지 않으면 새 목록을 발행하지 않습니다. 오차 한도는 파일 변환용입니다. 실제 동작, 접합부·관통, 확대·선택과 저장본 복원은 따로 검수하세요. 손목·팔꿈치 직접 조작과 종아리 시작 자세 연결은 검토한 파일 지문에서만 활성화됩니다. 새로 생성한 판본의 지문이 다르면 별도 대조가 필요합니다.

## 저장 당시 판본 제공

이전 카탈로그와 그 카탈로그가 참조하는 클립 파일을 그대로 유지합니다. 현재 카탈로그 최상위의 선택 항목 `archives`는 최대 11개의 객체를 담는 배열입니다. 뼈 자료 변환기는 원본 카탈로그도 이 배열에 추가하므로 변환 전에는 최대 10개까지 보관할 수 있습니다. 각 객체의 `catalog`에는 같은 폴더 안의 파일명(예: `previous.json`), `sha256`에는 해당 JSON 파일 전체의 SHA-256을 소문자 16진수 64자리로 적습니다. 파일명은 영문자·숫자·밑줄·하이픈과 확장자 `.json`만 사용합니다. 파일명과 지문은 중복할 수 없습니다.

현재 판본과 일치하지 않는 저장 장면을 열 때만 배열 순서대로 확인합니다. 운동 ID, 두 클립 판본과 설명이 일치해야 하며 저장 장면과 실제 파일 검증도 통과해야 합니다. 보관 목록의 보관 목록은 따라가지 않습니다. 목록이 없거나 손상된 경우 원본 저장은 유지됩니다. 보관 장면에는 **저장 당시 판본**과 보관 목록 지문의 앞 8자리를 표시합니다.

## 스쿼트 큰볼기근 표면 보정

[보정 도구](../../scripts/fit-squat-surface.py)는 두 지정 판본의 오른쪽 큰볼기근을 다시 저작할 때 사용합니다. 입력 운동 자료는 기본 설치에서 제외됩니다. Python 3.12와 별도 제작 환경의 NumPy 2.5.5 및 SciPy 1.18.1에서 확인했습니다.

각 디렉터리에는 `motion-manifest.json`, `mesh.json`, `motion.bin`이 필요합니다. 도구가 목록과 파일의 SHA-256을 확인합니다. 지정한 판본에서만 정점과 삼각형 번호가 유효합니다. 출력 경로에 이미 파일이 있으면 중단합니다.

```sh
python3 scripts/fit-squat-surface.py shallow /path/to/shallow shallow.npy
python3 scripts/fit-squat-surface.py deep /path/to/deep deep.npy
```

출력은 원본 정점 순서의 모형 mm 좌표입니다. 각 파일은 121프레임 × 2,689정점 × XYZ의 Float32 배열입니다. 기존 뼈 근접 표지 32개와 시작·종료 좌표를 유지하며, 표면의 면적 변화와 방향별 늘어짐을 줄이고 닫힌 표면의 부피를 보정합니다. 하단에서 멈춘 구간에는 같은 보정량을 적용합니다.

이 표지는 부착 영역의 일부를 검토하는 기준입니다. 면적과 부피 제한은 모형 품질을 위한 설정이며 실제 근섬유 변형률이나 힘을 추정할 수 없습니다. 결과는 검토용 후보입니다. 교차·부착·무릎과 발의 움직임을 원본과 대조한 뒤 새 판본과 단계별 그림을 별도로 제작하세요. 기존 카탈로그와 저장 장면은 그대로 유지됩니다.

## 근육 표면과 힘줄 연결부 보정

[표면 보정 모듈](../../scripts/fit_motion_surfaces.py)은 NumPy와 SciPy를 사용하는 선택적 제작 도구입니다. 모형의 단위는 mm입니다. 정점은 N×3 배열, 면은 0부터 시작하는 삼각형 인덱스 배열입니다. 같은 판본의 부착 표지와 정점 순서를 사용하세요.

- `surface_offsets(rest, pose, faces, locked, clearance)`는 방향이 일관된 하나의 닫힌 표면에서 기준 자세 대비 부피 변화와 과도한 늘어짐·눌림을 줄이는 변위를 계산합니다. 각 정점에서 주변 구조까지 거리로 보정량을 조절합니다.
- `volume_offsets(rest, pose, faces, locked, clearance)`는 하나의 닫힌 근육 표면에서 부착 표지를 유지하며 실제 부피를 반복 계산합니다. 각 정점의 변위는 주변 여유 거리에서 0.08 mm를 뺀 양수 부분의 36%와 2.5 mm 중 작은 값으로 제한합니다. 같은 위치에 중복된 정점은 같은 궤적임을 확인한 뒤 묶어서 계산하세요.
- `tendon_offsets(muscle, faces, tendon, tendon_faces, markers, locked, rest=rest)`는 지정한 근육 끝 표지를 힘줄의 가까운 면으로 당기고 변위를 주변 정점에 분산합니다. 별도 힘줄과 고정 정점은 움직이지 않습니다.

세 함수는 한 자세의 변위 후보를 반환합니다. 적용 전후에 부착 표지와 간격을 비교하고, 보간 구간을 포함해 관통·표면 뒤집힘·반복 경계를 검사하세요. 충돌 방지나 생체역학적 정확성을 보장하지 않습니다. 원본과 구별되는 새 판본에만 결과를 저장하세요.

### 부착부 세분화와 신축 검사

- `refine_attachment_patch(track, faces, markers, radii)`에 프레임 수 × 정점 수 × 3 좌표 배열, 삼각형, 표지 정점 번호, 표지별 반경(mm)을 전달합니다. 각 모서리에서 한 주기 동안 같은 비율로 나눕니다. 인접한 면은 새 정점을 공유합니다. 반환값은 확장한 좌표 배열, 새 삼각형, 각 삼각형의 원래 면 번호입니다. 기존 정점 번호는 유지됩니다. 이 단계는 표면을 그대로 세분화합니다. 이후에 표지의 궤적을 조정하고 부착부 양쪽의 거리와 교차를 다시 확인하세요.
- `principal_stretches(rest, pose, faces)`는 대응하는 삼각형마다 시작 자세에 대한 최소·최대 길이 비율을 순서대로 반환합니다. 두 자세의 정점 대응과 면 목록이 같아야 합니다. 세분화한 면을 비교할 때는 원래 면 번호로 묶어 작은 면이 검사에서 빠지지 않게 하세요. 방향 반전은 별도로 확인해야 합니다.
