# 웹 빌드와 검증

[English](../en/development.md) · [Movement Anatomy Lab](../../README.md)

먼저 [빠른 시작](../../README.md#빠른-시작)에 따라 웹 의존성을 설치하세요. 아래 명령은 별도 표시가 없으면 저장소 루트에서 실행합니다.

## 동작을 구현하는 방법

- **재생과 직접 조작** — [전신 재생기](../../apps/web/src/anatomy/fullBody/FullBodyPlayer.tsx)는 재생과 드래그에 같은 주기 위치를 씁니다. [바벨 높이 계산](../../apps/web/src/anatomy/fullBody/cycle.ts)은 같은 높이를 두 번 지날 때 현재 상승·하강 방향에 맞는 시점을 찾습니다.
- **지지점과 기구** — [스쿼트와 데드리프트](../../apps/web/src/anatomy/fullBody/standingRig.ts)는 양발을 기준으로 하체를 움직입니다. [철봉 운동](../../apps/web/src/anatomy/fullBody/hanging.ts)은 양손의 중점이 봉에 남도록 몸 전체의 위치를 조절합니다.
- **뼈와 근육** — [표면 변형 코드](../../apps/web/src/anatomy/fullBody/bindSurface.ts)는 뼈를 하나의 단단한 물체로 이동시키고, 근육은 정점마다 서로 다른 비율로 변환을 섞어 모양을 바꿉니다.

웹 앱은 React·TypeScript·Three.js를 사용하며 Vite로 빌드합니다. 별도 운동 클립에 대한 [직접 질문](anatomy-guide.md#장면-질문과-로컬-모델)은 선택 사항으로 Python·FastAPI와 로컬 모델을 사용합니다.

## 실행 방식

기본 주소 [전신 탐색](http://127.0.0.1:5173/)과 [상세 지도](http://127.0.0.1:5173/anatomy/atlas)는 Python API 없이 열립니다. 기존 경로 `/anatomy`에서도 같은 전신 지도를 볼 수 있습니다.

호환 운동 자료가 있다면 서버를 시작할 때 `VITE_ANATOMY_STUDIES_URL`에 [카탈로그 주소](anatomy-guide.md#운동-카탈로그-연결)를 지정하세요.

`npm --prefix apps/web run build`는 정적 해부 뷰어를 만듭니다. `npm --prefix apps/web run preview`로 확인할 때 `/`는 전신 탐색을 엽니다. 정적 빌드는 [기본 파일 목록](../../apps/web/static-files.json)의 판본을 확인하며 별도 운동 카탈로그, 직접 질문과 API 프록시를 포함하지 않습니다. 이 기능은 위 개발 서버에서 사용하세요. [Playwright Chromium 설치](#브라우저-검증) 후 정적 화면을 검사하려면 `npm --prefix apps/web run test:static`을 실행하세요.

개발 서버와 일반 정적 빌드에는 전신 운동 7종이 포함됩니다. `build:demo`에서는 이 일곱 운동을 모두 제외합니다. 미리보기와 개발 서버는 기본 포트가 같으므로 하나씩 실행하세요.

### 선별한 파일로 데모 확인하기

`npm --prefix apps/web run build:demo`는 매번 `apps/web/build/demo-<id>/site`에 전신 지도, 오른쪽 하지 원본과 고지를 담습니다. 종아리 시작 자세, 부상 사례, 기본 대체 그림과 보관 판본은 제외합니다. 파일별 크기와 SHA-256은 `site` 바깥의 `inventory.json`에 기록합니다.

별도 자료가 있다면 빌드 프로세스의 `DEMO_WRIST_DIR`에 원본 카탈로그가 있는 폴더의 절대 경로를 지정할 수 있습니다. [등록된 판본](../../apps/web/demoPolicy.ts)에서 손목 굽힘과 폄 두 조건, 단계 그림과 해당 설명만 추가합니다. 자료는 저장소에 포함되지 않으며 판본이나 해시가 다르면 빌드를 중단합니다. 검색어는 탭 안에서 전달하고 즐겨찾기는 브라우저에 저장합니다.

아래에서 `<id>`를 빌드가 출력한 값으로 바꾸세요. 검사는 Playwright Chromium과 임시 루프백 서버를 사용합니다. 미리보기는 `http://127.0.0.1:5173/`에서 열립니다.

```sh
npm --prefix apps/web run test:demo -- build/demo-<id>
npm --prefix apps/web run preview -- --outDir build/demo-<id>/site
```

## 테스트와 의존성 검사

웹 단위 테스트는 `npm --prefix apps/web test`, 빌드는 `npm --prefix apps/web run build`로 실행합니다. [브라우저 검사](#브라우저-검증) 중 일부는 별도 운동 자료가 필요합니다.

Python 3.11 이상에서 `python3 -I -B scripts/check_security.py`를 실행하면 Git 인덱스의 민감 파일과 의존성 잠금 파일 정합성을 오프라인으로 검사합니다. 커밋마다 검사하려면 기존 훅을 먼저 확인한 뒤 `git config --local core.hooksPath .githooks`를 실행하세요. 웹 빌드는 `python3 -I -B scripts/check_security.py --dist apps/web/dist`로 따로 확인합니다. 이 검사는 취약점 데이터베이스를 조회하지 않습니다.

CI는 설치 전에 `python3 -I -B scripts/check_security.py --python-advisories`를 실행합니다. 이 옵션은 인덱스 검사를 통과한 후 인증된 GitHub CLI(`gh`)를 통해 Python 잠금 파일과 빌드 의존성의 패키지명과 버전을 GitHub에 보냅니다. 해당 버전에 적용되는 GitHub 검토 완료 보안 권고가 있거나 조회에 실패하면 CI가 중단됩니다. 철회된 권고는 제외합니다.

웹 의존성도 설치 전에 잠금 파일 기준으로 [npm 보안 권고](https://docs.npmjs.com/cli/v11/commands/npm-audit/)를 조회합니다. 아래 명령은 오프라인 설정을 해제하고 개발·선택·피어 의존성을 포함한 패키지명과 버전을 npm 공식 레지스트리에 전송합니다. 높음(`high`)·심각(`critical`) 등급이나 조회 실패 시 검증이 중단됩니다.

```sh
(cd apps/web && npm audit --package-lock-only --include=dev --include=optional --include=peer --ignore-scripts --offline=false --audit-level=high --registry=https://registry.npmjs.org)
```

[검증 워크플로](../../.github/workflows/verify.yml)는 푸시와 풀 리퀘스트에서 설치 전 보안 검사 후 단위 테스트, 일반·제한 데모 빌드와 산출물 검사, 브라우저 검사를 병렬로 실행합니다. 3D 검사는 별도 실행 환경 네 곳에 나누고 각 환경에서 한 번에 한 테스트만 실행합니다. 필수 검사 `verify`가 결과를 종합합니다.

브라우저 검사는 같은 저장소에서 24시간 이내 시작한 전체 푸시 검증이 성공한 경우에 한해 두 가지 상황에서 생략합니다. `main` 푸시는 커밋 해시가 일치해야 합니다. 다른 브랜치 푸시는 직전 부모 커밋에 대한 검증이 있고 변경이 공개 문서와 안내 이미지에 한정돼야 합니다. 선행 결과를 확인할 수 없거나 워크플로 전체 재실행·풀 리퀘스트·예약 실행인 경우 전체를 검사합니다.

기본 브랜치의 전체 검증은 매주 월요일 00:27 UTC(한국 시간 09:27)에도 예약돼 있습니다. [GitHub 예약 실행 조건](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)에 따라 실행이 지연되거나 공개 저장소에서 60일간 활동이 없으면 예약이 비활성화될 수 있습니다.

## 브라우저 검증

```sh
(cd apps/web && npx playwright install chromium)
```

위 설치 명령은 정적 빌드와 선별 데모 검사에도 공통입니다. 테스트에서는 설치와 같은 브라우저 경로를 사용하세요. 개발 서버를 먼저 실행한 뒤 별도 터미널에서 `npm --prefix apps/web run test:anatomy`를 실행하세요. 다른 포트라면 `WEB_URL=http://127.0.0.1:5181`을 지정하세요. 이 검증은 소프트웨어 렌더링으로 실제 mesh·복원·오류 경로를 확인하며 GPU 성능이나 실기기 검증을 대신하지 않습니다.

운동 자료에 의존하는 검사는 해당 카탈로그와 테스트별 환경 변수가 필요합니다. 기본 실행에서는 이 검사를 건너뜁니다.

## 카탈로그와 클립

카탈로그는 [Study 형식](../../apps/web/src/anatomy/motion.ts)의 `{ "version": 1, "studies": [...] }` 문서입니다. 선택 항목 `bodyAreas`에 [부위 ID](../../apps/web/src/anatomy/bodyAreas.ts)를 붙이면 해당 부위에서도 운동을 찾을 수 있습니다. 운동별로 선택 항목 `initialView`에 `front`, `back`, `side`, `above`, `oblique` 중 하나를 지정할 수 있습니다. 예를 들어 손목 기울이기는 앞, 앉아서 무릎 펴기는 옆, 몸통 회전은 위에서 보면 두 조건의 차이를 따라가기 쉽습니다. 처음 강조할 구조 ID는 `initialStructure`로 설정합니다. 두 클립에 공통인 구조 ID를 `frameStructures`에 나열하면 해당 구조의 전체 이동 범위에 맞춰 보여 줍니다. **전체 맞춤**으로 모든 구조를 볼 수 있습니다.

각 클립의 파일 목록과 거기에 지정된 표면·프레임 파일에는 SHA-256 검증이 적용됩니다. 카탈로그와 클립은 같은 서버에서 제공하며, 웹 앱과 다른 출처라면 웹 앱을 CORS로 허용해야 합니다. 브라우저에서 HTTPS 또는 로컬호스트를 사용하세요. 클립은 카탈로그 폴더 아래의 상대 경로로 참조하세요. 리디렉션과 경로 이탈은 거부합니다. 카탈로그는 2 MiB, 클립 매니페스트는 1 MiB가 상한입니다. 각 전송은 기본 60초, 클립의 개별 파일은 180초, 추가 전신 표면은 20초까지 기다립니다. 실패하면 연결과 파일 판본을 확인하고 다시 시도하세요.

운동 장면은 포함된 구조에 따라 표시층이 달라집니다. 인대, 척추사이원반, 연골을 구분하려면 구조의 `sourceLayer`에 각각 `ligaments`, `discs`, `cartilage`를 지정하세요. 클립당 `mesh.json`은 96 MiB, `motion.bin`은 112 MiB까지 지원합니다. 두 조건에 공통인 구조 ID를 `focusStructures` 배열에 넣으면 **관절 확대**의 기준으로 사용합니다. 무릎뼈가 지정된 운동은 무릎뼈를 중심으로 주변 뼈도 함께 보여 줍니다. **선택 구조 확대** 또는 **관절 확대**를 누른 뒤 앞·옆·비스듬히로 방향을 바꿀 수 있습니다. **전체 맞춤**으로 확대를 해제하세요.

확정한 운동을 열려면 **운동 단계 링크**에서 주소를 복사하세요. 계획 도구에서도 같은 카탈로그를 기준으로 `/anatomy/studies#` 뒤에 `URLSearchParams`로 인코딩한 세 필드를 붙일 수 있습니다. `exercise`는 운동의 `id`, `variant`는 선택한 클립의 `manifestSha256`, `phase`는 단계의 `label`입니다. 단계의 첫 프레임에서 일시 정지합니다. 주소에 회원·건강 정보나 외부 파일 주소를 넣지 마세요. 다른 버전이나 모호한 단계는 열지 않습니다.

3D를 열 수 없으면 전신 지도와 종아리 화면에서 고정된 참고 그림을, 부상 안내에서 단계별 그림을 볼 수 있습니다. 운동 클립도 선택 사항으로 각 단계의 대표 자세를 표시합니다. 클립과 같은 폴더에 `phase-0.jpg`부터 단계 순서대로 JPEG 파일을 두고 파일별 `bytes`와 `sha256`을 클립 명세의 `files`에 등록하세요. 그림마다 최대 2 MiB입니다. 정적 그림은 카메라와 표시층 변경을 반영하지 않습니다.

## 클립 형식과 단계 설명

클립 파일 목록의 `schemaVersion` 1은 배율을 적용한 Int16 좌표를 사용합니다. 작은 부착면의 간격을 보존하려면 버전 2와 `coordinateScale: 1`을 사용해 mm 좌표를 Float32로 저장하세요. 두 형식 모두 리틀 엔디언이며 구조, 프레임, 정점, XYZ 순서입니다. Float32는 같은 프레임 수와 구조에서 좌표 파일 크기가 두 배입니다.

[경량화 도구](anatomy-authoring.md#뼈-동작-파일-경량화)가 만드는 3판도 리틀 엔디언 Float32와 `coordinateScale: 1`을 사용합니다. `mesh.json` 순서대로 `bones` 구조마다 첫 프레임의 정점 XYZ를 한 번 기록하고 프레임별 단위 회전 쿼터니언 XYZW와 이동 XYZ(mm)를 이어 씁니다. 회전 후 이동하며 첫 프레임은 회전과 이동이 없습니다. 다른 구조는 2판 순서를 유지합니다. 파일과 전체 프레임을 좌표로 풀었을 때의 크기는 각각 112 MiB 이하여야 합니다.

클립 파일 목록에 선택 항목 `supportReferenceMm`을 넣으면 뒤꿈치와 앞발의 시작 위치를 잇는 고정 기준선이 표시됩니다. 원본의 mm 좌표로 높이 Z가 같은 두 점을 뒤꿈치부터 순서대로 지정합니다. 예를 들어 `[[-72,-44,-77],[-128,-174,-77]]`은 바닥 높이 −77mm에 있는 두 점입니다. 한 구조만 볼 때는 선이 숨겨집니다. 이 선으로 발 압력이나 실제 접촉 여부를 판단할 수 없습니다.

카탈로그의 운동 단계에는 힘과 근육 길이, 근절의 필라멘트 활주, 가상 하중의 힘 요구 설명을 연결할 수 있습니다.

**비스듬히**를 누르면 앞에서 내려다보며 무릎이 뒤로 굽는 모습도 볼 수 있습니다. 운동에 `comparison`을 지정하면 `limitation`에 적힌 모형의 범위를 단계 설명 아래에 표시합니다. **두 조건 비교**에서는 `lookFor`에 적힌 관찰 포인트도 함께 표시합니다. 두 항목을 모두 입력해야 하며, 내용이 바뀌면 저장 장면 버전도 달라집니다.

단계의 선택 항목 `structureNotes`에 구조 ID, 해부 설명, 장면에서 볼 부분, 출처 링크를 넣을 수 있습니다. 장면에 들어 있는 구조를 이 설명에서 바로 선택할 수 있고, 설명이 바뀌면 저장 장면의 버전도 달라집니다.

단독 보기용 설명은 카탈로그의 각 `clips[]`에 선택 항목 `guide`로 넣습니다. `guide.observation`은 운동 안내입니다. `guide.phases`에는 운동 단계와 같은 순서로 같은 `label`과 해당 조건의 `explanation`을 입력하세요. 선택 항목 `observations`는 구조 ID를 관찰 문장에 연결합니다. 해당 클립에 있고 그 단계의 `structureNotes`에도 등록된 ID만 쓸 수 있습니다. 부하 질문이 연결된 단계에는 `demand`를 넣어 별도의 팔꿈치 예시 전에 현재 자세를 설명할 수 있습니다. 이 문구들도 저장 판본에 포함됩니다. 기존 저장 장면을 계속 지원하려면 교체 전 카탈로그의 파일과 해시를 `archives`에 등록하고 당시 클립을 보존하세요.

## 클립 재생과 직접 조작의 구현

### 1. 굽히든 펴든 같은 각도에서 같은 자세 재현하기

굽힐 때와 펼 때 속도가 다르면 프레임 번호만으로 원하는 각도를 찾기 어렵습니다. [팔꿈치 모형](../../apps/web/src/anatomy/elbowPose.ts)은 자뼈 표면의 정점 좌표에서 중심 이동을 제거한 뒤 최소제곱법으로 회전각을 구합니다. 아래팔과 손의 뼈는 관절축을 중심으로 회전시킵니다. 근육은 미리 제작한 자세 사이의 각도 간격을 반영해 [3차 에르미트 보간](../../apps/web/src/anatomy/angularSamples.ts)으로 중간 형태를 계산합니다.

[합성 클립 테스트](../../apps/web/src/anatomy/elbowPose.test.ts)는 121개 프레임의 각도를 대조하고, 방향을 바꿔 같은 각도로 돌아왔을 때 다섯 근육 표면의 표본 좌표를 확인합니다.

### 2. 손끝이 닿지 않는 목표 처리하기

손바닥을 위로 한 오른팔 모형을 옆에서 보면 손목이 굽을수록 팔꿈치에서 중지 끝마디뼈 중심까지의 거리가 짧아집니다. [역기구학 알고리즘](../../apps/web/src/anatomy/handIK.ts)은 이 거리에 맞는 손목 각도를 이분 탐색으로 찾습니다. 목표 방향에서 손목이 만든 방향 변화를 빼면 팔꿈치 각도가 나옵니다.

목표가 범위 밖이면 목표 방향을 우선하고, 목표점과 모형의 손끝을 따로 표시합니다. [브라우저 테스트](../../apps/web/anatomy-e2e/handTarget.spec.ts)는 목표를 범위 밖으로 끌었다가 되돌렸을 때 팔꿈치 35°와 손목 13°가 복원되는지 확인합니다.

### 3. 길이가 다른 클립의 운동 단계 맞추기

같은 프레임 번호가 한 클립에서는 하강, 다른 클립에서는 상승을 가리킬 수 있습니다. [재생기](../../apps/web/src/anatomy/motion.ts)는 현재 단계의 진행률을 다른 클립의 같은 단계에 적용합니다. [30프레임과 37프레임의 합성 예시](../../apps/web/src/anatomy/motion.test.ts)에서 세 번째 단계의 시작은 14번과 7번, 끝은 19번과 9번으로 짝지어집니다. 프레임 번호는 0부터 셉니다.

### 4. 저장 당시의 자세와 설명을 함께 복원하기

같은 운동이라도 단계 경계나 설명이 바뀌면 저장한 프레임의 의미가 달라질 수 있습니다. [장면을 복원할 때](../../apps/web/src/anatomy/motionScene.ts) 두 클립의 자산·동작·설명 판본을 대조하고 필요하면 등록된 보관본을 찾습니다. 일치하는 판본이 없거나 [보관 목록의 해시가 다르면](../../apps/web/src/anatomy/motionArchive.test.ts) 기존 저장 내용을 유지하고 복원을 중단합니다.
