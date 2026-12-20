# Movement Anatomy Lab

[English](README.en.md) · [빠른 시작](#빠른-시작) · [사용 가이드](public-docs/ko/anatomy-guide.md)

**운동해부학 랩은 골반이나 바벨을 직접 움직이며 개별 근육과 뼈의 움직임을 살펴보는 3D 웹 앱입니다.**

운동 영상에서 보는 전신 동작과 해부도에서 보는 개별 구조를 한 장면에 담았습니다. 스쿼트 깊이를 바꾸면서 무릎뼈 하나를 확대해 보거나, 풀업 도중 광배근만 따로 볼 수 있습니다.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/full-body.gif">
    <img src="public-docs/media/full-body.png" width="1000" alt="왼쪽부터 골반을 낮추는 스쿼트, 바벨을 드는 데드리프트, 누워서 바벨을 내리는 벤치프레스, 철봉에 매달려 몸을 올리는 풀업. 초록색 고리는 골반이나 바벨을 끄는 위치">
  </picture>
</p>

스쿼트 · 데드리프트 · 벤치프레스 · 풀업 — 초록색 고리는 직접 움직일 수 있는 곳입니다. 앱에서는 한 번에 한 운동을 열고, 시연에서는 네 운동의 한 주기를 같은 길이로 맞췄습니다.

[4종 시연 보기 · GIF, 4초, 약 4 MB](public-docs/media/full-body.gif) · [정지 화면](public-docs/media/full-body.png)

시연에 나온 네 운동에 견갑 풀업, 행잉 니 레이즈, 행잉 레그 레이즈를 더해 **전신 운동 7종**을 지원합니다. 상세 지도에서는 겉에 있는 근육과 그 아래 근육을 비교하고, 관심 있는 부위에서 관련 운동으로 이동할 수 있습니다.

풀업·벤치프레스·견갑 풀업에서는 가슴·어깨·팔의 21개 부위에 운동별 형태 보정을 적용합니다. 풀업에서는 **형태 비교**를 먼저 여세요. **변화 확대**로 예시 부위에 가까이 이동하고 **보정 전**과 **보정 후**를 눌러 같은 자세에서 비교할 수 있습니다. 일부 표면은 여전히 겹칠 수 있고 두께 변화는 근활성도를 나타내지 않습니다.

풀업은 **철봉 고정** 시점에서 시작합니다. 매달림부터 최고점과 복귀까지 카메라는 고정되고 몸이 오르내립니다. 아래에서 자세를 눌러 멈춘 뒤 **등 확대**와 **사선**으로 광배근과 겨드랑이를 살펴보세요. **형태 비교 → 변화 확대**로 상승 중간의 근육 결을 가까이 볼 수 있습니다. 결은 근섬유 방향을 설명하기 위한 근사 표현입니다. **전신**을 누르면 발끝까지 보이고 골반을 끌어 높이를 조절할 수 있습니다.

## 스쿼트에서 무릎뼈 따라가기

골반을 내렸다 올리는 동안 카메라는 오른쪽 무릎뼈를 화면 가운데에 유지합니다. 청록색은 선택 표시입니다. 무릎뼈의 움직임은 한 가지 스쿼트 경로를 바탕으로 단순화했습니다.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/squat-track.gif">
    <img src="public-docs/media/squat-track.png" width="640" loading="lazy" alt="오른쪽 무릎뼈를 청록색으로 표시한 장면. 시연은 골반을 끄는 전신 화면과 무릎 확대 화면을, 정지 화면은 선 자세와 최저점을 비교합니다.">
  </picture>
</p>

[골반 조작 시연 · GIF, 4.75초, 약 3.5 MB](public-docs/media/squat-track.gif) · [선 자세와 최저점 비교](public-docs/media/squat-track.png) · [무릎뼈 추적 가이드](public-docs/ko/anatomy-guide.md#전신-스쿼트)

GIF는 전신과 무릎 확대 화면을 같은 자세에 맞춰 편집했습니다. 노란 점은 골반을 끄는 위치입니다. 정지 화면은 왼쪽이 선 자세, 오른쪽이 최저점입니다.

## 기술적 특징

- [직접 조작과 재생](apps/web/src/anatomy/fullBody/cycle.ts) — 데드리프트에서 바벨을 다른 중간 높이로 옮긴 뒤 재생해도 원래의 상승·하강 방향을 유지합니다. [방향 유지 테스트](apps/web/src/anatomy/fullBody/deadlift.test.ts)
- [철봉에 고정된 양손](apps/web/src/anatomy/fullBody/hanging.ts) — 풀업 중에는 두 손의 중점을 기준으로 몸 전체의 위치를 조정합니다. [그립 테스트](apps/web/src/anatomy/fullBody/hanging.test.ts)
- [실시간 표면 변형](apps/web/src/anatomy/fullBody/bindSurface.ts) — 뼈는 형태를 유지합니다. 일부 근육은 관절 움직임에 따라 부위별로 다르게 변형됩니다. [변형 테스트](apps/web/src/anatomy/fullBody/bindSurface.test.ts)

**기술 스택**　TypeScript · React · Three.js · Vite

## 빠른 시작

Node.js 24를 권장합니다. npm과 WebGL 2 지원 브라우저가 필요합니다. 저장소 루트에서 실행합니다.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

개발 서버를 실행한 기기에서 [로컬 앱](http://127.0.0.1:5173/) 또는 [스쿼트의 오른쪽 무릎뼈](http://127.0.0.1:5173/?motion=squat&structure=FJ3381)를 열 수 있습니다.

개발 서버의 [등과 어깨 형상·재질 비교](http://127.0.0.1:5173/material-study.html)에서 풀업과 견갑 풀업을 재생하며 광배근·어깨세모근·등세모근의 이전 형상과 새 형상을 비교할 수 있습니다. 첫 화면과 전신 보기에서는 철봉이 고정됩니다. 등 확대, 사선, 앞, 어깨 시점은 몸통을 따라갑니다. 기본색, 근육 결, 심층 보기는 따로 전환합니다. 결의 방향과 밝은 부분은 설명용으로 그린 근사 표현입니다. 이 페이지는 정적 빌드에서 제외됩니다.

전신 운동 7종은 별도 자료 없이 실행됩니다. 조건별 비교와 팔꿈치·손목 직접 조작에는 저장소에 포함되지 않은 [운동 카탈로그와 클립](public-docs/ko/anatomy-guide.md#운동-카탈로그-연결)이 필요합니다.

이 모형은 움직임을 설명하기 위한 근사 표현입니다. 근활성도나 힘을 측정하지 않으며, 외부 전문가의 해부학 검수와 임상 검증은 마치지 않았습니다.

[사용 가이드](public-docs/ko/anatomy-guide.md) · [구현과 빌드](public-docs/ko/development.md) · [운동 제작](public-docs/ko/anatomy-authoring.md) · [모델 출처](public-docs/ko/anatomy-assets.md)

## 화면 자료 출처와 라이선스

[BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). 전신 시연에는 자세와 근육 형태를 바꾼 모델을 사용했습니다.

프로젝트 자체 코드에는 별도의 공개 라이선스를 지정하지 않았습니다. 외부 자료와 라이브러리의 이용조건은 각각 해당 항목에 적용됩니다.

<details>
<summary>모델별 출처와 변경 내역</summary>

- Release 4.0의 표면을 선별·변환하고 일부 윤곽과 부착부를 조정했습니다. 전신 시연은 앱에서 관절을 회전하고 근육 표면을 변형한 화면을 잘라 네 동작의 주기를 맞춰 합성했습니다. 철봉 운동의 광배근은 별도로 만든 근사 표면입니다. 스쿼트 시연은 앱에서 골반을 끄는 위치에 점을 표시한 뒤 전신과 무릎 확대 화면을 같은 재생 위치에 맞춰 잘라 붙였습니다. 정지 화면은 같은 각도와 배율에서 선 자세와 최저점을 비교합니다. 손목 시연에는 오른팔과 손의 뼈 30개와 근육 5개를 사용했습니다. 뼈의 배치와 근육 표면을 조정하고 일부 힘줄 끝을 재구성해 손목 굽힘과 폄을 만들었습니다. 앱의 조작 영역을 잘라 GIF와 정지 화면으로 담았습니다. [자산 변환과 출처](public-docs/ko/anatomy-assets.md)
- 별도 카탈로그 스쿼트의 넙다리네갈래근·공통 힘줄·무릎인대는 Jeevaraaj N Vivekanandan과 Juliana Binti Usman의 [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7)에서 가져왔습니다. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 표면을 단순화하고 다른 표본의 뼈에 맞춰 윤곽과 움직임을 조정했습니다.
- 종아리의 두 시작 자세와 뒤꿈치 들기, 팔꿈치 굽힘, 별도 카탈로그 스쿼트의 일부 부착 위치를 정하거나 대조할 때 Gauthier Kervyn의 [Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0](https://github.com/Z-Anatomy/Models-of-human-anatomy#license) 주석을 참고했습니다. Z-Anatomy가 밝힌 원모형은 Kousaku Okubo의 BodyParts3D - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/)입니다. DBCLS에서 직접 받은 파일은 [공식 정정 안내](https://dbarchive.biosciencedbc.jp/update_histories/181)에 따라 CC BY 4.0을 적용합니다.
- 별도 시연 자료의 몸통 굽힘·회전에서는 Z-Anatomy의 근육·뼈·연골 표면을 단순화하고 위치와 부착부를 조정했습니다. 두 운동의 결합 모형에는 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)이 적용됩니다.

전신 탐색에서 **더 보기 → 출처와 라이선스**를 열면 [자산 출처](http://127.0.0.1:5173/licenses.html)와 [웹 라이브러리 고지 전문](http://127.0.0.1:5173/third-party-licenses.txt)을 확인할 수 있습니다. 웹 빌드를 배포할 때는 `apps/web/dist`의 `licenses.html`과 `third-party-licenses.txt`를 함께 제공하세요.

</details>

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
