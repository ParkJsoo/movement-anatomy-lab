# Movement Anatomy Lab

[한국어](README.md) · [Quick start](#quick-start) · [Exercise controls](#seven-full-body-exercises) · [User guide](public-docs/en/anatomy-guide.md)

**Pause a squat and zoom in on the kneecap. Drag the pelvis to change the depth while the camera follows the bone.**

Movement Anatomy Lab is a 3D viewer for exploring muscles and bones during seven full-body exercises in a browser. All four movements below come with the app. The interface is in Korean.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/full-body.gif">
    <img src="public-docs/media/full-body.png" width="1000" alt="From left to right, a squat, a deadlift, a bench press and a pull-up. Green handles mark where to drag.">
  </picture>
</p>

From left to right, **squat, deadlift, bench press and pull-up**. This montage fits one cycle of each movement into the same time span. In the app you control one exercise at a time.

[Watch the 4-second GIF · 4 MB](public-docs/media/full-body.gif) · [Still image](public-docs/media/full-body.png) · [Visual credits and licenses](#visual-credits-and-licenses)

## Quick start

Use Node.js 22.12 or newer and npm. Run these commands from the repository root.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

Full-body playback requires WebGL 2. You can try these movements without Python, Blender or a separate exercise catalog.

1. Type **squat** on the [home screen](http://127.0.0.1:5173/) and press Enter, or [open the squat](http://127.0.0.1:5173/?motion=squat).
2. Select **최저점** (Bottom). Open **구조 찾기** (the magnifier at the top right), search for “patella” and select **오른쪽 무릎뼈** (right kneecap). The bone turns teal and the surrounding surfaces become translucent.
3. Drag **골반** (Pelvis) up on the left to stand. Drag empty space to rotate the view. Select **전신 맞춤** (Fit body) and press Play to watch the whole movement again.

| Find an exercise on the home screen | Track the kneecap at the bottom of a squat |
| --- | --- |
| [![Body map with the exercise search field and directory button](public-docs/media/home.png)](public-docs/media/home.png) | [![Right kneecap in close-up with the pelvis handle on the left](public-docs/media/knee.png)](public-docs/media/knee.png) |

## Seven full-body exercises

Choose **운동 찾기** (Find exercises) or search by the English name below. Drag the green handle or focus it and press the Up and Down arrows. If the handle is hidden, use the playback slider.

| Exercise | Drag | Pose shortcut |
| --- | --- | --- |
| [Squat](public-docs/en/anatomy-guide.md#full-body-squat) | Pelvis | 최저점 (bottom) |
| [Deadlift](public-docs/en/anatomy-guide.md#full-body-deadlift) | Bar | 선 자세 (standing) |
| [Bench press](public-docs/en/anatomy-guide.md#full-body-bench-press) | Bar | 가슴 앞 (at chest) |
| [Pull-up](public-docs/en/anatomy-guide.md#pull-ups-and-scapular-pull-ups) | Pelvis | 턱이 봉 위로 (chin above bar) |
| [Scapular pull-up](public-docs/en/anatomy-guide.md#pull-ups-and-scapular-pull-ups) | Pelvis | 어깨 내리기 (shoulders down) |
| [Hanging knee raise](public-docs/en/anatomy-guide.md#hanging-knee-and-leg-raises) | Knees | 무릎 위로 (knees up) |
| [Hanging leg raise](public-docs/en/anatomy-guide.md#hanging-knee-and-leg-raises) | Ankles | 다리 위로 (legs up) |

- **Isolate a muscle** — Select it, choose **선택만 보기** (Isolate) and move the slider. **주변 복원** restores surrounding structures.
- **Start from a body region** — Open **더 보기 → 상세 지도 열기** (More → Detailed atlas). Choose a structure and open a related exercise. The top-left arrow returns to the atlas.
- **Explore other views** — The app also includes [muscle depth comparisons](public-docs/en/anatomy-guide.md#detailed-atlas-and-muscle-depth), [injury examples](public-docs/en/anatomy-guide.md#injury-examples) and [calf and ankle views](public-docs/en/anatomy-guide.md#calf-and-ankle-details).

## Bundled and optional content

Each exercise follows a predefined path. The atlas has 376 surfaces and the detailed right leg has 34. We checked desktop, tablet and phone layouts. Performance on physical tablets and phones remains unverified.

**Separate data is required** to compare two conditions, save exercise clips to favorites or control the elbow and wrist directly. You can change squat depth in the bundled viewer. [Side-by-side squats](public-docs/en/anatomy-guide.md#comparing-squat-depths) require compatible clips. The catalog of 14 exercises across 28 conditions and its clips are separate from the repository. [Connect a catalog](public-docs/en/anatomy-guide.md#connecting-an-exercise-catalog) · [Wrist demo at 16°](public-docs/en/anatomy-guide.md#wrist-and-forearm)

Attachments and deformation are illustrative approximations. Some surfaces may overlap or have gaps. Angles describe the model's range. The app does not measure individual range of motion, muscle activation or force. External anatomical review and validation of learning or clinical outcomes remain outstanding.

## How the movements work

- **Playback and dragging** — The [full-body player](apps/web/src/anatomy/fullBody/FullBodyPlayer.tsx) uses one cycle position for both. When the bar passes the same height twice, the [height control](apps/web/src/anatomy/fullBody/cycle.ts) finds the time that matches the current ascent or descent.
- **Support and equipment** — [Squats and deadlifts](apps/web/src/anatomy/fullBody/standingRig.ts) use both feet as reference points. [Hanging movements](apps/web/src/anatomy/fullBody/hanging.ts) reposition the body to keep the midpoint between the hands on the bar.
- **Bones and muscles** — The [surface code](apps/web/src/anatomy/fullBody/bindSurface.ts) moves bones as rigid objects and changes muscle shape by blending transforms with different weights at each vertex.

The web app uses React, TypeScript and Three.js with Vite. Optional [typed questions](public-docs/en/anatomy-guide.md#scene-questions-and-the-local-model) about catalog clips use Python, FastAPI and a local model.

[User guide](public-docs/en/anatomy-guide.md) · [Build and test](public-docs/en/development.md) · [Create movements and clips](public-docs/en/anatomy-authoring.md) · [Model sources and conversion](public-docs/en/anatomy-assets.md)

## Visual credits and licenses

- [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). We selected and converted Release 4.0 surfaces and adjusted some contours and attachments. The full-body montage combines cropped app views of joint motion and muscle deformation, resampled to a common cycle length. The hanging exercises use additional approximate latissimus dorsi surfaces. The home and knee views are app screenshots. The wrist demo uses 30 bones and five muscles from the right arm and hand. We adjusted bone positions and muscle surfaces, rebuilt parts of a tendon and animated wrist flexion and extension. The GIF and still show a crop of the app’s joint controls. [Asset conversion and sources](public-docs/en/anatomy-assets.md)
- The separate catalog squat uses quadriceps, common tendon and patellar ligament surfaces from [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7) by Jeevaraaj N Vivekanandan and Juliana Binti Usman. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The surfaces were simplified and their contours and motion adapted to bones from another specimen.
- We used annotations from Gauthier Kervyn’s [Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0](https://github.com/Z-Anatomy/Models-of-human-anatomy#license) to locate or check selected attachments in the two calf starting poses, heel raises, elbow flexion and the separate catalog squats. Z-Anatomy credits Kousaku Okubo’s original model as BodyParts3D - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). Files obtained directly from DBCLS use CC BY 4.0 under its [official correction](https://dbarchive.biosciencedbc.jp/update_histories/181).
- The separate trunk bending and rotation demos use simplified Z-Anatomy muscle, bone and cartilage surfaces with adjusted positions and attachments. The combined models for these two exercises are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

In the full-body explorer, open **더 보기 → 출처와 라이선스** (More → Credits and licenses) for [asset credits](http://127.0.0.1:5173/licenses.html) and [full web library notices](http://127.0.0.1:5173/third-party-licenses.txt). Include both `licenses.html` and `third-party-licenses.txt` from `apps/web/dist` when distributing the web build.

The project's own code has no designated public license. Third-party assets and libraries retain their respective terms.

<details>
<summary>Icon notices for app screenshots · Lucide / Feather</summary>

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
