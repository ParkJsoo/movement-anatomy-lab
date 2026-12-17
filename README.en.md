# Movement Anatomy Lab

[한국어](README.md) · [Quick start](#quick-start) · [User guide](public-docs/en/anatomy-guide.md)

**Movement Anatomy Lab is a 3D web app that shows how muscles and bones move during exercise.**

Where does the kneecap go as a squat gets deeper? The project brings the whole-body movement you see in an exercise video and the individual structures you see in an anatomy atlas into the same scene.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/full-body.gif">
    <img src="public-docs/media/full-body.png" width="1000" alt="From left to right, a squat, a deadlift, a bench press and a pull-up. Green handles mark where to drag.">
  </picture>
</p>

[Squat · Deadlift · Bench press · Pull-up](public-docs/media/full-body.gif) · [Still image](public-docs/media/full-body.png)

This montage fits one cycle of each movement into the same time span. The app shows one exercise at a time.

## From a full squat to a single bone

The camera can track a single bone through a squat. With the surrounding muscles translucent, you can raise and lower the pelvis and see how the kneecap moves from different angles.

| Full-body atlas | Right kneecap at the bottom of a squat |
| --- | --- |
| [![Body map with the exercise search field and directory button](public-docs/media/home.png)](public-docs/media/home.png) | [![Right kneecap in close-up with the pelvis handle on the left](public-docs/media/knee.png)](public-docs/media/knee.png) |

The app includes **seven full-body exercises**. Alongside the four shown above are the scapular pull-up, hanging knee raise and hanging leg raise. The atlas also lets you compare superficial and deeper muscles and find exercises by body region.

## Technical highlights

During a deadlift, the bar passes the same height twice. The app remembers whether the bar was rising or falling. If you adjust its height mid-movement and resume playback, the bar continues in the original direction.

The browser moves bones along exercise-specific joint paths and reshapes muscle surfaces in real time.

**Tech stack**　TypeScript · React · Three.js · Vite

## Quick start

Use Node.js 22.12 or later, npm and a browser with WebGL 2. Run from the repository root.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

[Open the local app](http://127.0.0.1:5173/) · [View the squat](http://127.0.0.1:5173/?motion=squat)

The interface is in Korean. All seven exercises are bundled. Comparing conditions and controlling the elbow or wrist directly require an [exercise catalog and clips](public-docs/en/anatomy-guide.md#connecting-an-exercise-catalog) that are separate from this repository.

The model illustrates approximate movement. It does not measure muscle activation or force. External anatomical review and clinical validation are still pending.

[User guide](public-docs/en/anatomy-guide.md) · [Implementation and builds](public-docs/en/development.md) · [Movement authoring](public-docs/en/anatomy-authoring.md) · [Model sources](public-docs/en/anatomy-assets.md)

## Visual credits and licenses

[BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The full-body demo uses adapted poses and muscle surfaces.

The project's own code has no designated public license. Third-party assets and libraries retain their respective terms.

<details>
<summary>Model credits and modifications</summary>

- We selected and converted Release 4.0 surfaces and adjusted some contours and attachments. The full-body montage combines cropped app views of joint motion and muscle deformation, resampled to a common cycle length. The hanging exercises use additional approximate latissimus dorsi surfaces. The home and knee views are app screenshots. The wrist demo uses 30 bones and five muscles from the right arm and hand. We adjusted bone positions and muscle surfaces, rebuilt parts of a tendon and animated wrist flexion and extension. The GIF and still show a crop of the app’s joint controls. [Asset conversion and sources](public-docs/en/anatomy-assets.md)
- The separate catalog squat uses quadriceps, common tendon and patellar ligament surfaces from [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7) by Jeevaraaj N Vivekanandan and Juliana Binti Usman. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The surfaces were simplified and their contours and motion adapted to bones from another specimen.
- We used annotations from Gauthier Kervyn’s [Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0](https://github.com/Z-Anatomy/Models-of-human-anatomy#license) to locate or check selected attachments in the two calf starting poses, heel raises, elbow flexion and the separate catalog squats. Z-Anatomy credits Kousaku Okubo’s original model as BodyParts3D - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). Files obtained directly from DBCLS use CC BY 4.0 under its [official correction](https://dbarchive.biosciencedbc.jp/update_histories/181).
- The separate trunk bending and rotation demos use simplified Z-Anatomy muscle, bone and cartilage surfaces with adjusted positions and attachments. The combined models for these two exercises are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

In the full-body explorer, open **더 보기 → 출처와 라이선스** (More → Credits and licenses) for [asset credits](http://127.0.0.1:5173/licenses.html) and [full web library notices](http://127.0.0.1:5173/third-party-licenses.txt). Include both `licenses.html` and `third-party-licenses.txt` from `apps/web/dist` when distributing the web build.

</details>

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
