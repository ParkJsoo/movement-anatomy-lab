# Movement Anatomy Lab

[English](README.en.md) · [빠른 시작](#빠른-시작) · [운동별 조작법](#전신-운동-7종) · [사용 가이드](public-docs/ko/anatomy-guide.md)

**스쿼트를 멈추고 무릎뼈를 확대해 보세요. 골반을 끌면 무릎뼈를 따라가며 자세가 어떻게 바뀌는지 볼 수 있습니다.**

운동해부학 랩은 브라우저에서 전신 운동 7종을 재생하고 근육과 뼈를 살펴보는 3D 뷰어입니다. 아래 네 동작은 모두 기본 설치에서 열립니다.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/full-body.gif">
    <img src="public-docs/media/full-body.png" width="1000" alt="왼쪽부터 골반을 낮추는 스쿼트, 바벨을 드는 데드리프트, 누워서 바벨을 내리는 벤치프레스, 철봉에 매달려 몸을 올리는 풀업">
  </picture>
</p>

왼쪽부터 **스쿼트 · 데드리프트 · 벤치프레스 · 풀업**입니다. 각 운동의 한 주기를 같은 길이로 맞춰 나란히 담았습니다. 앱에서는 한 번에 하나씩 조작합니다.

[4초 시연 보기 · GIF, 4 MB](public-docs/media/full-body.gif) · [정지 화면](public-docs/media/full-body.png) · [화면 자료 출처와 라이선스](#화면-자료-출처와-라이선스)

## 빠른 시작

Node.js 22.12 이상과 npm이 필요합니다. 저장소 루트에서 실행하세요.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

브라우저에서 WebGL 2를 사용할 수 있어야 전신 운동이 보입니다. 전신 운동에는 Python, Blender, 별도 운동 파일이 필요 없습니다.

1. [첫 화면](http://127.0.0.1:5173/)에서 **스쿼트**를 검색하고 Enter를 누르세요. [스쿼트 바로 열기](http://127.0.0.1:5173/?motion=squat)
2. **최저점**을 누른 뒤 오른쪽 위 돋보기 **구조 찾기**에서 **오른쪽 무릎뼈**를 고르세요. 주변이 반투명해지고 무릎뼈가 청록색으로 표시됩니다.
3. 왼쪽 **골반** 고리를 위로 끌어 일어서 보세요. 빈 곳을 끌면 시점이 돌아갑니다. **전신 맞춤**을 누르고 재생하면 다시 몸 전체를 볼 수 있습니다.

| 첫 화면에서 운동 검색 | 스쿼트 최저점에서 무릎뼈 추적 |
| --- | --- |
| [![운동 검색창과 운동 찾기 버튼이 있는 전신 지도](public-docs/media/home.png)](public-docs/media/home.png) | [![확대된 오른쪽 무릎뼈와 왼쪽 골반 조작 고리](public-docs/media/knee.png)](public-docs/media/knee.png) |

## 전신 운동 7종

**운동 찾기**에서 운동을 고르거나 아래 이름으로 검색하세요. 초록색 고리를 끌거나 고리에 초점을 두고 위아래 방향키를 누르세요. 고리가 보이지 않을 때는 재생 막대로 자세를 바꿀 수 있습니다.

| 운동 | 끌 곳 | 한 번에 멈출 자세 |
| --- | --- | --- |
| [스쿼트](public-docs/ko/anatomy-guide.md#전신-스쿼트) | 골반 | 최저점 |
| [데드리프트](public-docs/ko/anatomy-guide.md#전신-데드리프트) | 바벨 | 선 자세 |
| [벤치프레스](public-docs/ko/anatomy-guide.md#전신-벤치프레스) | 바벨 | 가슴 앞 |
| [풀업](public-docs/ko/anatomy-guide.md#풀업과-견갑-풀업) | 골반 | 턱이 봉 위로 |
| [견갑 풀업](public-docs/ko/anatomy-guide.md#풀업과-견갑-풀업) | 골반 | 어깨 내리기 |
| [행잉 니 레이즈](public-docs/ko/anatomy-guide.md#행잉-니-레이즈와-행잉-레그-레이즈) | 무릎 | 무릎 위로 |
| [행잉 레그 레이즈](public-docs/ko/anatomy-guide.md#행잉-니-레이즈와-행잉-레그-레이즈) | 발목 | 다리 위로 |

- **근육 하나만 보기** — 구조를 고르고 **선택만 보기**를 누른 뒤 재생 막대를 움직여 보세요. **주변 복원**으로 다른 구조를 다시 표시합니다.
- **부위에서 운동 찾기** — **더 보기 → 상세 지도 열기**에서 구조를 고르고 관련 전신 운동으로 이동하세요. 왼쪽 위 화살표로 지도에 돌아갈 수 있습니다.
- **다른 모형 보기** — [근육 깊이 비교](public-docs/ko/anatomy-guide.md#상세-지도와-근육-깊이), [부상 사례](public-docs/ko/anatomy-guide.md#부상-사례), [종아리와 발목](public-docs/ko/anatomy-guide.md#종아리와-발목-자세히-보기)도 기본 설치에 포함됩니다.

## 기본 설치와 추가 자료

전신 운동은 정해진 경로에서 자세를 바꿉니다. 전신 지도에는 표면 376개, 오른쪽 하지 상세 모형에는 34개가 있습니다. 화면은 한국어이며 PC·태블릿·휴대폰 크기에서 점검했습니다. 실제 태블릿과 휴대폰의 성능은 아직 확인하지 않았습니다.

**별도 자료가 필요한 기능**은 두 조건 비교, 운동 클립 즐겨찾기, 팔꿈치·손목 직접 조작입니다. 기본 스쿼트에서는 깊이를 직접 바꿀 수 있고, [얕은 동작과 깊은 동작을 나란히 비교](public-docs/ko/anatomy-guide.md#스쿼트-깊이-비교)하려면 호환 클립이 필요합니다. 14종 28조건의 카탈로그와 클립은 저장소에 포함되지 않습니다. [카탈로그 연결](public-docs/ko/anatomy-guide.md#운동-카탈로그-연결) · [손목 16° 시연](public-docs/ko/anatomy-guide.md#손목과-아래팔)

부착부와 변형은 설명용 근사이며 일부 표면은 겹치거나 떨어질 수 있습니다. 표시 각도는 모형의 범위입니다. 개인의 관절 가동 범위, 근활성도, 힘을 측정하지 않습니다. 외부 전문가의 해부학 검수와 학습·임상 효과 검증은 마치지 않았습니다.

## 동작을 구현하는 방법

- **재생과 직접 조작** — [전신 재생기](apps/web/src/anatomy/fullBody/FullBodyPlayer.tsx)는 재생과 드래그에 같은 주기 위치를 씁니다. [바벨 높이 계산](apps/web/src/anatomy/fullBody/cycle.ts)은 같은 높이를 두 번 지날 때 현재 상승·하강 방향에 맞는 시점을 찾습니다.
- **지지점과 기구** — [스쿼트와 데드리프트](apps/web/src/anatomy/fullBody/standingRig.ts)는 양발을 기준으로 하체를 움직입니다. [철봉 운동](apps/web/src/anatomy/fullBody/hanging.ts)은 양손의 중점이 봉에 남도록 몸 전체의 위치를 조절합니다.
- **뼈와 근육** — [표면 변형 코드](apps/web/src/anatomy/fullBody/bindSurface.ts)는 뼈를 하나의 단단한 물체로 이동시키고, 근육은 정점마다 서로 다른 비율로 변환을 섞어 모양을 바꿉니다.

웹 앱은 React·TypeScript·Three.js를 사용하며 Vite로 빌드합니다. 별도 운동 클립에 대한 [직접 질문](public-docs/ko/anatomy-guide.md#장면-질문과-로컬-모델)은 선택 사항으로 Python·FastAPI와 로컬 모델을 사용합니다.

[사용 가이드](public-docs/ko/anatomy-guide.md) · [빌드와 검증](public-docs/ko/development.md) · [전신 운동과 클립 제작](public-docs/ko/anatomy-authoring.md) · [모델 출처와 변환](public-docs/ko/anatomy-assets.md)

## 화면 자료 출처와 라이선스

- [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Release 4.0의 표면을 선별·변환하고 일부 윤곽과 부착부를 조정했습니다. 전신 시연은 앱에서 관절을 회전하고 근육 표면을 변형한 화면을 잘라 네 동작의 주기를 맞춰 합성했습니다. 철봉 운동의 광배근은 별도로 만든 근사 표면입니다. 홈과 무릎 확대 화면도 같은 앱에서 촬영했습니다. 손목 시연에는 오른팔과 손의 뼈 30개와 근육 5개를 사용했습니다. 뼈의 배치와 근육 표면을 조정하고 일부 힘줄 끝을 재구성해 손목 굽힘과 폄을 만들었습니다. 앱의 조작 영역을 잘라 GIF와 정지 화면으로 담았습니다. [자산 변환과 출처](public-docs/ko/anatomy-assets.md)
- 별도 카탈로그 스쿼트의 넙다리네갈래근·공통 힘줄·무릎인대는 Jeevaraaj N Vivekanandan과 Juliana Binti Usman의 [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7)에서 가져왔습니다. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 표면을 단순화하고 다른 표본의 뼈에 맞춰 윤곽과 움직임을 조정했습니다.
- 종아리의 두 시작 자세와 뒤꿈치 들기, 팔꿈치 굽힘, 별도 카탈로그 스쿼트의 일부 부착 위치를 정하거나 대조할 때 Gauthier Kervyn의 [Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0](https://github.com/Z-Anatomy/Models-of-human-anatomy#license) 주석을 참고했습니다. Z-Anatomy가 밝힌 원모형은 Kousaku Okubo의 BodyParts3D - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/)입니다. DBCLS에서 직접 받은 파일은 [공식 정정 안내](https://dbarchive.biosciencedbc.jp/update_histories/181)에 따라 CC BY 4.0을 적용합니다.
- 별도 시연 자료의 몸통 굽힘·회전에서는 Z-Anatomy의 근육·뼈·연골 표면을 단순화하고 위치와 부착부를 조정했습니다. 두 운동의 결합 모형에는 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)이 적용됩니다.

전신 탐색에서 **더 보기 → 출처와 라이선스**를 열면 [자산 출처](http://127.0.0.1:5173/licenses.html)와 [웹 라이브러리 고지 전문](http://127.0.0.1:5173/third-party-licenses.txt)을 확인할 수 있습니다. 웹 빌드를 배포할 때는 `apps/web/dist`의 `licenses.html`과 `third-party-licenses.txt`를 함께 제공하세요.

프로젝트 자체 코드에는 별도의 공개 라이선스를 지정하지 않았습니다. 외부 자료와 라이브러리의 이용조건은 각각 해당 항목에 적용됩니다.

<details>
<summary>앱 화면의 아이콘 고지 · Lucide / Feather</summary>

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

The MIT License (MIT) (Feather icons)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

</details>
