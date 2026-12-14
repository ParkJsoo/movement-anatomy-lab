# Movement Anatomy Lab

[English](README.en.md) · [빠른 시작](#빠른-시작) · [해부학 사용 가이드](public-docs/ko/anatomy-guide.md) · [VO₂ 실험실](public-docs/ko/vo2.md)

운동을 설명할 때 전신 모형에서 근육을 찾고, 동작을 멈춰 뼈와 힘줄이 어떻게 이어지는지 살펴보는 3D 해부학 도구입니다.

**팔꿈치를 같은 각도로 유지한 채 선택한 근육을 바꾸면 무엇이 달라질까요?**

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="public-docs/media/elbow.png">
  <img src="public-docs/media/elbow.gif" alt="오른쪽 팔꿈치를 시작 자세에서 64도 더 굽힌 뒤 위팔두갈래근 긴갈래에서 위팔세갈래근 가쪽갈래로 선택을 바꾸고 다시 펴는 모습">
</picture>

시작 자세에서 오른쪽 팔꿈치를 64° 더 굽힌 뒤 멈춥니다. 위팔두갈래근 긴갈래에서 위팔세갈래근 가쪽갈래로 선택을 바꾸면 뼈는 그대로 있고 굵은 화살표가 굽힘에서 폄으로 바뀝니다. 청록색은 선택한 구조를, 화살표는 그 근육이 돕는 방향을 나타냅니다. [정지 화면](public-docs/media/elbow.png)

> **기본 설치**에는 전신 지도와 오른쪽 하지 상세 모형이 들어 있습니다. 두 GIF는 실제 앱에 별도 운동 자료를 연결해 촬영했습니다. 인터페이스는 한국어입니다. 시연용 카탈로그와 동작 파일은 저장소에 포함되지 않습니다.

## 전신에서 근육 찾기

| 전신 탐색 | 오른쪽 위팔두갈래근 긴갈래 |
| --- | --- |
| [![기본 설치에서 보이는 정면 전신과 구조 목록, 표시층 버튼](public-docs/media/atlas.png)](public-docs/media/atlas.png) | [![위팔 앞쪽에서 선택한 긴갈래를 청록색으로 표시한 확대 화면](public-docs/media/biceps.png)](public-docs/media/biceps.png) |

**구조 목록**에서 `오른쪽 위팔두갈래근 긴갈래`를 찾아 선택하세요. 위팔이 확대되면 모형을 돌려 어깨 쪽 연결을 따라가세요. **구조 자세히 보기**에서 **선택만 보기**를 누르면 긴갈래만 남습니다. 가리는 근육 너머를 보려면 그 근육을 선택한 후 **반투명**을 누르세요.

## 두 깊이의 스쿼트 비교하기

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="public-docs/media/squat.png">
  <img src="public-docs/media/squat.gif" alt="오른쪽 무릎뼈를 표시한 옆모습에서 얕은 스쿼트와 깊은 스쿼트가 같은 단계로 내려갔다 올라오는 모습">
</picture>

왼쪽은 얕은 스쿼트, 오른쪽은 깊은 스쿼트입니다. [최저점에서 멈춘 화면](public-docs/media/squat.png)에서 무릎뼈를 기준으로 허벅지의 기울기와 골반 높이를 비교해 보세요.

호환 자료를 연결했다면 **스쿼트**를 열고 **구조 찾기**에서 **오른쪽 무릎뼈**를 고르세요. **두 조건 비교**를 켜고 **옆**을 누른 다음 **단계 이동**에서 **최저점**을 선택하세요.

**장면 저장**을 누르면 같은 브라우저에서 프레임·선택 구조·시점·비교 조건을 다시 열 수 있습니다. 직접 조작한 관절 각도는 운동 즐겨찾기에 저장되지 않습니다.

## 빠른 시작

Node.js 22.12 이상과 npm이 필요합니다. 저장소 루트에서 실행하세요.

```sh
npm --prefix apps/web ci
npm --prefix apps/web run dev
```

[전신 탐색 열기](http://127.0.0.1:5173/anatomy) · [상세 지도 열기](http://127.0.0.1:5173/anatomy/atlas)

해부 구조 탐색은 Python API 없이 실행됩니다. 기본 주소 `/`는 [산소섭취 반응 실험실](public-docs/ko/vo2.md)이며 웹에서 계산하려면 API도 실행해야 합니다.

| 사용하려는 기능 | 필요한 자료 |
| --- | --- |
| 전신 회전·검색·표시층, 근육 깊이 비교, 부상 사례 | 기본 제공 전신 지도 376개 표면 |
| 종아리·발목 구조 분리, 뒤꿈치 들기 단계별 글과 생리 도식 | 기본 제공 오른쪽 하지 34개 표면 |
| 운동 재생·단계 비교·즐겨찾기 | [별도 운동 카탈로그와 클립](public-docs/ko/anatomy-guide.md#운동-카탈로그-연결) |
| 오른쪽 팔꿈치·손목 직접 조작, 손끝 목표와 부하 비교 | 각 기능이 지원하는 [팔꿈치](apps/web/src/anatomy/elbowPose.ts)·[손목](apps/web/src/anatomy/wristPose.ts) 클립 판본 |

운동 자료가 있다면 웹 서버를 시작할 때 `VITE_ANATOMY_STUDIES_URL`에 카탈로그 주소를 지정하세요. 시연에 사용한 카탈로그에는 14개 운동과 28개 조건이 있습니다.

## 3D 장면이 만들어지는 과정

```mermaid
flowchart LR
    A["전신 GLB · 하지 JSON"] --> B["React · TypeScript"]
    C["별도 운동 카탈로그"] --> D["클립 판본 · SHA-256 확인"]
    D --> B
    B --> E["Three.js 3D 화면"]
    B <--> F["브라우저 즐겨찾기"]
```

- **구조와 부착부** · [변환 도구](scripts/build-body-atlas.py)가 구조 ID와 이름을 전신 표면에 연결합니다. [Blender 제작 도구](public-docs/ko/anatomy-authoring.md)에서는 오른쪽 하지의 부착 영역·관절 좌표계·접촉면을 편집하고 자세별 표면을 추출합니다. 운동별 변형은 별도로 제작합니다.
- **관절과 근육** · [팔꿈치 모형](apps/web/src/anatomy/elbowPose.ts)은 관절축을 중심으로 아래팔과 손의 뼈를 회전시키고, 미리 만든 자세 사이의 근육 표면을 보간합니다. [재생기](apps/web/src/anatomy/motion.ts)는 두 클립의 단계 안에서 상대적인 진행 위치를 맞춥니다.
- **저장과 복원** · [장면 검증](apps/web/src/anatomy/motionScene.ts)에서 자산·운동·설명 판본과 선택 상태를 확인합니다. 일치하는 자료가 없으면 복원을 중단합니다.

Vite로 웹 앱을 빌드합니다. 별도 Python·FastAPI 서비스는 VO₂ 계산과 선택 기능인 [장면 질문](public-docs/ko/anatomy-guide.md#장면-질문과-로컬-모델)을 담당합니다.

## 검증과 한계

```sh
npm --prefix apps/web test
npm --prefix apps/web run build
```

[브라우저 검사](public-docs/ko/anatomy-guide.md#브라우저-검증)는 선택·복원·오류 처리 등을 확인합니다. 일부 검사는 호환 운동 자료가 필요합니다. 화면 크기 모사만으로 실제 휴대폰·태블릿의 성능을 판단할 수 없습니다.

부착부와 변형은 설명용 근사이며 일부 표면은 겹치거나 떨어질 수 있습니다. 표시 각도는 모형의 범위입니다. 개인의 관절 가동 범위, 근활성도, 힘을 측정하지 않습니다. 외부 전문가의 해부학 검수와 학습·임상 효과 검증은 마치지 않았습니다.

## 화면 자료 출처와 라이선스

- [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Release 4.0에서 표면을 선별·변환하고 일부 윤곽·부착부·힘줄 경로와 움직임을 조정했습니다. [자산 변환과 출처](public-docs/ko/anatomy-assets.md)
- 스쿼트의 넙다리네갈래근·공통 힘줄·무릎인대는 Jeevaraaj N Vivekanandan과 Juliana Binti Usman의 [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7)에서 가져왔습니다. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 표면을 단순화하고 다른 표본의 뼈에 맞춰 윤곽과 움직임을 조정했습니다.
- 팔꿈치와 스쿼트의 일부 부착 위치는 [Z-Anatomy 기여자](https://www.z-anatomy.com/)의 부착부 주석과 대조했습니다. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

프로젝트 자체 코드의 공개 라이선스는 아직 지정하지 않았습니다.
