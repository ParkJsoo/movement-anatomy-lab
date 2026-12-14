# Movement Anatomy Lab

[한국어](README.md) · [Quick start](#quick-start) · [Anatomy guide](public-docs/en/anatomy-guide.md) · [VO₂ lab](public-docs/en/vo2.md)

A 3D anatomy tool for coaches and movement professionals. Find a muscle on the full-body model, pause an exercise and trace how muscles, tendons and bones connect.

**What changes when you select a different muscle without moving the elbow?**

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="public-docs/media/elbow.png">
  <img src="public-docs/media/elbow.gif" alt="The right elbow flexes 64 degrees from its starting pose. Selection switches from the long head of biceps to the lateral head of triceps before the elbow extends.">
</picture>

The right elbow flexes 64° from its starting pose and pauses. As the selection switches from the long head of the biceps to the lateral head of the triceps, the bones stay in place. Teal marks the selected structure. The bold arrow shows the action the muscle assists, switching from flexion to extension. [Still image](public-docs/media/elbow.png)

> **The default installation** includes the full-body atlas and a detailed right leg. Both GIFs show the app running with separate exercise data. The demo catalog and motion files are not included in the repository. The interface is in Korean.

## Find a muscle on the body

| Full-body explorer | Long head of the right biceps |
| --- | --- |
| [![Default front view with controls for the structure list and layers](public-docs/media/atlas.png)](public-docs/media/atlas.png) | [![Close-up of the upper arm with the selected long head highlighted in teal](public-docs/media/biceps.png)](public-docs/media/biceps.png) |

Open **구조 목록** (Structures), search for `오른쪽 위팔두갈래근 긴갈래` and select the result. Once the view zooms in, rotate the model to follow the muscle toward the shoulder. Open **구조 자세히 보기** (Structure details) and choose **선택만 보기** (Isolate) to see just the long head. To see through a muscle that blocks your view, select that muscle and choose **반투명** (Translucent).

## Compare two squat depths

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="public-docs/media/squat.png">
  <img src="public-docs/media/squat.gif" alt="Side views of a shallow squat and a deep squat moving through the same phases with the right kneecap marked in both views.">
</picture>

The shallow squat is on the left and the deep squat is on the right. In the [still image at the bottom of the squat](public-docs/media/squat.png), use the kneecap as a reference to compare the angle of the thigh and the height of the pelvis.

With compatible data, open **스쿼트** (Squat) and choose **오른쪽 무릎뼈** (Right kneecap) under **구조 찾기** (Find structure). Turn on **두 조건 비교** (Compare), choose **옆** (Side) and select **최저점** (Bottom) under **단계 이동** (Jump to phase).

**장면 저장** (Save scene) lets you reopen the frame, selection, camera view and comparison in the same browser. Exercise favorites exclude manually adjusted joint angles.

## Quick start

Use Node.js 22.12 or newer and npm. Run these commands from the repository root.

```sh
npm --prefix apps/web ci
npm --prefix apps/web run dev
```

[Open the full-body explorer](http://127.0.0.1:5173/anatomy) · [Open the detailed atlas](http://127.0.0.1:5173/anatomy/atlas)

Anatomy exploration runs without the Python API. The root route `/` opens the [oxygen uptake lab](public-docs/en/vo2.md), which needs the API for calculations in the browser.

| Feature | Required data |
| --- | --- |
| Rotate, search, toggle layers, compare muscle depth and explore injury examples | Bundled full-body atlas with 376 surfaces |
| Isolate calf and ankle structures, read heel raise phase notes and view physiology diagrams | Bundled right leg with 34 surfaces |
| Play exercises, compare phases and save favorites | [Separate exercise catalog and clips](public-docs/en/anatomy-guide.md#connecting-an-exercise-catalog) |
| Manipulate the right elbow or wrist, set a fingertip target and compare loads | Compatible [elbow](apps/web/src/anatomy/elbowPose.ts) or [wrist](apps/web/src/anatomy/wristPose.ts) clip versions for the chosen feature |

If you have compatible exercise data, set `VITE_ANATOMY_STUDIES_URL` to the catalog URL when starting the web server. The catalog used for these demos covers 14 exercises across 28 conditions.

## How the 3D scenes work

```mermaid
flowchart LR
    A["Full-body GLB · Leg JSON"] --> B["React · TypeScript"]
    C["External exercise catalog"] --> D["Clip version · SHA-256 checks"]
    D --> B
    B --> E["Three.js viewer"]
    B <--> F["Browser favorites"]
```

- **Surfaces and attachments** · The [atlas converter](scripts/build-body-atlas.py) maps structure IDs and names to surfaces. The [Blender tools](public-docs/en/anatomy-authoring.md) let authors edit attachment regions, joint frames and contact surfaces on the right leg and export poses. Each exercise requires separate deformation work.
- **Joints and muscles** · The [elbow model](apps/web/src/anatomy/elbowPose.ts) rotates the forearm and hand bones around the joint axis and interpolates muscle surfaces between authored poses. The [player](apps/web/src/anatomy/motion.ts) matches relative progress within each phase of the two clips.
- **Saving and restoring** · [Scene validation](apps/web/src/anatomy/motionScene.ts) checks the asset, clip and explanation versions along with the selection. Restoration stops if the matching data is unavailable.

Vite builds the web app. A separate Python and FastAPI service handles VO₂ calculations and optional [scene questions](public-docs/en/anatomy-guide.md#scene-questions-and-the-local-model).

## Checks and limitations

```sh
npm --prefix apps/web test
npm --prefix apps/web run build
```

[Browser tests](public-docs/en/anatomy-guide.md#browser-tests) cover selection, restoration and error handling. Some tests require compatible exercise data. Simulated screen sizes cannot establish performance on physical phones or tablets.

Attachments and deformation are illustrative approximations. Some surfaces may overlap or have gaps. Angles describe the model's range. The app does not measure individual range of motion, muscle activation or force. External anatomical review and validation of learning or clinical outcomes remain outstanding.

## Visual credits and licenses

- [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Selected and converted Release 4.0 surfaces with adjustments to some contours, attachments, tendon paths and motion. [Asset conversion and sources](public-docs/en/anatomy-assets.md)
- The squat uses quadriceps, common tendon and patellar ligament surfaces from [A Three-Dimensional Lower Extremity Musculoskeletal Geometry Model of An Asian Male](https://doi.org/10.22452/RD/5T6TZ7) by Jeevaraaj N Vivekanandan and Juliana Binti Usman. Universiti Malaya Research Data Repository, 2026, v1.3, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The surfaces were simplified and their contours and motion adapted to bones from another specimen.
- Attachment annotations by [Z-Anatomy contributors](https://www.z-anatomy.com/) served as a cross-check for selected attachment sites in the elbow and squat demos. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The project's own code has no designated public license yet.
