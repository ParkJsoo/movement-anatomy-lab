# Movement Anatomy Lab

[English](README.en.md) · [빠른 시작](#빠른-시작) · [사용 가이드](public-docs/ko/anatomy-guide.md)

**운동해부학 랩은 운동 중 근육과 뼈의 움직임을 보여 주는 3D 웹 앱입니다.**

스쿼트가 깊어질수록 무릎뼈는 어디로 움직일까요? 운동 영상에서 보이는 전신 동작과 해부도에서 보이는 개별 구조를 한 장면에서 살펴볼 수 있도록 만들었습니다.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/full-body.gif">
    <img src="public-docs/media/full-body.png" width="1000" alt="왼쪽부터 골반을 낮추는 스쿼트, 바벨을 드는 데드리프트, 누워서 바벨을 내리는 벤치프레스, 철봉에 매달려 몸을 올리는 풀업">
  </picture>
</p>

[스쿼트 · 데드리프트 · 벤치프레스 · 풀업](public-docs/media/full-body.gif) · [정지 화면](public-docs/media/full-body.png)

네 운동을 각각 한 주기씩 같은 길이로 편집한 시연입니다. 앱에서는 한 번에 한 운동을 살펴봅니다.

## 전신 동작에서 무릎뼈까지

스쿼트를 하는 동안 카메라가 무릎뼈 하나를 따라갈 수 있습니다. 주변 근육을 반투명하게 한 채 골반을 올리고 내리면, 자세에 따라 무릎뼈의 위치가 어떻게 달라지는지 여러 각도에서 볼 수 있습니다.

| 전신 해부 지도 | 스쿼트 최저점의 오른쪽 무릎뼈 |
| --- | --- |
| [![운동 검색창과 운동 찾기 버튼이 있는 전신 지도](public-docs/media/home.png)](public-docs/media/home.png) | [![확대된 오른쪽 무릎뼈와 왼쪽 골반 조작 고리](public-docs/media/knee.png)](public-docs/media/knee.png) |

시연에 나온 네 운동에 견갑 풀업, 행잉 니 레이즈, 행잉 레그 레이즈를 더해 **전신 운동 7종**을 지원합니다. 상세 지도에서는 겉에 있는 근육과 그 아래 근육을 비교하고, 관심 있는 부위에서 관련 운동으로 이동할 수 있습니다.

## 기술적 특징

데드리프트를 한 번 하는 동안 바벨은 같은 높이를 두 번 지납니다. 앱은 바벨을 올리던 중인지 내리던 중인지 기억합니다. 동작 중간에 바벨 높이를 직접 조절한 뒤 다시 재생하면 원래 방향으로 움직임이 이어집니다.

브라우저에서 운동별 관절 경로에 맞춰 뼈를 움직이고 근육의 모양을 실시간으로 바꿉니다.

**기술 스택**　TypeScript · React · Three.js · Vite

## 빠른 시작

Node.js 22.12 이상, npm, WebGL 2 지원 브라우저가 필요합니다. 저장소 루트에서 실행합니다.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

[로컬 앱 열기](http://127.0.0.1:5173/) · [스쿼트 바로 보기](http://127.0.0.1:5173/?motion=squat)

전신 운동 7종은 별도 자료 없이 실행됩니다. 조건별 비교와 팔꿈치·손목 직접 조작에는 저장소에 포함되지 않은 [운동 카탈로그와 클립](public-docs/ko/anatomy-guide.md#운동-카탈로그-연결)이 필요합니다.

이 모형은 움직임을 설명하기 위한 근사 표현입니다. 근활성도나 힘을 측정하지 않으며, 외부 전문가의 해부학 검수와 임상 검증은 마치지 않았습니다.

[사용 가이드](public-docs/ko/anatomy-guide.md) · [구현과 빌드](public-docs/ko/development.md) · [운동 제작](public-docs/ko/anatomy-authoring.md) · [모델 출처](public-docs/ko/anatomy-assets.md)

## 화면 자료 출처와 라이선스

[BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). 전신 시연에는 자세와 근육 형태를 바꾼 모델을 사용했습니다.

프로젝트 자체 코드에는 별도의 공개 라이선스를 지정하지 않았습니다. 외부 자료와 라이브러리의 이용조건은 각각 해당 항목에 적용됩니다.

<details>
<summary>모델별 출처와 변경 내역</summary>

- Release 4.0의 표면을 선별·변환하고 일부 윤곽과 부착부를 조정했습니다. 전신 시연은 앱에서 관절을 회전하고 근육 표면을 변형한 화면을 잘라 네 동작의 주기를 맞춰 합성했습니다. 철봉 운동의 광배근은 별도로 만든 근사 표면입니다. 홈과 무릎 확대 화면도 같은 앱에서 촬영했습니다. 손목 시연에는 오른팔과 손의 뼈 30개와 근육 5개를 사용했습니다. 뼈의 배치와 근육 표면을 조정하고 일부 힘줄 끝을 재구성해 손목 굽힘과 폄을 만들었습니다. 앱의 조작 영역을 잘라 GIF와 정지 화면으로 담았습니다. [자산 변환과 출처](public-docs/ko/anatomy-assets.md)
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
