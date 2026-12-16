# Anatomy explorer and exercise playback

[한국어](../ko/anatomy-guide.md) · [Movement Anatomy Lab](../../README.en.md)

The bundled models include the full-body squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise and hanging leg raise, the atlas and the detailed right leg. Other exercise playback, two-condition comparisons and direct elbow and wrist controls require separate compatible data.

## Getting started

With Node.js 22.12 or newer, run these commands from the repository root. Anatomy exploration does not require the Python API.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

If WebGL 2 is unavailable, direct joint manipulation renders the same 3D surfaces on the CPU. Lighting and transparency are simplified and interaction may be slower. Other views offer reference images and structure lists where available. If the problem persists in Chrome, check graphics acceleration in Settings → System. Save your work before changing settings and restarting the browser.

Drag the body to rotate it in the [anatomy explorer](http://127.0.0.1:5173/) or select a structure to zoom in. Use **구조 목록** (Structures) to search by name or area and **표시층** (Layers) to hide muscles or bones. The information button opens links to the detailed map and the calf and ankle explorer. The interface is in Korean.

With compatible exercise data, tap near the elbow or wrist on the body, or choose the right brachialis or scaphoid from **구조 목록** (Structures). The selection panel offers **오른쪽 팔꿈치 움직이기** (Move right elbow) or **오른쪽 손목 움직이기** (Move right wrist) for the corresponding region. The default side view of the elbow marks the midpoint (37.5°) and endpoint (75°) along the dotted path. These angles describe the model’s range of motion. Drag the wrist handle and release it, then tap the back of the upper arm or choose a muscle from the list. If you opened the joint from a selected region, use **선택 부위로** to return to it.

Search or use **운동 찾기** (Find exercises). If the selected structure is linked to the exercise model, open it under **이 구조가 보이는 운동** to keep the selection. In an exercise, tap a structure to select it, drag the model to rotate it and use the playback slider to change the pose. **전신으로** takes you to the original full-body screen, where you can access favorites or return to the exercise. Without WebGL 2 the full body is a reference image and supported joints remain interactive using CPU rendering.

**선택 구조 확대** (Zoom to selection) and **관절 확대** (Zoom to joint) track the target at a consistent scale across a cycle in supported exercises. Comparison fits both poses at matching phases. Zoom or pan manually to stop tracking.

Use browser Back to close a joint opened from the home screen and Forward to reopen it. The page temporarily remembers the angle and selection for the default palm-up elbow pose. Reloading starts at the home screen.

### Calf and ankle details

Open the [calf detail view](http://127.0.0.1:5173/anatomy?area=calf) and switch between **서서 · 무릎 폄** (standing, knee extended) and **앉아서 · 무릎 굽힘** (seated, knee flexed). Each model shows the start of its heel raise.

1. Choose **힘줄 연결 확대** (zoom to tendon) to hide superficial muscles and trace the soleus through the Achilles tendon to the calcaneus. **앞발과 뒤꿈치 보기** (forefoot and heel) selects the first metatarsal and shows the foot from the side. Bone positions alone cannot establish sole contact or pressure.
2. Search 34 structures by Korean or English name, or select a surface. Toggle bones, superficial muscles, deep muscles and tendons, or isolate one structure. Color identifies the selection. Drag and scroll to adjust the camera, then use **전체 맞춤** (fit all).
3. Selecting a phase changes only the explanation. Closing the physiology diagram preserves the selection, camera and layers. **정적 장면 저장** (save static scene) stores one current pose in this browser. Access an older save separately via **이전 저장용 원본 모델 열기** (open original model). Asset, exercise or explanation version mismatches prevent restoration and preserve the save.
4. With a matching catalog and a selected structure, **이 자세로 운동 열기** (open exercise in this pose) takes you to playback with the same pose and structure. The default installation includes both static poses and explanations. Without WebGL2, you can use pose-specific images, structure lists and explanations.

After local installation, exploration uses bundled assets without an external network connection. Opening source links requires internet access. The source is BodyParts3D Release 4.0. See [asset rights, conversion, and rebuilding](anatomy-assets.md). The surfaces and connection explanations have not passed human anatomical or movement review, and no learning or clinical effectiveness is claimed.

The [authoring guide](anatomy-authoring.md) covers editing attachment regions, joint frames, and contact proxies in Blender and capturing phase surfaces from the saved source. This tool does not automatically generate a reviewed movement clip.

## Detailed atlas and muscle depth

Open the [body map](../../apps/web/src/anatomy/BodyAtlas.tsx) at `/anatomy/atlas`. Search by Korean, English or traditional Korean names. Try “대둔근” or “gluteus maximus”, choose a side and use **선택 구조 확대** (Zoom to selection) or **선택만 보기** (Isolate). Select a region or structure and toggle bones, muscles, tendons and retinacula. This static model locates selected structures. Exercise comparison links depend on the connected catalog. [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). We selected 269 base surfaces, 94 additional muscle surfaces and 13 intervertebral discs from the reduced 4.0 source and converted the coordinate system and format. To avoid self-intersections in the source, we simplified the width and contours of five discs from T5–T6 to T9–T10 to fit the adjacent vertebral surfaces. Both heads of the right flexor carpi ulnaris use fitted contours and attachments (`scripts/assets`). The left surfaces mirror these meshes. The ligaments beyond the pisiform are omitted. We removed 20 detached triangles on the opposite side of the right sternocleidomastoid mesh. Rebuild the GLB with `python3 scripts/build-body-atlas.py --source-dir SOURCE_DIR` using the folder containing the source archive and both IS-A tables. Add `--additional` to the same command to build `body-extra.glb` for the body map. If the extra file cannot load, the base map remains available.

For supported muscles, open **기시·정지와 기능** (Attachments and function) to see the main attachments, general actions and source. Movement phases have separate observations.

Use **근육 깊이** (Muscle depth) to choose a region or search for a structure and select **겉과 속 비교** (Compare layers). Switch sides or make the outer muscles translucent. Depth is relative to the muscles in each group. Choose **주변 구조 보기** (Show surroundings) to return to the surrounding bones and muscles.

On the atlas or in a movement, select a structure and choose **반투명** (Translucent) to pick a structure underneath it. Choose **이 구조 숨기기** (Hide this structure) to hide it. Select it again from the list or use **개별 표시 복원** (Reset individual visibility) to restore it. Saved movement scenes retain these settings.

Select a structure on the detailed map and open a related full-body exercise to follow it. Use the top-left arrow to return to the map or list you came from.

With an [indexed catalog](anatomy-authoring.md), the detailed map also offers **이 구조가 보이는 비교 장면** (Comparison scenes showing this structure). In the exercise, select **전신에서 위치 보기** (Locate on the body map) and use the return button to revisit the paused pose. This list reflects which surfaces the model contains. Check the movement notes for muscle roles and phase-specific information.

## Injury examples

Open **부위로 보기** (By body area) in the exercise directory or **부상과 증상 살펴보기** (Injuries and symptoms) in the body map. Explore the shoulder (SLAP and rotator cuff tears), elbow (tennis elbow, golfer’s elbow and olecranon bursitis), wrist and hand (carpal tunnel syndrome, de Quervain’s tenosynovitis and mallet finger), lumbar spine (herniated disc), hip (trochanteric bursitis), knee (meniscus and ACL tears, patellar tendinopathy and prepatellar bursitis) and foot and ankle (Achilles tendinopathy, plantar fasciitis and lateral ankle sprain). Play the sequence or select **정상과 비교** (Compare with baseline). Drag or use the zoom buttons to move both views together. The Achilles view reduces overlap in copies of the tendon, soleus and both gastrocnemius heads. The lumbar view fits the top and bottom of the disc to the adjacent vertebrae. The mallet finger view adjusts the right middle finger’s distal phalanx and shows the tip bending as the extensor tendon separates. Orange marks the area to observe. Small gaps or overlaps may remain. The baseline is the model before the example change. Magnitude and speed are illustrative. These scenes cannot diagnose an individual. Each view links to its sources.

## Full-body controls

When you open a full-body exercise, the hints below the title show how to rotate and zoom and which body part or equipment to drag. Drag the green handle to change the pose or drag empty space to rotate the view. After the hints disappear, open **모형 정보** (Model information) to review the controls.

## Full-body squat

Select **스쿼트** in the home search field or search for “스쿼트” or “squat” to open the [3D scene](http://127.0.0.1:5173/?motion=squat). It uses WebGL 2 in development and standard static builds. Press Play if reduced motion is enabled. The separate demo build excludes this scene.

- Drag the hip handle vertically or focus it and press the up and down arrow keys. While following a structure, drag **골반** (Hip) on the left to adjust the pose. Drag empty space to rotate the view. If the handle is out of view or **선택만 보기** (Selection only) is on, drag the playback bar below to change the pose. **최저점** pauses at the bottom.
- Drag to rotate and use the wheel or pinch to zoom. Tap a surface and choose **따라가기** (Follow) or use **구조 찾기** (Find structure) to select “무릎뼈” (kneecap). The camera follows it during playback. Searching makes surrounding structures translucent. Use **선택만 보기** to isolate the selection or **표시층** to hide muscles.
- Select a thigh or hip muscle and choose **선택만 보기** to compensate for rotation of the femur or pelvis and compare changes in shape. **주변 복원** restores the surrounding anatomy and its motion.
- This scene deforms the existing BodyParts3D atlas surfaces in real time. Depth follows one squat path. Individual joints cannot move independently. Joint motion and muscle deformation are approximate and surfaces may overlap or separate. Teal indicates selection. The separate catalog squat comparison still opens in its original scene.

## Full-body deadlift

Search for “데드리프트” or “deadlift” to open the [conventional barbell deadlift with a double overhand grip](http://127.0.0.1:5173/?motion=deadlift). It uses the same WebGL 2 setup as the squat. Restricted demos exclude it.

- Pull up on the handle in the middle of the bar or focus it and use the up and down arrow keys. Choose **선 자세** (Standing) to pause at the top. The plates fade in side views to reveal the knees.
- Use **구조 찾기** to find “반힘줄근” (semitendinosus) or “큰볼기근” (gluteus maximus). Choose **선택만 보기** and drag the timeline to see changes in shape with the barbell and surrounding anatomy hidden.
- The scene deforms the existing BodyParts3D surfaces along a single path. The grip stays fixed. Muscles and bones may show local overlap or gaps. The model does not calculate load, force or muscle activation.

## Full-body bench press

Search for “벤치프레스” or “bench press” to open the [flat barbell bench press](http://127.0.0.1:5173/?motion=bench-press). It uses WebGL 2 on the development server and in the standard static build. The restricted demo excludes it.

- Drag the handle at the center of the bar down toward the chest or up to raise the bar. You can also focus the handle and use the up and down arrow keys. Choose **가슴 앞** (At the chest) to pause at the lowest position.
- Use **구조 찾기** to find 큰가슴근 (pectoralis major), 어깨세모근 (deltoid) or 위팔세갈래근 (triceps brachii) and drag the timeline. The bench and bar hide while following a structure. Use **선택만 보기** to isolate it or **전신 맞춤** to show the equipment again.
- The scene deforms BodyParts3D surfaces along a single path with fixed grip width and foot placement. Local gaps or overlaps may occur. The model does not calculate load, force or muscle activation.

## Pull-ups and scapular pull-ups

Search for “턱걸이” or “pull-up” to open the [pull-up](http://127.0.0.1:5173/?motion=pull-up). Drag the handle at the pelvis up to lift the body with both hands on the fixed bar. In a [scapular pull-up](http://127.0.0.1:5173/?motion=scapular-pull-up), the shoulders move through a short range with straight elbows.

Use **구조 찾기** to select 광배근 (latissimus dorsi), 등세모근 (trapezius) or 위팔두갈래근 (biceps brachii). The bar hides when following a structure. Choose **전신 맞춤** to return. Both latissimus surfaces are illustrations created for these movements and are absent from the base atlas. Local gaps and overlaps may occur. The model does not calculate activation or force.

## Hanging knee and leg raises

Drag the knee handle in the [hanging knee raise](http://127.0.0.1:5173/?motion=hanging-knee-raise) to lift bent knees. Drag the ankle handle in the [hanging leg raise](http://127.0.0.1:5173/?motion=hanging-leg-raise) to lift nearly straight legs. Rotate the model to compare the paths from the side.

The hands stay on the bar while the pelvis and trunk tilt together. Individual lumbar flexion and rectus abdominis contraction are not modeled. Hip and thigh muscle shapes are illustrative approximations. The viewer provides no muscle activation measurements.

## Finding exercises and selecting structures

Rotate the model and select a structure on it or with **구조 찾기** (Find a structure) to pause playback. Notes and references appear when available for the current phase. You can jump to other phases with notes. Muscles included in the model do not represent every muscle involved or a ranking of activation. Use **선택만 보기** (Isolate) or **전체화면** (Full screen) for a closer view. **부상과 증상** (Injuries and symptoms) opens a separate model. Select the **right long head of biceps brachii** in the body map or in an elbow flexion clip that includes this muscle to see the SLAP example at its shoulder attachment. **운동으로 돌아가기** (Return to exercise) preserves the paused frame, camera, selection and comparison. Regional links do not imply causation or risk.

In **운동 찾기** (Find exercises), **운동으로 보기** (By exercise) lists each exercise in one category. Pick a category to narrow the list or **전체** (All) to reset it. Select the squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise or hanging leg raise to open the full body. With comparison data connected, use the link under the squat entry to compare shallow and deep squats.

In **부위로 보기** (By area), choose one of 16 regions. On narrow screens, use the dropdown. Rotate the model, use **뼈만** (Bones only) to hide muscles, or choose a name in **구조 선택** (Select structure). Follow **상세 지도** (Detailed map) to explore the selected structure. An exercise can appear under several relevant regions. Select a structure and open a full-body exercise to follow it in motion. Comparison clips keep the selection when the edition has a matching structure link. The search term stays in place when switching views.

When the list includes both full-body and regional exercises, choose **전신 3D** (Full-body 3D) to see only full-body exercises. On phones, open **전체 운동** (All exercises) to choose a category. To browse all injury examples, choose **더 보기 → 부상과 증상** (More → Injuries and symptoms) on the home screen or search for “부상”.

Search the exercise list by name, alias (such as leg curl), body area or injury. For exercises indexed to the body map, search by structure in Korean, English or older terminology such as 상완이두근 or 대둔근. Exercises and injury topics appear separately. Exercise previews use phase images when provided by the catalog.

### Comparing squat depths

With compatible shallow and deep squat clips connected, open the [squat](http://127.0.0.1:5173/anatomy/studies?study=squat) and turn on **두 조건 비교** (compare both). Watch the descent from the side in **전체 자세** (full pose). At the bottom, switch between three views.

- **큰볼기근** (gluteus maximus) follows the muscle from behind. At a fixed window size, both panels use the same scale throughout the cycle.
- **무릎 앞** (front of the knee) centers the patella and shows the tendon above it and the ligament below.
- **발 지지** (foot support) frames the heel and forefoot. The brown line marks the starting ground reference. It cannot tell you how pressure or load is distributed.

All four buttons pause playback and keep the current frame and exercise conditions. They clear hiding, transparency and isolation and turn all layers back on. **전체 자세** also clears the selection.

## Direct joint controls

**팔꿈치 직접 움직이기** (Move the right elbow) requires a compatible palm-up motion pack. Search for “biceps brachii” in the exercise list, select a supported right-side structure on the body map, or open elbow flexion in the player. Press **팔꿈치 직접 움직이기** or open `/anatomy/studies?joint=elbow`. The first clip must match the [manifest hash and identifiers](../../apps/web/src/anatomy/elbowPose.ts). You must provide the motion files separately.

With both verified packs, switch between **손바닥 위** (palm up) and **엄지 위에 가까움** (near thumb up) at the same elbow angle. Each pose uses its own surfaces. The transition omits rotation between them. Selection, view and dimming are preserved.

Drag the wrist handle, ulna, radius, either biceps head, brachialis, brachioradialis or lateral triceps head. Release to hold the pose. Drag empty space to rotate the view and choose **옆에서 조작** (Side view) if the arc overlaps. Focus the wrist handle and use the arrow keys for 1° steps or Shift and arrows for 5° steps, or use the on-screen buttons. Switch structures at the same angle to see a thicker arrow for the direction a muscle assists. Faint bones show the end poses. The model holds the shoulder and forearm rotation fixed, with up to +75° of flexion from the starting pose. It cannot measure individual range, force or muscle activity. **원래 장면으로** (Return to original scene) restores the previous selection and paused pose. Manual changes to the angle are temporary.

### Load comparison and fingertip targets

Select **부하 비교** (Compare loads) to see two conditions at the same elbow or wrist flexion/extension pose. The [elbow example](http://127.0.0.1:5173/anatomy/studies?joint=elbow&load=compare) opens at 40° of model flexion. Compare movement, load direction or magnitude one at a time using the presets, or edit either column. Fingertip mode compares only the elbow with the current wrist angle held fixed. Comparison is hidden during forearm rotation and wrist deviation.

The assumed external load combines the turning effects of gravity and equipment. The comparison uses [rotational equilibrium](https://openstax.org/books/college-physics-2e/pages/9-6-forces-and-torques-in-muscles-and-joints) with other joints fixed, ignoring acceleration and passive tissue effects. The [muscle actions](https://openstax.org/books/anatomy-and-physiology-2e/pages/10-4-nervous-system-control-of-muscle-tension) illustrate possible group roles. The app does not measure or estimate [individual muscle forces or activation](https://pmc.ncbi.nlm.nih.gov/articles/PMC1357215/).

Open **손끝 목표** (Fingertip target) in the elbow view or at `/anatomy/studies?joint=reach`. Drag the ring or tap the green band in side view to combine elbow (0–75°) and wrist (0–26°) flexion. Fine-tune the target with the arrow keys or the direction and distance sliders. If the projected center of the middle finger’s distal phalanx cannot reach the target, the orange ring separates from the green point on the model. This model fixes the shoulder and forearm rotation and omits wrist-specific muscles and tendons.

### Wrist and forearm

**손목 직접 움직이기** (Move the right wrist) requires [both flexion and extension packs](../../apps/web/src/anatomy/wristPose.ts). Search for “손목” or “노쪽손목굽힘근”, select a right hand bone or supported muscle on the map, or open the wrist flexion and extension player. The direct link is `/anatomy/studies?joint=wrist`. Drag the handle, a muscle or a hand bone through neutral. The forearm stays fixed while the carpal bones move along distinct paths. The readout tracks the third metacarpal relative to neutral up to 26° in each direction. This model omits cartilage and independent finger motion and does not measure personal range of motion. Your saved exercise and playback position remain unchanged.

In **아래팔 돌리기** (Rotate forearm), start palm up with the elbow straight, turn up to 26° toward pronation and return. The ulna stays fixed while the radius and hand rotate together. In **좌우 기울이기** (Wrist deviation), move the right hand from neutral up to 12° toward the thumb or 18° toward the little finger. Drag the handle or a muscle. These paths are separate from flexion and extension. Switching back recalls the last angle for each path.

Select a muscle and press **부착과 경로 보기** (Show attachments and path). The dashed line follows the model surface, including hidden portions. Zoom in beside **1** or **2** to inspect the landmark and its connected structure. In this close-up, drag the model to orbit and use the lower slider to change the angle. Choose **전체 보기** (Full view) to drag the handle again. Some heads are shown only up to their junction with another head. The model approximates attachments and local deformation. It does not measure fiber orientation or tissue strain.

## Connecting an exercise catalog

The demo catalog and clips are not distributed with this repository. Replace the example URL with the compatible catalog you host and start the web server from the repository root.

Pass settings directly to the process starting the development server. The web app does not automatically load `.env` files. Use a trusted HTTPS URL, loopback HTTP URL or same-origin JSON path starting with `/`. Omit credentials, queries and fragments. All settings and files sent to the browser are readable.

```sh
VITE_ANATOMY_STUDIES_URL=https://example.org/catalog.json npm --prefix apps/web run dev
```

Once the server starts, open `/anatomy/studies` to browse the connected catalog. The body-area index provides separate links for static exploration and motion scenes. The player compares two 3D clips by phase, supports structure selection, zoom and isolation as well as layer selection, and reopens scenes with the same content versions.

When you open an exercise directly or follow a detailed map or phase link, the viewer loads 3D data for the selected condition first. Switching conditions, comparing the two, moving the wrist in both directions or checking a structure in the other condition for a question requires the remaining data. The viewer reuses verified data while the scene stays open.

If the first condition fails to load, retry or open the other condition from the start. If a switch or comparison fails, retry or choose **취소** (Cancel) to return to your original pose and view. Saving a single condition requires no additional download. Reopening a saved scene verifies both conditions from the saved edition.

The catalog is a [Study-format](../../apps/web/src/anatomy/motion.ts) `{ "version": 1, "studies": [...] }` document. Use the optional `bodyAreas` field to list the [area IDs](../../apps/web/src/anatomy/bodyAreas.ts) where an exercise appears. The optional `initialView` field accepts `front`, `back`, `side`, `above` or `oblique` per exercise. Try a front view for wrist deviation, a side view for seated knee extension and an overhead view for trunk rotation. Set `initialStructure` to the ID to highlight on opening. List structure IDs common to both clips in `frameStructures` to frame their full trajectories. Use **전체 맞춤** (Fit all) to see all structures.

SHA-256 checks cover each clip manifest and the surface and frame files listed in it. Host the catalog and clips on the same server, and allow the web app via CORS if it is on another origin. Access the app over HTTPS or localhost. Use relative clip paths under the catalog directory. Redirects and paths outside it are rejected. The catalog limit is 2 MiB and the clip manifest limit is 1 MiB. Each transfer has a 60-second deadline by default, 180 seconds for individual clip files and 20 seconds for the supplemental atlas. On failure, check connectivity and file versions before retrying.

## Python

Install Python 3.11 or newer for authoring tools or typed questions. Run these commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m pytest
```

## Scene questions and the local model

The optional `POST /v1/anatomy/questions` endpoint looks up explanations for the current study. Start the API with `ANATOMY_CATALOG` set to the absolute path of a local copy of the same catalog served to the web app. Install Ollama and [Qwen3 4B](https://ollama.com/library/qwen3:4b) on the same machine. The model digest must match the one in the [server code](../../services/api/scene_questions.py). `ANATOMY_OLLAMA_PORT` defaults to 11434. The endpoint returns 503 when unconfigured or unable to verify the model. The question and scene context are used for local inference. Bind the server to localhost and omit personal information.

Replace the file path and URL with the local and served copies of the same catalog. Run the two commands in separate terminals from the repository root.

```sh
ANATOMY_CATALOG=/path/to/catalog.json .venv/bin/python -m uvicorn services.api.app:app --host 127.0.0.1 --port 8001 --no-access-log --no-proxy-headers
VITE_ANATOMY_STUDIES_URL=https://example.org/catalog.json VITE_SCENE_MODEL=1 npm --prefix apps/web run dev
```

By default the development server forwards only scene questions to `http://127.0.0.1:8001`. Set `API_TARGET` to a loopback HTTP origin for another port. Check `/health` for API availability and `/api-docs` for the request format. The API accepts up to 12 questions per minute and runs one inference at a time.

Expand **이 장면에 질문하기** (Ask about this scene) to pause playback and explore the current phase, selected structure, comparison and linked physiology. For typed questions, configure the API above and set `VITE_SCENE_MODEL=1` when starting the web app. The development server uses `API_TARGET`. This experimental feature combines a local model with Korean language rules to select existing material. Wording can affect the selection. Check the condition and phase before pressing **장면 열기** (Open scene). Answers cannot establish training effects or assess individual health.

## Layers and saved scenes

Exercise scenes show layer controls for the structures present. Set `sourceLayer` to `ligaments`, `discs` or `cartilage` for ligaments, intervertebral discs or cartilage, respectively. Each clip supports up to 96 MiB for `mesh.json` and 112 MiB for `motion.bin`. List structure IDs shared by both clips in `focusStructures` to enable **관절 확대** (Zoom to joint). When the list includes the kneecap, the view centers on it with space for adjacent bones. After zooming to the selection or joint, switch to the front, side or oblique view. Use **전체 맞춤** (Fit all) to exit the close-up.

Copy a link from **운동 단계 링크** (Exercise phase link) to open a confirmed exercise. A planning tool using the same catalog can append three URLSearchParams-encoded fields to `/anatomy/studies#`. Use the study `id` as `exercise`, the chosen clip’s `manifestSha256` as `variant` and the phase `label` as `phase`. Playback starts paused at the first frame of that phase. Omit personal data, health details and external file URLs. Mismatched versions and ambiguous phases are rejected.

If 3D is unavailable, the body map and calf view show fixed reference images, and the injury guides show an image for each step. Motion clips can optionally provide a representative pose for each phase. Place JPEG files starting at `phase-0.jpg` in phase order next to the clip manifest and list each file’s `bytes` and `sha256` under `files` in that manifest. Each image is limited to 2 MiB. Stills do not reflect camera or layer changes.

**장면 저장** (Save scene) adds the current exercise, phase and frame to **즐겨찾기** (Favorites) in this browser with an automatic title. New entries also show the 3D viewing direction and any active joint or selection close-up. Use **선택 구조 확대** for a closer view of a small structure. Save during automatic framing to keep the same focus when changing direction after reopening. Manual zoom or pan ends tracking. Open or remove scenes from the list. Existing group links still work and the previous single save remains available separately. If the exercise, assets or explanations have changed, the viewer can open the matching saved edition from a [catalog archive](anatomy-authoring.md). If it cannot verify that edition, it preserves the save and explains why.

On shared devices, remove favorites after use. Clear site data to remove all locally saved scenes. URLs and browser history can retain body regions, exercises, structures, injury topics or saved item identifiers.

## Clip format and phase notes

Clip manifest `schemaVersion` 1 uses scaled Int16 coordinates. To preserve small gaps at attachment surfaces, use version 2 with `coordinateScale: 1` and store millimetres as Float32. Both formats use little-endian values ordered by structure, frame, vertex, then XYZ. Float32 doubles the coordinate file size for the same structures and frame count.

Version 3 from the [converter](anatomy-authoring.md#compressing-bone-motion) also uses little-endian Float32 with `coordinateScale: 1`. In `mesh.json` order, each `bones` structure stores the first frame’s XYZ vertices once, followed by a unit rotation quaternion XYZW and translation XYZ (mm) for each frame. Rotation precedes translation. The first transform is the identity. Other structures retain version 2 ordering. Both the file and the equivalent full sequence of vertex coordinates must fit within 112 MiB.

Use **단계 이동** beside the playback slider to jump to a phase. **뼈만 보기** shows the bones together, including those around the selection. The playback bar shows the current phase and frame. Half speed changes viewing speed only. Enable repeat to loop the clip. The comparison follows matching phases. Select either condition to play it separately. Reduced motion stops continuous playback and keeps phase and frame navigation available. Its initial value follows the system preference.

The optional clip manifest field `supportReferenceMm` draws a fixed line between the initial heel and forefoot landmarks. Supply two distinct points in source millimetres with the same Z height, heel first. For example, `[[-72,-44,-77],[-128,-174,-77]]` places both points at a ground height of −77 mm. Isolating a structure hides the line. The guide cannot establish actual foot contact or pressure.

Catalog phases can link to three lessons on force and muscle length, sarcomere filament sliding, and the force demand of an illustrative load.

Choose **비스듬히** (Oblique) to look down from the front and see depth, such as a knee bending backwards in a side-lying exercise. An optional exercise-level `comparison` object adds the model scope (`limitation`) below the phase description. In **두 조건 비교** (Compare), it also shows what to look for (`lookFor`). Both fields are required when present. Changing either updates the saved scene version.

Use the optional `structureNotes` field on a phase to associate a structure ID with an anatomy note, an observation cue, and a reference link. Readers can select the structure from that phase. Changing the notes also changes the saved scene's content version.

A single view shows what to observe in the selected condition and phase first. Open **일반 해부와 출처** (General anatomy and source) for the structure’s usual location or action. Movement direction alone cannot establish activation or force. If a condition has no cue for that structure, its anatomy and source open by default. The study’s `observation`, the phase’s `explanation`, and the structure note’s `observation` appear in **두 조건 비교** (Compare) and comparison answers.

To provide single-view text, add an optional `guide` to each catalog entry in `clips[]`. Supply an overview in `guide.observation`. In `guide.phases`, match each study phase’s order and `label` and provide its condition-specific `explanation`. The optional `observations` object maps structure IDs to cues. Each ID must occur in the clip and that phase’s `structureNotes`. For a phase linked to the load lesson, an optional `demand` explains the pose before the separate elbow example. These fields contribute to the saved edition. To support existing saves, list the previous catalog file and hash in `archives` and retain its clips.

## Browser tests

```sh
cd apps/web
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npx playwright install chromium
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npm run test:anatomy
```

Start the web server first. For a different port, set `WEB_URL=http://127.0.0.1:5181`. These checks use software rendering to exercise real meshes, restoration, and failure paths. They do not establish GPU performance or replace physical-device checks.

Tests that require motion data also need the matching catalog and test-specific environment variables. The default run skips these cases.
