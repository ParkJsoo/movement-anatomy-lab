# Movement Anatomy Lab

[한국어](README.md) · [Demo](#demo) · [Engineering challenges](#engineering-challenges) · [Quick start](#quick-start)

**Rotate a moving 3D body, zoom in on a muscle or bone and change the pose yourself.**

Choose **운동 찾기** (Find exercises) on the home screen or type an exercise name and press Enter. Drag the pelvis up in a [pull-up](public-docs/en/anatomy-guide.md#pull-ups-and-scapular-pull-ups). Lower the bar toward the chest in the [bench press](public-docs/en/anatomy-guide.md#full-body-bench-press), lift the bar in the [deadlift](public-docs/en/anatomy-guide.md#full-body-deadlift) or drag the hip to set the depth of the [squat](public-docs/en/anatomy-guide.md#full-body-squat).

## Demo

**Compare two muscles at 16° of wrist flexion.** Watch the hand stay still as the teal highlight moves to the other muscle and the bold arrow switches from flexion to extension.

> The default installation includes the full-body squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise and hanging leg raise, the atlas and a detailed right leg model. This recording shows the Korean interface with separate wrist data loaded. The repository does not include the exercise catalog or clips.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="public-docs/media/wrist.gif">
    <img src="public-docs/media/wrist.png" width="400" alt="Right wrist held at 16° of flexion with the extensor carpi radialis longus in teal and the bold arrow pointing toward the back of the hand.">
  </picture>
</p>

[Watch the GIF · 705 KB](public-docs/media/wrist.gif) · [Still at 16°](public-docs/media/wrist.png) · [Visual credits and licenses](#visual-credits-and-licenses)

1. In the full-body explorer, select 오른쪽 손배뼈 (right scaphoid) in **구조 목록** (Structures). Open **오른쪽 손목 움직이기** (Move the right wrist) and select **노쪽손목굽힘근** (flexor carpi radialis).
2. Drag the ring on the hand to **16° 굽힘** (16° of flexion). For 1° steps, focus the ring and press the Up arrow.
3. Under **같은 자세에서 구조 바꾸기** (Switch structures in the same pose), select **긴노쪽손목폄근** (extensor carpi radialis longus). The bold arrow shows the direction the muscle assists. Neither color nor arrow size measures muscle activity or force.

## Key features

- **Joint controls** · Hold the right elbow or wrist at a chosen angle to inspect muscle attachments and paths. For a fingertip target, the model calculates the flexion angles of both joints.
- **Scene restoration** · Exercise favorites reopen the frame, selection, camera view and comparison in the same browser. Manually adjusted joint angles are temporary.

### Follow a structure from the atlas into an exercise

| Full-body explorer | Long head of the right biceps |
| --- | --- |
| [![Default front view with controls for the structure list and layers](public-docs/media/atlas.png)](public-docs/media/atlas.png) | [![Close-up of the upper arm with the selected long head highlighted in teal](public-docs/media/biceps.png)](public-docs/media/biceps.png) |

Search by name or select a surface on the full-body atlas. Teal marks the selected structure. If an exercise maps that structure’s ID to its model, the player keeps it selected. Where available, phase notes highlight what to observe and link to the source.

### Compare two variations at the same phase

With the squat clips loaded, turn on **두 조건 비교** (Compare both variations), then choose **단계 이동 → 최저점** (Jump to phase → Bottom). Both squats pause at their respective lowest positions. Select the right kneecap and use the side view to compare thigh angle and pelvic height.

With compatible exercise data, choose a topic under **비교 질문** (Comparison questions) to open both conditions at the same phase. In the heel raise, **근육과 힘줄** follows the soleus and Achilles tendon during descent. **힘줄과 뼈** follows the tendon and heel bone. Elbow flexion and squats also have guided comparisons. Saving the scene keeps the question, its limitations and the adjusted view. The close-ups are for visual inspection and cannot measure attachment area or force.

At the bottom, open **운동 단계 → 다른 단계의 생리 설명** (Movement phases → Physiology from other phases) to read about the descent or ascent while keeping the pose. Select **운동 장면으로 돌아가기** (Return to exercise) to see both models again.

## Engineering challenges

### 1. Returning to the same elbow pose from either direction

Flexion and extension can run at different speeds, so frame numbers alone are a poor guide to joint angle. The [elbow model](apps/web/src/anatomy/elbowPose.ts) centers the ulna vertices and fits their rotation by least squares. The forearm and hand bones rotate around the joint axis. [Cubic Hermite interpolation](apps/web/src/anatomy/angularSamples.ts) reconstructs muscle surfaces between poses sampled at uneven angle intervals.

[Tests with a synthetic clip](apps/web/src/anatomy/elbowPose.test.ts) check the angles of all 121 frames and sample coordinates on five muscle surfaces after reversing direction and returning to the same angle.

### 2. Handling a fingertip target beyond reach

In a side view of the palm-up right arm model, wrist flexion shortens the projected distance from the elbow to the center of the middle finger's distal phalanx. The [inverse kinematics solver](apps/web/src/anatomy/handIK.ts) uses bisection to recover wrist flexion from that distance. It then subtracts the wrist's contribution to the target direction to find elbow flexion.

If the target is out of reach, the solver prioritizes direction and the viewer marks the target and modeled fingertip separately. A [browser test](apps/web/anatomy-e2e/handTarget.spec.ts) drags the target out of reach and back, checking that the elbow returns to 35° and the wrist to 13°.

### 3. Matching phases across clips of different lengths

The same frame number can fall on the way down in one clip and on the way up in another. The [player](apps/web/src/anatomy/motion.ts) maps progress within the current phase to the corresponding phase in the other clip. In a [synthetic example with 30 and 37 frames](apps/web/src/anatomy/motion.test.ts), the player pairs the start of phase three at indices 14 and 7, and the end at 19 and 9. Frame indices start at zero.

### 4. Keeping a saved pose paired with its original explanation

Changing phase boundaries or notes can change the meaning of a saved frame. [Scene restoration](apps/web/src/anatomy/motionScene.ts) checks the asset, motion and explanation versions of both clips, consulting registered archives if necessary. If no edition matches or the [archive catalog fails its hash check](apps/web/src/anatomy/motionArchive.test.ts), the app stops loading and keeps the saved scene intact.

## Architecture

```mermaid
flowchart LR
    A["Full-body GLB · Leg JSON"] --> B["React · TypeScript"]
    C["External exercise catalog"] --> D["Clip version · SHA-256 checks"]
    D --> B
    B --> E["Three.js viewer"]
    B <--> F["Browser favorites"]
```

- **Full-body movements** · The [registration and implementation guide](public-docs/en/anatomy-authoring.md#adding-a-full-body-3d-movement) explains how to connect joint and muscle motion to the shared player. The squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise and hanging leg raise share a full-body model.
- **Authoring** · The [Python converter](scripts/build-body-atlas.py) maps structure IDs and names to atlas surfaces. The [Blender tools](public-docs/en/anatomy-authoring.md) let authors edit attachment regions, joint frames and contact surfaces on the right leg and export poses. Each exercise requires its own deformation work.
- **Runtime** · The web app uses Vite for builds and renders 3D scenes in the browser. A Python and FastAPI service handles optional [scene questions](public-docs/en/anatomy-guide.md#scene-questions-and-the-local-model).

## Quick start

Use Node.js 22.12 or newer and npm. Run these commands from the repository root.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

The [full-body explorer](http://127.0.0.1:5173/) opens at the root URL. The existing `/anatomy` link opens the same map. Both the map and the [detailed atlas](http://127.0.0.1:5173/anatomy/atlas) work without the Python API.

If you have compatible exercise data, set `VITE_ANATOMY_STUDIES_URL` to the [catalog URL](public-docs/en/anatomy-guide.md#connecting-an-exercise-catalog) when starting the server.

`npm --prefix apps/web run build` creates a static anatomy viewer. In `npm --prefix apps/web run preview`, the root route `/` opens the full-body explorer. The static build verifies the [bundled files](apps/web/static-files.json). Separate exercise catalogs, typed questions and API forwarding are available only on the development server above. With Playwright Chromium installed, run `npm --prefix apps/web run test:static` to check the static viewer.

### Preview a filtered demo

Each `npm --prefix apps/web run build:demo` creates a new `apps/web/build/demo-<id>/site` with the full-body map, original right leg and notices. It excludes calf starting poses, injury examples, default fallback images and archived editions. The adjacent `inventory.json` records file sizes and SHA-256 hashes outside the site.

If you have the separate files, set `DEMO_WRIST_DIR` in the build process to the absolute path of the folder containing the source catalog. Only wrist flexion and extension, their phase images and explanations from the [pinned edition](apps/web/demoPolicy.ts) are added. These files are not in the repository. A version or checksum mismatch stops the build. Searches stay in the tab and favorites are saved in the browser.

Replace `<id>` below with the value printed by the build. The test uses Playwright Chromium and a temporary loopback server. Preview at `http://127.0.0.1:5173/`.

```sh
npm --prefix apps/web run test:demo -- build/demo-<id>
npm --prefix apps/web run preview -- --outDir build/demo-<id>/site
```

## Scope and limitations

| Availability | Content and requirements |
| --- | --- |
| Bundled | Full-body squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise and hanging leg raise playback and direct control (WebGL 2), full-body atlas with 376 surfaces, detailed right leg with 34 surfaces, muscle depth comparisons, injury examples and heel raise phase notes |
| Separate exercise data | The full exercise catalog covers 14 exercises across 28 conditions. Playback and comparison require clips. Direct manipulation requires compatible versions of the right [elbow](apps/web/src/anatomy/elbowPose.ts) or [wrist](apps/web/src/anatomy/wristPose.ts) clips. |
| Platform | Korean-language web interface checked at desktop, tablet and phone screen sizes. Performance on physical tablets and phones remains unverified. |

With compatible wrist clips loaded, choose **별도 모형에서 조작** in the wrist deviation exercise. In comparison view, the button shows the last selected condition. The flexion and extension model opens at the selected condition’s hand angle and highlights the selected structure. Carpal alignment and tendon paths differ between the two models. Choose **원래 장면으로** to return to the paused exercise.

Attachments and deformation are illustrative approximations. Some surfaces may overlap or have gaps. Angles describe the model's range. The app does not measure individual range of motion, muscle activation or force. External anatomical review and validation of learning or clinical outcomes remain outstanding.

## Documentation and credits

[Anatomy guide](public-docs/en/anatomy-guide.md) · [Asset conversion](public-docs/en/anatomy-assets.md) · [Blender authoring](public-docs/en/anatomy-authoring.md)

Run `npm --prefix apps/web test` for web unit tests and `npm --prefix apps/web run build` for a production build. Some [browser tests](public-docs/en/anatomy-guide.md#browser-tests) require separate exercise data.

Run `python3 -I -B scripts/check_security.py` with Python 3.11+ to check the Git index for sensitive files and dependency lock consistency offline. To run it before each commit, first check for existing hooks, then use `git config --local core.hooksPath .githooks`. Check a web build separately with `python3 -I -B scripts/check_security.py --dist apps/web/dist`. These checks do not query vulnerability databases.

CI runs `python3 -I -B scripts/check_security.py --python-advisories` before installation. After the index checks pass, this option uses the authenticated GitHub CLI (`gh`) to send package names and versions from the Python lock file and build requirements to GitHub. CI stops if a GitHub-reviewed advisory applies or if the lookup fails. Withdrawn advisories are excluded.

Before installing web dependencies, CI checks the lockfile against [npm advisories](https://docs.npmjs.com/cli/v11/commands/npm-audit/). The command below overrides offline mode and sends package names and versions, including development, optional and peer dependencies, to the official npm registry. A `high` or `critical` finding or a failed lookup stops verification.

```sh
cd apps/web
npm audit --package-lock-only --include=dev --include=optional --include=peer --ignore-scripts --offline=false --audit-level=high --registry=https://registry.npmjs.org
```

In addition to pushes and pull requests, [full verification](.github/workflows/verify.yml) is scheduled on the default branch every Monday at 00:27 UTC (09:27 Korea time). [GitHub scheduled runs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can be delayed, and GitHub can disable schedules in public repositories after 60 days of inactivity.

### Visual credits and licenses

- [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). We selected and converted Release 4.0 surfaces and adjusted some contours and attachments. The wrist demo uses 30 bones and five muscles from the right arm and hand. We adjusted bone positions and muscle surfaces, rebuilt parts of a tendon and animated wrist flexion and extension. The GIF and still show a crop of the app’s joint controls. [Asset conversion and sources](public-docs/en/anatomy-assets.md)
- The separate catalog squat uses quadriceps, common tendon and patellar ligament surfaces from [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7) by Jeevaraaj N Vivekanandan and Juliana Binti Usman. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The surfaces were simplified and their contours and motion adapted to bones from another specimen.
- We used annotations from Gauthier Kervyn’s [Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0](https://github.com/Z-Anatomy/Models-of-human-anatomy#license) to locate or check selected attachments in the two calf starting poses, heel raises, elbow flexion and the separate catalog squats. Z-Anatomy credits Kousaku Okubo’s original model as BodyParts3D - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). Files obtained directly from DBCLS use CC BY 4.0 under its [official correction](https://dbarchive.biosciencedbc.jp/update_histories/181).
- The separate trunk bending and rotation demos use simplified Z-Anatomy muscle, bone and cartilage surfaces with adjusted positions and attachments. The combined models for these two exercises are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

In the full-body explorer, open **더 보기 → 출처와 라이선스** (More → Credits and licenses) for [asset credits](http://127.0.0.1:5173/licenses.html) and [full web library notices](http://127.0.0.1:5173/third-party-licenses.txt). Include both `licenses.html` and `third-party-licenses.txt` from `apps/web/dist` when distributing the web build.

The project's own code has no designated public license. Third-party assets and libraries retain their respective terms.

<details>
<summary>Icon notices for the wrist demo · Lucide / Feather</summary>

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
