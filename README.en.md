# Movement Anatomy Lab

[한국어](README.md)

Movement Anatomy Lab is an interactive 3D anatomy tool for movement professionals to explore muscles, tendons, bones and regional injuries through exercises and everyday movements. The bundled content provides **static exploration of real right-leg anatomical surfaces**. A reviewed set of movement clips for distribution is not bundled.

The existing oxygen uptake (VO₂) experiment lab is preserved. Its Python engine uses exact segment solutions and requires no external API key or measured data.

## Explore anatomical structures

With Node.js 22.12 or newer, run these commands from the repository root. Anatomy exploration does not require the Python API.

```sh
npm --prefix apps/web ci
npm --prefix apps/web run dev
```

If WebGL 2 is unavailable, direct joint manipulation renders the same 3D surfaces on the CPU. Lighting and transparency are simplified and interaction may be slower. Other views offer reference images and structure lists where available. If the problem persists in Chrome, check graphics acceleration in Settings → System. Save your work before changing settings and restarting the browser.

Drag the body to rotate it in the [anatomy explorer](http://127.0.0.1:5173/anatomy) or select a structure to zoom in. Use **구조 목록** (Structures) to search by name or area and **표시층** (Layers) to hide muscles or bones. The information button opens links to the detailed map and the calf and ankle explorer. The interface is in Korean.

With compatible exercise data, **오른쪽 팔꿈치 움직이기** (Move right elbow) and **오른쪽 손목 움직이기** (Move right wrist) appear beside or below the body. The default side view of the elbow marks the midpoint (37.5°) and endpoint (75°) along the dotted path. These angles describe the model’s range of motion. Drag the wrist handle and release it, then tap the back of the upper arm or choose a muscle from the list. If you opened the joint from a selected region, use **선택 부위로** to return to it.

Search or use **운동 찾기** (Find exercises). If the selected structure is linked to the exercise model, open it under **이 구조가 보이는 운동** to keep the selection. In an exercise, tap a structure to select it, drag the model to rotate it and use the playback slider to change the pose. **전신으로** takes you to the original full-body screen, where you can access favorites or return to the exercise. Without WebGL 2 the full body is a reference image and supported joints remain interactive using CPU rendering.

Use browser Back to close a joint opened from the home screen and Forward to reopen it. The page temporarily remembers the angle and selection for the default palm-up elbow pose. Reloading starts at the home screen.

### Calf and ankle details

- Search 34 real structures by Korean or English name and select them from the list or surface. Toggle bones, superficial muscles, deep muscles, and tendons, or isolate the selected structure.
- Drag and scroll to change the view; restore front, back, side, or full framing with buttons. Selection color identifies a structure, not muscle activation or force.
- Read **text** about target movement phases and physiology concepts. Phase selection does not animate the static model. Returning from the concept diagram preserves the selection, camera, and layers.
- Save one static scene in this browser and reopen it. Asset or explanation version mismatches prevent restoration and preserve the original saved content. This is not file export or sharing.
- With a configured exercise catalog, the exercise card opens the list for playback and comparison. The default installation opens a static model with phase explanations. If WebGL2 is unavailable, the application reports the 3D failure and provides structure lists and text explanations. The body map, calf explorer and injury guides also offer reference images.

After local installation, exploration uses bundled assets without an external network connection. Opening source links requires internet access. The source is BodyParts3D Release 4.0; see [asset rights, conversion, and rebuilding](public-docs/en/anatomy-assets.md). The surfaces and connection explanations have not passed human anatomical or movement review, and no learning or clinical effectiveness is claimed.

The [authoring guide](public-docs/en/anatomy-authoring.md) covers editing attachment regions, joint frames, and contact proxies in Blender and capturing phase surfaces from the saved source. This tool does not automatically generate a reviewed movement clip.

Open the [body map](apps/web/src/anatomy/BodyAtlas.tsx) at `/anatomy/atlas`. Search by Korean, English or traditional Korean names. Try “대둔근” or “gluteus maximus”, choose a side and use **선택 구조 확대** (Zoom to selection) or **선택만 보기** (Isolate). Select a region or structure and toggle bones, muscles, tendons and retinacula. This static model locates selected structures. Exercise comparison links depend on the connected catalog. [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). We selected 269 base surfaces, 94 additional muscle surfaces and 13 intervertebral discs from the reduced 4.0 source and converted the coordinate system and format. To avoid self-intersections in the source, we simplified the width and contours of five discs from T5–T6 to T9–T10 to fit the adjacent vertebral surfaces. Both heads of the right flexor carpi ulnaris use fitted contours and attachments (`scripts/assets`). The left surfaces mirror these meshes. The ligaments beyond the pisiform are omitted. We removed 20 detached triangles on the opposite side of the right sternocleidomastoid mesh. Rebuild the GLB with `python3 scripts/build-body-atlas.py --source-dir SOURCE_DIR` using the folder containing the source archive and both IS-A tables. Add `--additional` to the same command to build `body-extra.glb` for the body map. If the extra file cannot load, the base map remains available.

For supported muscles, open **기시·정지와 기능** (Attachments and function) to see the main attachments, general actions and source. Movement phases have separate observations.

Use **근육 깊이** (Muscle depth) to choose a region or search for a structure and select **겉과 속 비교** (Compare layers). Switch sides or make the outer muscles translucent. Depth is relative to the muscles in each group. Choose **주변 구조 보기** (Show surroundings) to return to the surrounding bones and muscles.

On the atlas or in a movement, select a structure and choose **반투명** (Translucent) to pick a structure underneath it. Choose **이 구조 숨기기** (Hide this structure) to hide it. Select it again from the list or use **개별 표시 복원** (Reset individual visibility) to restore it. Saved movement scenes retain these settings.

With an [indexed catalog](public-docs/en/anatomy-authoring.md), select a structure on the map and open an exercise under **이 구조가 보이는 운동** (Exercises showing this structure). In the exercise, select **전신에서 위치 보기** (Locate on the body map) and use the return button to revisit the paused pose. This list reflects which surfaces the model contains. Check the movement notes for muscle roles and phase-specific information.

Open **부위로 보기** (By body area) in the exercise directory or **부상과 증상 살펴보기** (Injuries and symptoms) in the body map. Explore the shoulder (SLAP and rotator cuff tears), elbow (tennis elbow, golfer’s elbow and olecranon bursitis), wrist and hand (carpal tunnel syndrome, de Quervain’s tenosynovitis and mallet finger), lumbar spine (herniated disc), hip (trochanteric bursitis), knee (meniscus and ACL tears, patellar tendinopathy and prepatellar bursitis) and foot and ankle (Achilles tendinopathy, plantar fasciitis and lateral ankle sprain). Play the sequence or select **정상과 비교** (Compare with baseline). Drag or use the zoom buttons to move both views together. The Achilles view reduces overlap in copies of the tendon, soleus and both gastrocnemius heads. The lumbar view fits the top and bottom of the disc to the adjacent vertebrae. The mallet finger view adjusts the right middle finger’s distal phalanx and shows the tip bending as the extensor tendon separates. Orange marks the area to observe. Small gaps or overlaps may remain. The baseline is the model before the example change. Magnitude and speed are illustrative. These scenes cannot diagnose an individual. Each view links to its sources.

Rotate the model and select a structure on it or with **구조 찾기** (Find a structure) to pause playback. Notes and references appear when available for the current phase. You can jump to other phases with notes. Muscles included in the model do not represent every muscle involved or a ranking of activation. Use **선택만 보기** (Isolate) or **전체화면** (Full screen) for a closer view. **부상과 증상** (Injuries and symptoms) opens a separate model. Select the **right long head of biceps brachii** in the body map or in an elbow flexion clip that includes this muscle to see the SLAP example at its shoulder attachment. **운동으로 돌아가기** (Return to exercise) preserves the paused frame, camera, selection and comparison. Regional links do not imply causation or risk.

Search the exercise list by name, alias (such as leg curl), body area or injury. For exercises indexed to the body map, search by structure in Korean, English or older terminology such as 상완이두근 or 대둔근. Exercises and injury topics appear separately. Exercise previews use phase images when provided by the catalog.

**팔꿈치 직접 움직이기** (Move the right elbow) requires a compatible palm-up motion pack. Search for “biceps brachii” in the exercise list, select a supported right-side structure on the body map, or open elbow flexion in the player. Press **팔꿈치 직접 움직이기** or open `/anatomy/studies?joint=elbow`. The first clip must match the [manifest hash and identifiers](apps/web/src/anatomy/elbowPose.ts). Motion files are supplied separately.

With both verified packs, switch between **손바닥 위** (palm up) and **엄지 위에 가까움** (near thumb up) at the same elbow angle. Each pose uses its own surfaces. The transition omits rotation between them. Selection, view and dimming are preserved.

Drag the wrist handle, ulna, radius, either biceps head, brachialis, brachioradialis or lateral triceps head. Release to hold the pose. Drag empty space to rotate the view and choose **옆에서 조작** (Side view) if the arc overlaps. Focus the wrist handle and use the arrow keys for 1° steps or Shift and arrows for 5° steps, or use the on-screen buttons. Switch structures at the same angle to see a thicker arrow for the direction a muscle assists. Faint bones show the end poses. The model holds the shoulder and forearm rotation fixed, with up to +75° of flexion from the starting pose. It cannot measure individual range, force or muscle activity. **원래 장면으로** (Return to original scene) restores the previous selection and paused pose. Manual changes to the angle are temporary.

Select **부하 비교** (Compare loads) to see two conditions at the same elbow or wrist flexion/extension pose. The [elbow example](http://127.0.0.1:5173/anatomy/studies?joint=elbow&load=compare) opens at 40° of model flexion. Compare movement, load direction or magnitude one at a time using the presets, or edit either column. Fingertip mode compares only the elbow with the current wrist angle held fixed. Comparison is hidden during forearm rotation and wrist deviation.

The assumed external load combines the turning effects of gravity and equipment. The comparison uses [rotational equilibrium](https://openstax.org/books/college-physics-2e/pages/9-6-forces-and-torques-in-muscles-and-joints) with other joints fixed, ignoring acceleration and passive tissue effects. The [muscle actions](https://openstax.org/books/anatomy-and-physiology-2e/pages/10-4-nervous-system-control-of-muscle-tension) illustrate possible group roles. The app does not measure or estimate [individual muscle forces or activation](https://pmc.ncbi.nlm.nih.gov/articles/PMC1357215/).

Open **손끝 목표** (Fingertip target) in the elbow view or at `/anatomy/studies?joint=reach`. Drag the ring or tap the green band in side view to combine elbow (0–75°) and wrist (0–26°) flexion. Fine-tune the target with the arrow keys or the direction and distance sliders. If the projected center of the middle finger’s distal phalanx cannot reach the target, the orange ring separates from the green point on the model. This model fixes the shoulder and forearm rotation and omits wrist-specific muscles and tendons.

**손목 직접 움직이기** (Move the right wrist) requires [both flexion and extension packs](apps/web/src/anatomy/wristPose.ts). Search for “손목” or “노쪽손목굽힘근”, select a right hand bone or supported muscle on the map, or open the wrist flexion and extension player. The direct link is `/anatomy/studies?joint=wrist`. Drag the handle, a muscle or a hand bone through neutral. The forearm stays fixed while the carpal bones move along distinct paths. The readout tracks the third metacarpal relative to neutral up to 26° in each direction. This model omits cartilage and independent finger motion and does not measure personal range of motion. Your saved exercise and playback position remain unchanged.

In **아래팔 돌리기** (Rotate forearm), start palm up with the elbow straight, turn up to 26° toward pronation and return. The ulna stays fixed while the radius and hand rotate together. In **좌우 기울이기** (Wrist deviation), move the right hand from neutral up to 12° toward the thumb or 18° toward the little finger. Drag the handle or a muscle. These paths are separate from flexion and extension. Switching back recalls the last angle for each path.

Select a muscle and press **부착과 경로 보기** (Show attachments and path). The dashed line follows the model surface, including hidden portions. Zoom in beside **1** or **2** to inspect the landmark and its connected structure. In this close-up, drag the model to orbit and use the lower slider to change the angle. Choose **전체 보기** (Full view) to drag the handle again. Some heads are shown only up to their junction with another head. The model approximates attachments and local deformation. It does not measure fiber orientation or tissue strain.

To open separately prepared content at `/anatomy/studies`, set `VITE_ANATOMY_STUDIES_URL` to its exercise catalog. The body-area index provides separate links for static exploration and motion scenes. The player compares two 3D clips by phase, supports structure selection, zoom and isolation as well as layer selection, and reopens scenes with the same content versions. The catalog is a [Study-format](apps/web/src/anatomy/motion.ts) `{ "version": 1, "studies": [...] }` document. Use the optional `bodyAreas` field to list the [area IDs](apps/web/src/anatomy/bodyAreas.ts) where an exercise appears. The optional `initialView` field accepts `front`, `back`, `side`, `above` or `oblique` per exercise. Try a front view for wrist deviation, a side view for seated knee extension and an overhead view for trunk rotation. Set `initialStructure` to the ID to highlight on opening. List structure IDs common to both clips in `frameStructures` to frame their full trajectories. Use **전체 맞춤** (Fit all) to see all structures. SHA-256 checks cover each clip manifest and the surface and frame files listed in it. Host the catalog and clips on the same server, and allow the web app via CORS if it is on another origin. Access the app over HTTPS or localhost.

The optional `POST /v1/anatomy/questions` endpoint looks up explanations for the current study. Start the API with `ANATOMY_CATALOG` set to the absolute path of a local copy of the same catalog served to the web app. Install Ollama and [Qwen3 4B](https://ollama.com/library/qwen3:4b) on the same machine. The model digest must match the one in the [server code](services/api/scene_questions.py). `ANATOMY_OLLAMA_PORT` defaults to 11434. The endpoint returns 503 when unconfigured or unable to verify the model. The question and scene context are used for local inference. Bind the server to localhost and omit personal information.

Expand **이 장면에 질문하기** (Ask about this scene) to pause playback and explore the current phase, selected structure, comparison and linked physiology. For typed questions, configure the API above and set `VITE_SCENE_MODEL=1` when starting the web app. The development server uses `API_TARGET`. This experimental feature combines a local model with Korean language rules to select existing material. Wording can affect the selection. Check the condition and phase before pressing **장면 열기** (Open scene). Answers cannot establish training effects or assess individual health.

Exercise scenes show layer controls for the structures present. Set `sourceLayer` to `ligaments`, `discs` or `cartilage` for ligaments, intervertebral discs or cartilage, respectively. Each clip supports up to 96 MiB for `mesh.json` and 112 MiB for `motion.bin`. List structure IDs shared by both clips in `focusStructures` to enable **관절 확대** (Zoom to joint). When the list includes the kneecap, the view centers on it with space for adjacent bones. After zooming to the selection or joint, switch to the front, side or oblique view. Use **전체 맞춤** (Fit all) to exit the close-up.

Copy a link from **운동 단계 링크** (Exercise phase link) to open a confirmed exercise. A planning tool using the same catalog can append three URLSearchParams-encoded fields to `/anatomy/studies#`. Use the study `id` as `exercise`, the chosen clip’s `manifestSha256` as `variant` and the phase `label` as `phase`. Playback starts paused at the first frame of that phase. Omit personal data, health details and external file URLs. Mismatched versions and ambiguous phases are rejected.

If 3D is unavailable, the body map and calf view show fixed reference images, and the injury guides show an image for each step. Motion clips can optionally provide a representative pose for each phase. Place JPEG files starting at `phase-0.jpg` in phase order next to the clip manifest and list each file’s `bytes` and `sha256` under `files` in that manifest. Each image is limited to 2 MiB. Stills do not reflect camera or layer changes.

**장면 저장** (Save scene) adds the current exercise, phase and frame to **즐겨찾기** (Favorites) in this browser with an automatic title. New entries also show the 3D viewing direction and any active joint or selection close-up. Use **선택 구조 확대** for a closer view of a small structure. Save during automatic framing to keep the same focus when changing direction after reopening. Manual zoom or pan ends tracking. Open or remove scenes from the list. Existing group links still work and the previous single save remains available separately. If the exercise, assets or explanations have changed, the viewer can open the matching saved edition from a [catalog archive](public-docs/en/anatomy-authoring.md). If it cannot verify that edition, it preserves the save and explains why.

Clip manifest `schemaVersion` 1 uses scaled Int16 coordinates. To preserve small gaps at attachment surfaces, use version 2 with `coordinateScale: 1` and store millimetres as Float32. Both formats use little-endian values ordered by structure, frame, vertex, then XYZ. Float32 doubles the coordinate file size for the same structures and frame count.

Use **단계 이동** beside the playback slider to jump to a phase. **뼈만 보기** shows the bones together, including those around the selection. The playback bar shows the current phase and frame. Half speed changes viewing speed only. Enable repeat to loop the clip. The comparison follows matching phases. Select either condition to play it separately. Reduced motion stops continuous playback and keeps phase and frame navigation available. Its initial value follows the system preference.

The optional clip manifest field `supportReferenceMm` draws a fixed line between the initial heel and forefoot landmarks. Supply two distinct points in source millimetres with the same Z height, heel first. For example, `[[-72,-44,-77],[-128,-174,-77]]` places both points at a ground height of −77 mm. Isolating a structure hides the line. The guide cannot establish actual foot contact or pressure.

Catalog phases can link to three lessons on force and muscle length, sarcomere filament sliding, and the force demand of an illustrative load.

Choose **비스듬히** (Oblique) to look down from the front and see depth, such as a knee bending backwards in a side-lying exercise. An optional exercise-level `comparison` object adds the model scope (`limitation`) below the phase description. In **두 조건 비교** (Compare), it also shows what to look for (`lookFor`). Both fields are required when present. Changing either updates the saved scene version.

Use the optional `structureNotes` field on a phase to associate a structure ID with an anatomy note, an observation cue, and a reference link. Readers can select the structure from that phase. Changing the notes also changes the saved scene's content version.

Separate browser checks for anatomy:

```sh
cd apps/web
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npx playwright install chromium
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npm run test:anatomy
```

Start the web server first. For a different port, set `WEB_URL=http://127.0.0.1:5181`. These checks use software rendering to exercise real meshes, restoration, and failure paths; they do not establish GPU performance or replace physical-device checks.

## Run the existing VO₂ lab

Requires Python 3.11 or newer. Initial dependency installation needs internet access; calculations then run locally.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m physiology fixtures/scenarios/baseline.json
.venv/bin/python -m pytest
```


## Web interface and API

The web interface additionally requires Node.js 22.12 or newer. Install dependencies from the repository root, then run the API and web server in separate terminals.

```sh
npm --prefix apps/web ci
# Terminal 1: repository root
.venv/bin/python -m uvicorn services.api.app:app --host 127.0.0.1 --port 8001
# Terminal 2: repository root
npm --prefix apps/web run dev
```

Open the [local interface](http://127.0.0.1:5173). With both servers running, new calculations work without internet access. Browser-only execution is not supported. If a port is occupied, leave that process running and choose another port: use `--port` for the API and, for example, `API_TARGET=http://127.0.0.1:8002 npm --prefix apps/web run dev -- --port 5174` for the web server.

- Load the onset/recovery, response-speed comparison, or short-exercise example to replace the settings and calculate immediately. The short example exercises from 60–90 s and observes until 360 s; its two conditions differ only in the on time constant.
- Explore explanation steps and select a time. Switching to experiment mode preserves settings, selection and calculated results.
- Use the A/B condition tabs to edit virtual parameters and load events, then run. On mobile, open the form with the condition-editor toggle. Adding the second condition copies the first and changes only the on time constant to 60 s.
- Click or drag the plot, use the numeric time input, or move the slider to read the nearest API sample. Inspect target and response curves, segment metrics and the complete data table. Legends use both color and line patterns.
- Read **executed A/B condition differences, sample values, and interpretation** beside the plot. A numerical difference is shown only when both samples have the same time and lie within their observation windows; samples at different times are not interpolated for comparison. Changes to multiple model variables are not attributed to a single cause.
- The selected phase name, start/end times, and load are available as complete text on mobile. Concept explanations are separate from current-sample interpretation, with a control to jump to the explanation's focus time.
- Open “말로 조건 바꾸기”, enter a supported Korean request, and choose “변경안 확인” to preview it. Review the target condition and before/after values, then choose “적용하고 계산” to update the shared plot, values, and interpretation. Editing a draft or loading a preset discards the old proposal. Manual simulations remain available if the assistant is unavailable. On mobile, the proposal replaces the request form; applying it collapses the assistant and moves focus to the results. Use “수치·해석 보기” to jump to values and interpretation, or “조수로 조건 바꾸기” to return to the preserved request. Retry failed or cancelled calculations from the result area.
- Unexecuted edits, cancellation and API failure explicitly label prior results. Drafts and the last successful result remain available for retry.
- “실험 기록 저장” saves a readable text record of the **last successful execution**: conditions, actual sample values shown at the selected time, interpretation, and sources. Unexecuted drafts are excluded, with a note in the record when changes have not been calculated. Reloading the page resets the session to defaults.

`POST /v1/simulations` accepts requests in the fixture format. Status 422 reports field errors; 413 rejects requests larger than 65,536 bytes. No arbitrary-code or external LLM endpoints are provided. Local API documentation is at [API contract](http://127.0.0.1:8001/api-docs); health status is at `/health`.

`POST /v1/assistant/plan` is an **offline rule-based assistant for a limited Korean command grammar**. It neither calls an LLM nor replaces the calculation engine. Requests contain `request_id`, an integer draft `revision` (0–9,007,199,254,740,991), `prompt` (1–500 characters), and `current` (the simulation input without `request_id`). Responses echo the request ID and revision, identify `provider: offline-rules-v1`, and return a change list with `run`, `clarify`, or `unsupported`. Only `run` includes `proposed_input`; send the reviewed input to `/v1/simulations` to use the existing engine.

Supported examples: `다른 조건은 유지하고 운동 종료를 90초로 바꿔줘` (change exercise stop to 90 s), `조건 B의 상승 시간상수를 1분으로 바꿔줘` (change condition B's on time constant to 1 min), and `상승 시간상수를 60초로 바꿔서 비교해줘` (clone a condition with a 60 s on time constant for comparison). Specify one item at a time in seconds or minutes: on/off time constant, exercise start/stop, observation duration, or sample interval. With two conditions, specify A/B; adding a comparison requires a single condition. Start/stop edits require a rest→single exercise→stop schedule. Ambiguous, compound, negative, or out-of-range commands return a clarification or unsupported message without executing. Other inputs are preserved. General conversation and actual LLM performance are outside the supported and evaluated scope.

Grammar version `1.1.0` also supports polite settings (`상승 시간상수를 60초로 설정해 주세요`), mixed units (`하강 시간상수를 1분 30초로 바꿔줘`), sampling periods (`0.2초마다 표본을 찍어줘`), stop times (`운동을 90초에 끝내줘. 나머지는 그대로 둬`), and relative changes (`운동 시작을 30초 앞당겨줘`, `관찰 시간을 2분 더 늘려줘`). Preserve a specified condition with `A는 그대로 두고 B의 상승 시간상수만 70초로 설정해줘`, or add a comparison from a single condition with `기준 조건을 복사해서 상승 시간상수가 60초인 조건 B를 만들어줘`. Relative changes use the current target value. Out-of-range changes request clarification instead of being clamped.

```sh
curl -sS http://127.0.0.1:8001/v1/simulations \
  -H 'Content-Type: application/json' \
  --data-binary @fixtures/scenarios/baseline.json
npm --prefix apps/web test
npm --prefix apps/web run build
.venv/bin/python experiments/benchmark.py
```

Run browser end-to-end checks with both servers above running. Only the initial Chromium, WebKit, and Firefox installation requires internet access.

```sh
cd apps/web
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npx playwright install chromium webkit firefox
PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright npm run test:e2e
```

Automated checks cover desktop Chromium/Firefox and mobile Chromium/WebKit. Viewport changes and the assistant→calculation→result flow do not replace checks of a phone’s real keyboard, rotation, or Safari. On a physical device, enter a request, choose “변경안 확인” and “적용하고 계산”, and verify that closing the keyboard leads to the graph, values, and interpretation. Rotating between portrait and landscape should preserve the request and selected time without horizontal clipping.

The Python engine lives in `packages/physiology`, the HTTP adapter in `services/api`, and the React interface in `apps/web`. The interface does not duplicate model equations. Web dependencies are pinned by `apps/web/package-lock.json`. Building produces a static bundle; public deployment and production service configuration are not provided.

See [assistant evaluation](public-docs/en/assistant-evaluation.md) for fixed requests, input preservation, and calculation checks. It runs without external APIs and reports unsupported natural wording separately.

## Model and inputs

`vo2-lag-v1` / model version `1.0.0` / schema `1.0`.

- Time: s, VO2: L/min, virtual load: dimensionless 0–1. `units` is required.
- Target `q=b+A×u`, initial state `y(0)=q(0)`.
- Constant-target segment: `y(t+Δ)=q+(y(t)−q)×exp(−Δ/τ)`.
- Use `tau_on_s` when the target is above the state and `tau_off_s` when below. The state is continuous at events; the target takes the new segment value.
- Theoretical elapsed times to 63.212% and 90% of each segment's change are τ and `ln(10)×τ`. Whether the observation segment reaches them is reported separately. With no transition, metrics are `null` with reason `NO_TRANSITION`.

| Input | Supported range |
|---|---|
| Baseline / amplitude (L/min) | 0.1–1 / 0–4 |
| On / off time constant (s) | 5–180 / 5–240 |
| Duration / sample interval (s) | 30–900 / 0.1–5 |
| Events / comparison conditions | 1–16 / 1–2 |

Events must start at 0 s, strictly increase, and not exceed the duration. Only finite numbers are accepted. Numeric strings, booleans, unknown fields, missing units and out-of-range inputs are rejected, never silently clipped.

Consecutive events with identical loads are removed and reported as normalizations. Output times are the union of **normalized events**, the regular grid, and the endpoint. Grid points within 1e-9 s of an event use the exact event time. Distinct events are never merged. Observation-window threshold checks use the same 1e-9 s tolerance. Output is capped at 10,001 points per condition; current input bounds permit fewer than this cap.

Result IDs use SHA256 of the canonical input and model version. Changing the request ID preserves the calculation result ID for the same canonical input. Results include inputs, units, versions, sources and segment metrics. IDs do not grant authorization.

## Scope and references

The baseline scenario is an original virtual example. Virtual load is not speed, watts or %VO2max, and time constants are not fitness scores. Phase I, delay, slow component, intensity-domain transitions and tissue mechanisms are omitted. Pulmonary VO2 is not equated with muscle oxygen consumption. The model does not estimate personal VO2max, actual fitness, energy proportions, EPOC or recovery completion.

Mathematical tests verify implementation of the equation only. Empirical physiological fit, learning effects, clinical effects and LLM performance have not been validated. External LLMs, measured datasets, accounts and databases are not included.

- [McNulty & Robergs, 2017, VO2 Onset Kinetics](https://doi.org/10.3389/fphys.2017.00740): background on exponential responses and interpretation limits. CC BY; full text accessed 2026-12-11.
- [On/off-transient kinetics, 2001, PMID 11410644](https://pubmed.ncbi.nlm.nih.gov/11410644/): background on separating rising and falling responses. Bibliography/abstract-level reference; direct access restricted on 2026-12-11; full-text reuse rights unverified.

No article figures, tables, code or measured data are redistributed. Charts and examples are generated independently; defaults and bounds are educational software design choices. Exact dependency versions are recorded in `requirements.lock`. No separate public license has yet been designated for the project's own code.
