# Anatomy explorer and exercise playback

[한국어](../ko/anatomy-guide.md) · [Movement Anatomy Lab](../../README.en.md)

[Skeleton](#posing-the-skeleton) · [Controls](#full-body-controls) · [Find a region](#finding-exercises-and-selecting-structures) · [Atlas](#detailed-atlas-and-muscle-depth) · [Injuries](#injury-examples) · [Separate data](#connecting-an-exercise-catalog) · [Build and test](development.md)

The bundled models include the full-body squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise and hanging leg raise, the atlas and the detailed right leg. Other exercise playback, two-condition comparisons and direct elbow and wrist controls with muscles visible require separate compatible data.

## Getting started

Node.js 24 is recommended. Run these commands from the repository root. Anatomy exploration does not require the Python API.

```sh
npm --prefix apps/web ci --ignore-scripts
npm --prefix apps/web run dev
```

On the [home screen](http://127.0.0.1:5173/), enter an exercise name and press Enter or open **운동 찾기** (Find exercises). The top-left arrow in a full-body exercise returns to the list or atlas you came from. If you started on the home screen, use **전신 탐색** (Body explorer) to return there.

Search for a muscle or bone on the home screen or in **운동 찾기**. For example, search for **대흉근** and open the bench press to highlight all three parts of the pectoralis major on both sides. Enter **오른쪽 대흉근 쇄골부** to follow only the right clavicular part. **견갑골** finds both pull-ups and the bench press. **강조 해제** (Clear highlight) keeps your playback position.

**구조 찾기** (Find a structure) lists the observation targets for each exercise first. The order and the teal highlight do not indicate muscle activation or force. The full list remains searchable.

Use **구조 목록** (Structures) to search by name or region and **표시층** (Layers) to control visibility. Open **더 보기** (More, …) at the top right for **상세 지도 열기** (Detailed atlas), **부위별 운동 찾기** (Find exercises by region) or **부상과 증상** (Injuries and symptoms). The interface is in Korean.

Full-body exercises require WebGL 2. Press Play if reduced motion is enabled.

If WebGL 2 is unavailable, the separate elbow and wrist controls render the same 3D surfaces on the CPU. Lighting and transparency are simplified and interaction may be slower. Other views offer reference images and structure lists where available. If the problem persists in Chrome, check graphics acceleration in Settings → System. Save your work before changing settings and restarting the browser.

We checked desktop, tablet and phone layouts. Performance on physical tablets and phones remains unverified.

## Posing the skeleton

Open [관절 움직이기 (Pose the skeleton)](http://127.0.0.1:5173/?pose=free) from the home screen. It requires WebGL 2 and runs on the development server and in the standard static build. The limited demo build omits it.

1. Select a bone, a handle or an entry in the joint list. Drag a small round handle vertically to adjust the first angle. Use the sliders for additional directions. **좌우 연동** (Mirror) applies subsequent edits to both sides.
2. Drag a large wrist or ankle handle to move the arm or leg. The panel shows shoulder and elbow angles or hip and knee angles. Several depths can match the same screen position. Choose **옆면** (Side) or drag the background to check the result.
3. For a small part such as a finger, select it from the list and press **선택 확대** (Fit selection). Toggle **관절점** (Handles) to hide the points. **관절 초기화** resets the selected angles. **초기화** releases all pins and locks and resets the whole pose and camera. Undo covers pose changes, pins and locks.
4. **자세 저장** (Save pose) overwrites a single slot in this browser with the angles, pelvis position, locks and pins. **불러오기** (Load) restores compatible poses. Older angle-only poses open without pins or locks. This slot is separate from exercise clip favorites.

Abduction from the shoulder controls moves the clavicle and scapula and turns the upper arm. Uncheck the coupling option at the shoulder to adjust angles separately. Locks and pinned palms limit this adjustment. The kneecap tracks closer to the femur as the knee bends. Both paths are approximations fitted to this model.

### Planting the feet and raising the heels

1. Choose **발바닥 밀착** (Plant feet) to align both feet to the reference platform. Release any forefoot pins first. If locks or pelvis position prevent contact, the pose stays unchanged.
2. In **옆면** (Side), use **앉기** (Sit) to move the pelvis back and down while the hips, knees and ankles bend together. You can also drag the pelvic diamond directly. Both feet keep their position and orientation. Individual leg controls are suspended.
3. **뒤꿈치 들기** (Heel raise) rolls the feet over the forefoot from 0 to 30° while the toes bend back. Fit an ankle to see the toes too. Press **발바닥 밀착** again to restore individual controls.

The model uses a geometric fit to the platform. It does not calculate soft tissue pressure or balance. Some toes may lift off the surface.

### Gripping the bar

1. Release the platform and hand and foot pins. Unlock the pelvis, trunk, arms and hands. Return pelvis and trunk rotations and tilts to zero, then choose **철봉 잡기** (Grip bar). Both arms rise and the hands wrap around the bar.
2. Select a wrist and choose **선택 확대** (Fit selection). Reduce **손가락 쥐기** (Grip) and bring it back to 100% to see how the thumb and fingers move.
3. Choose **전신 맞춤** (Fit body). Adjust **몸 올리기** (Pull up) or drag the pelvis upwards. The grips stay in place as the elbows and shoulders move. Lower the body before opening the hands.
4. **철봉 놓기** (Release bar) restores the previous trunk, arm and hand pose. Leg edits remain in place.

One bar configuration and grip width are available. The palms stay aligned with the bar even when the hands open. Grip force and body weight are not calculated.

### Moving the pelvis and pinning points

- Choose **양발 고정** (Pin both feet), then **옆면** (Side). Drag the pelvic diamond down and to the left. **골반 이동** (Move pelvis) lets you adjust lateral, vertical and forward displacement in millimeters. From standing, try a height of −180 mm followed by a forward displacement of −150 mm. **골반 회전** returns to rotation controls.
- Raise both hands, choose **전신 맞춤** (Fit body) and **양손 고정** (Pin both hands), then lift the pelvis and watch the elbows bend. The settings icon lets you pin and unpin individual points. When one side is pinned, the pair button pins the other side too.
- Each red mark holds one point on a palm or forefoot in its current position. The arms and legs adjust as the body moves. Direct dragging of that wrist or ankle handle is unavailable. The hand can rotate and the heel can lift. Pins do not snap to the ground or equipment.
- The padlock holds the selected angles constant. A locked joint moves with its parent. Locking the pelvis also locks its translation. Motion may stop short if constraints cannot be met. Use settings to inspect and release locks.

The 44 controls move 191 bones and 13 intervertebral discs. Spinal regions and the segments of each toe move in groups. The model limits do not indicate individual range of motion. This view does not simulate muscle or tendon deformation, balance, contact forces, or full-body bone collisions.

## Full-body controls

When you open a full-body exercise, the hints below the title show how to rotate and zoom and which body part or equipment to drag. Drag the green handle to change the pose or drag empty space to rotate the view. After the hints disappear, open **모형 정보** (Model information) to review the controls.

- **Playback and pose** — Seek with the slider or change speed with the adjacent button. Focus the handle and use the Up and Down arrows for small adjustments. **자세 되돌리기** undoes a drag. **처음 자세** returns to the start of the cycle.
- **Structures and camera** — Tap a surface to pause, select **따라가기** (Follow) and resume playback. Choosing a name in **구조 찾기** (Find a structure) zooms in directly. **전신 맞춤** fits the body back into view.
- **Layers** — Lowering opacity leaves the selected muscle opaque. **근육 숨기기** (Hide muscles) hides all muscles and clears any muscle selection and tracking. Teal marks the selection and conveys no measurement of muscle activity or force.

| Exercise | Drag | Pose shortcut |
| --- | --- | --- |
| [Squat](#full-body-squat) | Pelvis | 최저점 (bottom) |
| [Deadlift](#full-body-deadlift) | Bar | 선 자세 (standing) |
| [Bench press](#full-body-bench-press) | Bar | 가슴 앞 (at chest) |
| [Pull-up](#pull-ups-and-scapular-pull-ups) | Pelvis | 턱이 봉 위로 (chin above bar) |
| [Scapular pull-up](#pull-ups-and-scapular-pull-ups) | Pelvis | 어깨 내리기 (shoulders down) |
| [Hanging knee raise](#hanging-knee-and-leg-raises) | Knees | 무릎 위로 (knees up) |
| [Hanging leg raise](#hanging-knee-and-leg-raises) | Ankles | 다리 위로 (legs up) |

### Choose which structures to display

1. Open **표시층 → 구조 필터** (Layers → Structure filter) or **구조 찾기 → 여러 개 선택** (Find a structure → Select multiple). The initial selection includes the highlighted group or the selected surface.
2. In a pull-up, select **근육** (Muscles), search for **광배근** and choose **결과 모두 선택** (Select all results). Switch to **뼈** (Bones) and add both **어깨뼈**. The **선택** (Selected) tab now contains four surfaces.
3. **선택만 보기** (Show only) keeps the checked structures visible. **선택 숨기기** (Hide selected) excludes them. Close without applying to cancel. Edit the selection above the playback bar or use **모두 표시** (Show all) to restore the full model.

The filter works in all seven full-body exercises and leaves equipment visible. It survives switching between the two pull-ups. It is not saved on reload or when leaving the viewer. Choosing a hidden structure in **구조 찾기** or changing muscle opacity clears the filter.

### Full-body squat

Available on the development server and in regular static builds. The filtered demo excludes this scene.

[Follow the right kneecap](http://127.0.0.1:5173/?motion=squat&structure=FJ3381) opens the squat with the bone selected. To find it from the home screen, use these steps.

1. Type **squat** on the [home screen](http://127.0.0.1:5173/) and press Enter, or [open the squat](http://127.0.0.1:5173/?motion=squat).
2. Select **최저점** (Bottom). Open **구조 찾기** (the magnifier at the top right), search for “patella” and select **오른쪽 무릎뼈** (right kneecap). The bone turns teal and the surrounding surfaces become translucent.
3. Drag **골반** (Pelvis) up on the left to stand. Drag empty space to rotate the view. Select **전신 맞춤** (Fit body) and press Play to watch the whole movement again.

[Home screen with Find exercises](../media/home.png) · [Right kneecap close-up](../media/knee.png) · [Visual credits](../../README.en.md#visual-credits-and-licenses)

- If the handle is hidden or **선택만 보기** (Isolate) is on, adjust the pose with the playback slider.
- Zoom with the wheel or a pinch gesture. If you selected a surface directly, choose **따라가기** (Follow) to track it.
- Select a thigh or hip muscle and choose **선택만 보기** to compensate for rotation of the femur or pelvis and compare changes in shape. **주변 복원** restores the surrounding anatomy and its motion.
- This scene deforms the existing BodyParts3D atlas surfaces in real time. Depth follows one squat path. Individual joints cannot move independently. Joint motion and muscle deformation are approximate and surfaces may overlap or separate. Teal indicates selection. The separate catalog squat comparison still opens in its original scene.

### Full-body deadlift

Search for “데드리프트” or “deadlift” to open the [conventional barbell deadlift with a double overhand grip](http://127.0.0.1:5173/?motion=deadlift). It uses the same WebGL 2 setup as the squat. Restricted demos exclude it.

- Pull up on the handle in the middle of the bar or focus it and use the up and down arrow keys. Choose **선 자세** (Standing) to pause at the top. The plates fade in side views to reveal the knees.
- Use **구조 찾기** to find “반힘줄근” (semitendinosus) or “큰볼기근” (gluteus maximus). Choose **선택만 보기** and drag the timeline to see changes in shape with the barbell and surrounding anatomy hidden.
- The scene deforms the existing BodyParts3D surfaces along a single path. The grip stays fixed. Muscles and bones may show local overlap or gaps. The model does not calculate load, force or muscle activation.

### Full-body bench press

Search for “벤치프레스” or “bench press” to open the [flat barbell bench press](http://127.0.0.1:5173/?motion=bench-press). It uses WebGL 2 on the development server and in the standard static build. The restricted demo excludes it.

- Drag the handle at the center of the bar down toward the chest or up to raise the bar. You can also focus the handle and use the up and down arrow keys. Choose **가슴 앞** (At the chest) to pause at the lowest position.
- Choose **어깨뼈** (Scapula) at the top to highlight the right scapula. Use **구조 찾기** to select either scapula or clavicle. Watch the arms and bar from a view fixed relative to the rib cage. Use **선택만 보기** to isolate a structure and **전신 맞춤** to return to the full body at the same point in the repetition.
- This example holds the rib cage still and allows the scapulae to move. The scapulae come together as the bar descends and move apart as it rises. The clavicles rotate with them. Following other structures such as 큰가슴근 (pectoralis major), 어깨세모근 (deltoid) or 위팔세갈래근 (triceps brachii) hides the bench and bar.
- The scene deforms BodyParts3D surfaces along a single path with fixed grip width and foot placement. Local gaps or overlaps may occur. The model does not calculate load, force or muscle activation.

### Pull-ups and scapular pull-ups

Search for “턱걸이” or “pull-up” to open the [pull-up](http://127.0.0.1:5173/?motion=pull-up). In **철봉 고정** (fixed bar), the hands stay in place as the body rises and falls. Choose **전신** (full body) to drag the pelvis handle and adjust the height. In a [scapular pull-up](http://127.0.0.1:5173/?motion=scapular-pull-up), the shoulders move through a short range with straight elbows.

Search for **광배근**, **넓은등근**, **latissimus dorsi** or **lats** on the home screen or in the exercise list. Choose either pull-up to see both lats and the skeleton together. Press Enter after typing a full muscle name on the home screen to [open the pull-up with lats and bones](http://127.0.0.1:5173/?motion=pull-up&view=lats). When opened by exercise name, the pull-up starts in the fixed-bar view and the scapular pull-up in the full-body view.

Press **광배근과 뼈 보기** (Show lats and bones) at the top to see just the skeleton and both latissimus dorsi muscles. Teal highlights both lats until you select a single muscle or bone. Press the button again to restore your previous selection and layers, even during playback. Changing layers manually or selecting a different muscle through search exits this view.

Switch between **풀업** (pull-up) and **견갑 풀업** (scapular pull-up) at the top to compare the same phase. Press **최고점** (top) below the pull-up slider to pause, then switch to **견갑 풀업** to see the shoulders lowered with the elbows straight. You can also select a scapula near the top of **구조 찾기** to compare it from the same angle. Switching preserves the selection, viewing angle, layers, speed and play or pause state. Each cycle lasts 4.2 seconds for the pull-up and 3 seconds for the scapular pull-up. The hang and each exercise’s own peak align. Travel distances and elapsed times differ.

In **구조 찾기** (Find structures), select one scapula (어깨뼈) and scrub the motion from a rear view. As the body rises, the lower tip of the scapula moves toward the midline of the back. Select the humerus (위팔뼈) on the same side to see its elbow end descend alongside the torso. The joint paths are illustrative fits to this model.

Use **구조 찾기** to select 광배근 (latissimus dorsi), 큰원근 (teres major), 등세모근 (trapezius) or 위팔두갈래근 (biceps brachii). The bar hides when following a structure. Return with **철봉 고정** or **전신** for the pull-up, or **전신 맞춤** for the scapular pull-up. Both latissimus surfaces are illustrations created for these movements and are absent from the base atlas. A light band marks the tendon leading to the humerus. Compare the posterior axillary fold and tendon direction at the hang and the top. Select the teres major to follow its approximate surface from the scapula to the humerus. The illustrated tendon stays nearly the same length throughout the movement. Changes in the visible shape do not measure muscle fibre shortening. Attachment locations and shapes are approximate. Local gaps and overlaps may occur. The model does not calculate activation or force.

### Hanging knee and leg raises

Drag the knee handle in the [hanging knee raise](http://127.0.0.1:5173/?motion=hanging-knee-raise) to lift bent knees. Drag the ankle handle in the [hanging leg raise](http://127.0.0.1:5173/?motion=hanging-leg-raise) to lift nearly straight legs. Rotate the model to compare the paths from the side.

The hands stay on the bar while the pelvis and trunk tilt together. Individual lumbar flexion and rectus abdominis contraction are not modeled. Hip and thigh muscle shapes are illustrative approximations. The viewer provides no muscle activation measurements.

## Finding exercises and selecting structures

Try “등 운동” (back), “가슴 운동” (chest), “어깨 운동” (shoulders) or “하체 운동” (lower body) on the home screen or in **운동 찾기**. The space is optional. The full-body results for “하체 운동” include squats and deadlifts. Searching for “골반” (pelvis) also finds both hanging raises because you can observe the pelvis in them. “종아리” opens the calf region and “비복근” highlights the gastrocnemius in the squat.

“이두근” finds the biceps brachii. Try “대퇴이두근” for the biceps femoris or “오른쪽 이두근 장두” for the long head of the right biceps brachii. Open a hanging raise from “복근” (abs) to highlight the external obliques available on the full-body model. Searching for “복직근” (rectus abdominis) offers a link to the abdominal region because the full-body model lacks this muscle. Exercise categories and highlights are viewing aids.

In **운동 찾기** (Find exercises), **운동으로 보기** (By exercise) lists each exercise in one category. Pick a category to narrow the list or **전체** (All) to reset it. Select the squat, deadlift, bench press, pull-up, scapular pull-up, hanging knee raise or hanging leg raise to open the full body. With comparison data connected, use the link under the squat entry to compare shallow and deep squats.

In **부위로 보기** (By area), choose one of 16 regions. On narrow screens, use the dropdown. Rotate the model, use **뼈만** (Bones only) to hide muscles, or choose a name in **구조 선택** (Select structure). Follow **상세 지도** (Detailed map) to explore the selected structure. An exercise can appear under several relevant regions. Select a structure and open a full-body exercise to follow it in motion. Comparison clips keep the selection when the edition has a matching structure link. The search term stays in place when switching views.

When the list includes both full-body and regional exercises, choose **전신 3D** (Full-body 3D) to see only full-body exercises. On phones, open **전체 운동** (All exercises) to choose a category. To browse all injury examples, choose **더 보기 → 부상과 증상** (More → Injuries and symptoms) on the home screen or search for “부상”.

Search the list for “턱걸이” to find pull-ups. You can also search by body area or injury. Exercises and injury topics appear separately. With a structure-indexed catalog, try older Korean names such as 상완이두근 or 대둔근 to find clips containing those structures. Previews use phase images when the catalog provides them.

## Detailed atlas and muscle depth

Open the [body map](http://127.0.0.1:5173/anatomy/atlas). Search by Korean, English or traditional Korean names. Try “대둔근” or “gluteus maximus”, choose a side and use **선택 구조 확대** (Zoom to selection) or **선택만 보기** (Isolate). Select a region or structure and toggle bones, muscles, tendons and retinacula. This static model locates selected structures. Exercise comparison links depend on the connected catalog.

For supported muscles, open **기시·정지와 기능** (Attachments and function) to see the main attachments, general actions and source. Movement phases have separate observations.

Use **근육 깊이** (Muscle depth) to choose a region or search for a structure and select **겉과 속 비교** (Compare layers). Switch sides or make the outer muscles translucent. Depth is relative to the muscles in each group. Choose **주변 구조 보기** (Show surroundings) to return to the surrounding bones and muscles.

In the detailed atlas or a catalog clip, select a structure and choose **반투명** (Translucent) to pick a structure underneath it. Choose **이 구조 숨기기** (Hide this structure) to hide it. Select it again from the list or use **개별 표시 복원** (Reset individual visibility) to restore it. Saved movement scenes retain these settings.

Select a structure on the detailed map and open a related full-body exercise to follow it. Use the top-left arrow to return to the map or list you came from.

With an [indexed catalog](anatomy-authoring.md), the detailed map also offers **이 구조가 보이는 비교 장면** (Comparison scenes showing this structure). In the exercise, select **전신에서 위치 보기** (Locate on the body map) and use the return button to revisit the paused pose. This list reflects which surfaces the model contains. Check the movement notes for muscle roles and phase-specific information.

## Injury examples

Open **부위로 보기** (By body area) in the exercise directory or **부상과 증상 살펴보기** (Injuries and symptoms) in the body map. Explore the shoulder (SLAP and rotator cuff tears), elbow (tennis elbow, golfer’s elbow and olecranon bursitis), wrist and hand (carpal tunnel syndrome, de Quervain’s tenosynovitis and mallet finger), lumbar spine (herniated disc), hip (trochanteric bursitis), knee (meniscus and ACL tears, patellar tendinopathy and prepatellar bursitis) and foot and ankle (Achilles tendinopathy, plantar fasciitis and lateral ankle sprain). Toggling **정상과 비교** (Compare with baseline) pauses at the current frame. Both sides look the same during the first two steps. Select **변화 예시** (example change) to see the difference immediately. Drag or use the zoom buttons to move both views together. The Achilles view reduces overlap in copies of the tendon, soleus and both gastrocnemius heads. The lumbar view fits the top and bottom of the disc to the adjacent vertebrae. The mallet finger view adjusts the right middle finger’s distal phalanx and shows the tip bending as the extensor tendon separates. Orange marks the area to observe. Small gaps or overlaps may remain. The baseline is the model before the example change. Magnitude and speed are illustrative. These scenes cannot diagnose an individual. Each view links to its sources.

## Calf and ankle details

In **부위별 운동 찾기** (Find exercises by region), search for **종아리** (calf) and choose **오른쪽 종아리 정적 탐색** (Right calf, static view). You can also select the right Achilles tendon in the detailed atlas and choose **뒤꿈치 들기 시작 자세로 보기** (View the starting position for heel raises).

Open the [calf detail view](http://127.0.0.1:5173/anatomy?area=calf) and switch between **서서 · 무릎 폄** (standing, knee extended) and **앉아서 · 무릎 굽힘** (seated, knee flexed). Each model shows the start of its heel raise.

1. Choose **힘줄 연결 확대** (zoom to tendon) to hide superficial muscles and trace the soleus through the Achilles tendon to the calcaneus. **앞발과 뒤꿈치 보기** (forefoot and heel) selects the first metatarsal and shows the foot from the side. Bone positions alone cannot establish sole contact or pressure.
2. Search 34 structures by Korean or English name, or select a surface. Toggle bones, superficial muscles, deep muscles and tendons, or isolate one structure. Color identifies the selection. Drag and scroll to adjust the camera, then use **전체 맞춤** (fit all).
3. Selecting a phase changes only the explanation. Closing the physiology diagram preserves the selection, camera and layers. **정적 장면 저장** (save static scene) stores one current pose in this browser. Access an older save separately via **이전 저장용 원본 모델 열기** (open original model). Asset, exercise or explanation version mismatches prevent restoration and preserve the save.
4. With a matching catalog and a selected structure, **이 자세로 운동 열기** (open exercise in this pose) takes you to playback with the same pose and structure. The default installation includes both static poses and explanations. Without WebGL2, you can use pose-specific images, structure lists and explanations.

After local installation, exploration uses bundled assets without an external network connection. Opening source links requires internet access. The source is BodyParts3D Release 4.0. See [asset rights, conversion, and rebuilding](anatomy-assets.md). The surfaces and connection explanations have not passed human anatomical or movement review, and no learning or clinical effectiveness is claimed.

The [authoring guide](anatomy-authoring.md) covers editing attachment regions, joint frames, and contact proxies in Blender and capturing phase surfaces from the saved source. This tool does not automatically generate a reviewed movement clip.

## Connecting an exercise catalog

The clips and joint controls below require separate data. [Compare two conditions](#comparing-squat-depths) · [Save a scene](#phase-links-and-saved-scenes) · [Control a joint](#direct-joint-controls) · [Ask a question](#scene-questions-and-the-local-model)

The separate exercise catalog (14 exercises across 28 conditions) and clips are not distributed with this repository. Replace the example URL with the compatible catalog you host and start the web server from the repository root.

Pass settings directly to the process starting the development server. The web app does not automatically load `.env` files. Use a trusted HTTPS URL, loopback HTTP URL or same-origin JSON path starting with `/`. Omit credentials, queries and fragments. All settings and files sent to the browser are readable.

```sh
VITE_ANATOMY_STUDIES_URL=https://example.org/catalog.json npm --prefix apps/web run dev
```

Once the server starts, open `/anatomy/studies` to browse the connected catalog. The body-area index provides separate links for static exploration and motion scenes. The player compares two 3D clips by phase, supports structure selection, zoom and isolation as well as layer selection, and reopens scenes with the same content versions.

When you open an exercise directly or follow a detailed map or phase link, the viewer loads 3D data for the selected condition first. Switching conditions, comparing the two, moving the wrist in both directions or checking a structure in the other condition for a question requires the remaining data. The viewer reuses verified data while the scene stays open.

If the first condition fails to load, retry or open the other condition from the start. If a switch or comparison fails, retry or choose **취소** (Cancel) to return to your original pose and view. Saving a single condition requires no additional download. Reopening a saved scene verifies both conditions from the saved edition.

Use **장면 저장** (Save scene) in a catalog clip to create a favorite. Favorites do not store playback or handle adjustments from the seven bundled full-body exercises.

## Playing and comparing clips

Rotate the model and select a structure on it or with **구조 찾기** (Find a structure) to pause playback. Notes and references appear when available for the current phase. You can jump to other phases with notes. Muscles included in the model do not represent every muscle involved or a ranking of activation. Use **선택만 보기** (Isolate) or **전체화면** (Full screen) for a closer view. **부상과 증상** (Injuries and symptoms) opens a separate model. Select the **right long head of biceps brachii** in the body map or in an elbow flexion clip that includes this muscle to see the SLAP example at its shoulder attachment. Use **상세 지도로 돌아가기** to return to the detailed atlas if you started there. From a clip, **운동으로 돌아가기** (Return to exercise) preserves the paused frame, camera, selection and comparison. Regional links do not imply causation or risk.

**선택 구조 확대** (Zoom to selection) and **관절 확대** (Zoom to joint) track the target at a consistent scale across a cycle in supported exercises. Comparison fits both poses at matching phases. Zoom or pan manually to stop tracking.

Use **단계 이동** beside the playback slider to jump to a phase. **뼈만 보기** shows the bones together, including those around the selection. The playback bar shows the current phase and frame. Half speed changes viewing speed only. Enable repeat to loop the clip. The comparison follows matching phases. Select either condition to play it separately. Reduced motion stops continuous playback and keeps phase and frame navigation available. Its initial value follows the system preference.

A single view shows what to observe in the selected condition and phase first. Open **일반 해부와 출처** (General anatomy and source) for the structure’s usual location or action. Movement direction alone cannot establish activation or force. If a condition has no cue for that structure, its anatomy and source open by default. The study’s `observation`, the phase’s `explanation`, and the structure note’s `observation` appear in **두 조건 비교** (Compare) and comparison answers.

### Comparing squat depths

With compatible shallow and deep squat clips connected, open the [squat](http://127.0.0.1:5173/anatomy/studies?study=squat) and turn on **두 조건 비교** (compare both). Watch the descent from the side in **전체 자세** (full pose). At the bottom, switch between three views.

- **큰볼기근** (gluteus maximus) follows the muscle from behind. At a fixed window size, both panels use the same scale throughout the cycle.
- **무릎 앞** (front of the knee) centers the patella and shows the tendon above it and the ligament below.
- **발 지지** (foot support) frames the heel and forefoot. The brown line marks the starting ground reference. It cannot tell you how pressure or load is distributed.

All four buttons pause playback and keep the current frame and exercise conditions. They clear hiding, transparency and isolation and turn all layers back on. **전체 자세** also clears the selection.

At the bottom, open **운동 단계 → 다른 단계의 생리 설명** (Movement phases → Physiology from other phases) to read about the descent or ascent while keeping the pose. Select **운동 장면으로 돌아가기** (Return to exercise) to see both models again.

### Comparison questions

With compatible exercise data, choose a topic under **비교 질문** (Comparison questions) to open both conditions at the same phase. In the heel raise, **근육과 힘줄** follows the soleus and Achilles tendon during descent. **힘줄과 뼈** follows the tendon and heel bone. Elbow flexion and squats also have guided comparisons. Saving the scene keeps the question, its limitations and the adjusted view. The close-ups are for visual inspection and cannot measure attachment area or force.

## Phase links and saved scenes

Copy **운동 단계 링크** (Exercise phase link) to open the first frame of the selected phase and condition. Keep personal and health data out of URLs. [Clip formats and link rules](development.md#catalogs-and-clips)

**장면 저장** (Save scene) adds the current exercise, phase and frame to **즐겨찾기** (Favorites) in this browser with an automatic title. New entries also show the 3D viewing direction and any active joint or selection close-up. Use **선택 구조 확대** for a closer view of a small structure. Save during automatic framing to keep the same focus when changing direction after reopening. Manual zoom or pan ends tracking. Open or remove scenes from the list. Existing group links still work and the previous single save remains available separately. If the exercise, assets or explanations have changed, the viewer can open the matching saved edition from a [catalog archive](anatomy-authoring.md). If it cannot verify that edition, it preserves the save and explains why.

On shared devices, remove favorites after use. Clear site data to remove all locally saved scenes. URLs and browser history can retain body regions, exercises, structures, injury topics or saved item identifiers.

## Direct joint controls

With compatible exercise data, tap near the elbow or wrist on the body, or choose the right brachialis or scaphoid from **구조 목록** (Structures). The selection panel offers **오른쪽 팔꿈치 움직이기** (Move right elbow) or **오른쪽 손목 움직이기** (Move right wrist) for the corresponding region. The default side view of the elbow marks the midpoint (37.5°) and endpoint (75°) along the dotted path. These angles describe the model’s range of motion. Drag the wrist handle and release it, then tap the back of the upper arm or choose a muscle from the list. If you opened the joint from a selected region, use **선택 부위로** to return to it.

Use browser Back to close a joint opened from the home screen and Forward to reopen it. The page temporarily remembers the angle and selection for the default palm-up elbow pose. Reloading starts at the home screen.

**팔꿈치 직접 움직이기** (Move the right elbow) requires a compatible palm-up motion pack. Search for “biceps brachii” in the exercise list, select a supported right-side structure on the body map, or open elbow flexion in the player. Press **팔꿈치 직접 움직이기** or open `/anatomy/studies?joint=elbow`. The first clip must match the [manifest hash and identifiers](../../apps/web/src/anatomy/elbowPose.ts). You must provide the motion files separately.

With both verified packs, switch between **손바닥 위** (palm up) and **엄지 위에 가까움** (near thumb up) at the same elbow angle. Each pose uses its own surfaces. The transition omits rotation between them. Selection, view and dimming are preserved.

Drag the wrist handle, ulna, radius, either biceps head, brachialis, brachioradialis or lateral triceps head. Release to hold the pose. Drag empty space to rotate the view and choose **옆에서 조작** (Side view) if the arc overlaps. Focus the wrist handle and use the arrow keys for 1° steps or Shift and arrows for 5° steps, or use the on-screen buttons. Switch structures at the same angle to see a thicker arrow for the direction a muscle assists. Faint bones show the end poses. The model holds the shoulder and forearm rotation fixed, with up to +75° of flexion from the starting pose. It cannot measure individual range, force or muscle activity. **원래 장면으로** (Return to original scene) restores the previous selection and paused pose. Manual changes to the angle are temporary.

### Load comparison and fingertip targets

Select **부하 비교** (Compare loads) to see two conditions at the same elbow or wrist flexion/extension pose. The [elbow example](http://127.0.0.1:5173/anatomy/studies?joint=elbow&load=compare) opens at 40° of model flexion. Compare movement, load direction or magnitude one at a time using the presets, or edit either column. Fingertip mode compares only the elbow with the current wrist angle held fixed. Comparison is hidden during forearm rotation and wrist deviation.

The assumed external load combines the turning effects of gravity and equipment. The comparison uses [rotational equilibrium](https://openstax.org/books/college-physics-2e/pages/9-6-forces-and-torques-in-muscles-and-joints) with other joints fixed, ignoring acceleration and passive tissue effects. The [muscle actions](https://openstax.org/books/anatomy-and-physiology-2e/pages/10-4-nervous-system-control-of-muscle-tension) illustrate possible group roles. The app does not measure or estimate [individual muscle forces or activation](https://pmc.ncbi.nlm.nih.gov/articles/PMC1357215/).

Open **손끝 목표** (Fingertip target) in the elbow view or at `/anatomy/studies?joint=reach`. Drag the ring or tap the green band in side view to combine elbow (0–75°) and wrist (0–26°) flexion. Fine-tune the target with the arrow keys or the direction and distance sliders. If the projected center of the middle finger’s distal phalanx cannot reach the target, the orange ring separates from the green point on the model. This model fixes the shoulder and forearm rotation and omits wrist-specific muscles and tendons.

### Wrist and forearm

**손목 직접 움직이기** (Move the right wrist) requires [both flexion and extension packs](../../apps/web/src/anatomy/wristPose.ts). Search for “손목” or “노쪽손목굽힘근”, select a right hand bone or supported muscle on the map, or open the wrist flexion and extension player. The direct link is `/anatomy/studies?joint=wrist`. Drag the handle, a muscle or a hand bone through neutral. The forearm stays fixed while the carpal bones move along distinct paths. The readout tracks the third metacarpal relative to neutral up to 26° in each direction. This model omits cartilage and independent finger motion and does not measure personal range of motion. Your saved exercise and playback position remain unchanged.

**Compare two muscles at 16° of wrist flexion.** Watch the hand stay still as the teal highlight moves to the other muscle and the bold arrow switches from flexion to extension.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="../media/wrist.gif">
    <img src="../media/wrist.png" width="400" alt="Right wrist held at 16° of flexion with the extensor carpi radialis longus in teal and the bold arrow pointing toward the back of the hand.">
  </picture>
</p>

[Wrist GIF](../media/wrist.gif) · [Still at 16°](../media/wrist.png) · [Credits and icon notices](../../README.en.md#visual-credits-and-licenses)

1. In the full-body explorer, select 오른쪽 손배뼈 (right scaphoid) in **구조 목록** (Structures). Open **오른쪽 손목 움직이기** (Move the right wrist) and select **노쪽손목굽힘근** (flexor carpi radialis).
2. Drag the ring on the hand to **16° 굽힘** (16° of flexion). For 1° steps, focus the ring and press the Up arrow.
3. Under **같은 자세에서 구조 바꾸기** (Switch structures in the same pose), select **긴노쪽손목폄근** (extensor carpi radialis longus). The bold arrow shows the direction the muscle assists. Neither color nor arrow size measures muscle activity or force.

In **아래팔 돌리기** (Rotate forearm), start palm up with the elbow straight, turn up to 26° toward pronation and return. The ulna stays fixed while the radius and hand rotate together. In **좌우 기울이기** (Wrist deviation), move the right hand from neutral up to 12° toward the thumb or 18° toward the little finger. Drag the handle or a muscle. These paths are separate from flexion and extension. Switching back recalls the last angle for each path.

Select a muscle and press **부착과 경로 보기** (Show attachments and path). The dashed line follows the model surface, including hidden portions. Zoom in beside **1** or **2** to inspect the landmark and its connected structure. In this close-up, drag the model to orbit and use the lower slider to change the angle. Choose **전체 보기** (Full view) to drag the handle again. Some heads are shown only up to their junction with another head. The model approximates attachments and local deformation. It does not measure fiber orientation or tissue strain.

With compatible wrist clips loaded, choose **별도 모형에서 조작** in the wrist deviation exercise. In comparison view, the button shows the last selected condition. The flexion and extension model opens at the selected condition’s hand angle and highlights the selected structure. Carpal alignment and tendon paths differ between the two models. Choose **원래 장면으로** to return to the paused exercise.

## Python

Install Python 3.11 or newer for authoring tools or typed questions. Run these commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m pytest
```

## Scene questions and the local model

The optional `POST /v1/anatomy/questions` endpoint looks up explanations for the current study. Start the API with `ANATOMY_CATALOG` set to the absolute path of a local copy of the same catalog served to the web app. Install Ollama and [Qwen3 4B](https://ollama.com/library/qwen3:4b) on the same machine. The model digest must match the one in the [server code](../../services/api/scene_questions.py). `ANATOMY_OLLAMA_PORT` defaults to 11434. The endpoint returns 503 when unconfigured or unable to verify the model. The question and scene context are used for local inference. Bind the server to localhost and omit personal information.

To compare classifiers, set `ANATOMY_SCENE_ROUTING=topic` only when starting the API. In this experimental mode the model selects one topic and the server resolves the target and phase. It may restrict a general question or match a request for individual advice to an unrelated explanation. Restart the API without this variable to return to the default mode.

Replace the file path and URL with the local and served copies of the same catalog. Run the two commands in separate terminals from the repository root.

```sh
ANATOMY_CATALOG=/path/to/catalog.json .venv/bin/python -m uvicorn services.api.app:app --host 127.0.0.1 --port 8001 --no-access-log --no-proxy-headers
VITE_ANATOMY_STUDIES_URL=https://example.org/catalog.json VITE_SCENE_MODEL=1 npm --prefix apps/web run dev
```

By default the development server forwards only scene questions to `http://127.0.0.1:8001`. Set `API_TARGET` to a loopback HTTP origin for another port. Check `/health` for API availability and `/api-docs` for the request format. The API accepts up to 12 questions per minute and runs one inference at a time.

Expand **이 장면에 질문하기** (Ask about this scene) to pause playback and explore the current phase, selected structure, comparison and linked physiology. For typed questions, configure the API above and set `VITE_SCENE_MODEL=1` when starting the web app. The development server uses `API_TARGET`. This experimental feature combines a local model with Korean language rules to select existing material. Wording can affect the selection. Check the condition and phase before pressing **장면 열기** (Open scene). Answers cannot establish training effects or assess individual health.
