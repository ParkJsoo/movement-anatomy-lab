# Authoring full-body movements and anatomy clips

[한국어](../ko/anatomy-authoring.md) · [Movement Anatomy Lab](../../README.en.md)

For movements calculated at runtime, start with [adding a full-body movement](#adding-a-full-body-3d-movement). To edit the right leg in Blender, see [project setup](#start). For precomputed clips, see [clip formats](development.md#catalogs-and-clips).

## Adding a full-body 3D movement

1. Export a [MotionDefinition](../../apps/web/src/anatomy/fullBody/types.ts) from a local module. Supply the cycle length in `durationMs`, the starting camera in `initialFocus`, the framing ratio in `widthRatio` and controls and model limitations in `info`. The named pose `cue` is optional.
2. Prepare per-scene state once in `bind(meshes)`. Calling `apply(phase)` must reproduce the same pose after seeking to any point between 0 and 1. Both endpoints represent the same pose. [bindSurface](../../apps/web/src/anatomy/fullBody/bindSurface.ts) supports rigid bone transforms, blending two transforms per muscle vertex and local shape offsets. Update the matrices in place. Model coordinates and handle travel use metres. Camera and scene coordinates use millimetres.
3. For direct manipulation, provide both `control` and `anchor(view)`. Map horizontal or vertical displacement and arrow keys to playback phase. To stabilize an isolated structure, return its reference bone’s current rotation as a quaternion from `orientation(mesh)`. Release additional scene resources in `dispose()`.
4. Register the unique ID, label, body areas, search terms and local module loader `load` in the [movement list](../../apps/web/src/anatomy/motions.ts). Pass the selected structure with a URL such as `/?motion=squat&structure=FJ3381`. Comparison clips with the same ID retain their own links and editions. Restricted demos exclude full-body movements.

Run `npm --prefix apps/web test -- fullBody` from the repository root. The registry tests check model coordinates, loop boundaries and control ranges. Check joint continuity, support contacts and muscle deformation separately for each movement, including at playback speed and in close-up views.

### Examples by exercise

The [squat](../../apps/web/src/anatomy/fullBody/squat.ts) and [deadlift](../../apps/web/src/anatomy/fullBody/deadlift.ts) share a player and a [rig for movements with planted feet](../../apps/web/src/anatomy/fullBody/standingRig.ts). The [squat rig](../../apps/web/src/anatomy/squatRig.ts) and [deadlift rig](../../apps/web/src/anatomy/fullBody/deadliftRig.ts) define stance, arm alignment and joint paths. The deadlift sets the finger grip once and keeps both hands and the bar at the same height on each frame. For separate catalog clips, precompute the motion of the structures included in each scene.

The [bench press](../../apps/web/src/anatomy/fullBody/benchPress.ts) reuses the player, leg rig and the deadlift’s finger alignment, barbell and height control. For a supine pose, set the model origin in stage millimetres and its rotation quaternion in `placement`. Keep joint transforms, muscle deformation and `anchor` in model space. Place equipment in stage space. Use `followDirection(mesh)` to set the initial model-space direction toward the camera when following a structure. If equipment blocks close-ups, use `hideEquipmentOnFollow` to hide it along with its handle.

[Hanging movements](../../apps/web/src/anatomy/fullBody/hanging.ts) hold the midpoint between the hands fixed and update `placement.origin` each frame. Add motion-specific meshes in `addSurfaces` to use the atlas selection, tracking and disposal routines without changing the atlas files.

[Hanging raises](../../apps/web/src/anatomy/fullBody/hangingRaise.ts) set the hands and arms once and animate the legs with the shared `bindLegs` function. Update `placement.rotation` and `placement.origin` together when pivoting around the bar. Return a local orientation for isolation so the player can compose it with the body rotation.

## Fitting muscle thickness for upper-body exercises

The full-body player defaults to [exercise-specific fits](../../apps/web/src/anatomy/fullBody/muscleFits.ts) for pull-ups, bench presses and scapular pull-ups. Use **변화 확대** to focus on an example muscle and pose. Switching between **보정 전** and **보정 후** preserves the viewpoint and pose. In the authoring tool, **기존** and `current` refer to **보정 전** in the player. The command below generates new candidates from that original shape and leaves the bundled fits unchanged.

Use Node.js 22.12 or newer and install dependencies with `npm --prefix apps/web ci`. Run from the repository root.

```sh
node apps/web/autofit.mjs
```

The default batch covers pull-ups and bench presses. To include scapular pull-ups, run `node apps/web/autofit.mjs pull-up bench-press scapular-pull-up`. You can also specify a single exercise. Duplicate IDs run once. Up to two exercises run concurrently and appear in the order selected. The [exercise registry](../../apps/web/src/authoring/rig.ts) connects the rig, arm poses, radius profiles, probes and playback hints for movements using the same 21 regions.

Each run creates a fresh `.local/autofit-*` directory for the selected exercises. The app and models stay unchanged. Open `index.html` directly in a browser supporting WebGL 2 and gzip decompression.

1. Select an exercise, then choose a muscle and percentage under **두께 보정 때 생긴 경고** (new flags after thickness fitting). At 100% the pull-up or scapular pull-up reaches the top or the bench press bar is closest to the chest.
2. Switch between **기존** (current), **두께만** (thickness only), **경고 보정** (flag correction), **구간 보정 전** (before interval correction) and **최종 후보** (final candidate). Yellow markers show sample locations even when occluded. A crossing marker disappears when that crossing clears. **전체 검토 대상** includes existing issues.
3. Under **관통 보정 적용**, select a muscle pair and compare the flag-corrected and final candidates. **관통 확대** zooms in on the line from the yellow point to the nearest opposing surface. **경고 보정 최대** and **최종 최대 관통으로** jump to the peak pose for each candidate. **관통 추정** includes untreated pairs ranked by the peak after flag correction.
4. Under **전 구간 보정**, compare **구간 보정 전** with **최종 후보**. Tap the chart or move the slider to inspect 513 poses. The dashed line shows estimated penetration before interval correction and the solid line shows the final estimate. Peaks can occur at different poses. This filter appears only for exercises with accepted interval adjustments.
5. For pairs with coordinated adjustments, use **동시 보정 위치로** to jump to the adjusted pose. Toggle **주변 근육 보기** to show or hide the affected neighbours in purple. Each row lists crossing face pairs at the indicated pose before this pass, after moving one region alone and after moving the group.
6. **최대 관통 보정** opens first when a movement-wide correction is accepted. The summary shows peaks across all checked muscle pairs. The plot covers the selected pair. Use **보정 전 최대 관통으로** and **최종 최대 관통으로** to locate its earlier and final peaks. Switch between **최대 관통 보정 전** and **최종 후보** to compare shapes at the same pose.

For 21 regions with [shared axes](../../apps/web/src/anatomy/fullBody/armProfiles.ts), the tool solves for radii that reduce mean volume error across both sides at nine poses, then fits a quadratic. It leaves latissimus dorsi and teres major unchanged. The checks cover 145 poses, including the original 73 and the midpoint of every interval.

- Flags cover transverse crossings with nearby muscles and seven selected bones on the same side, nonadjacent self-intersections, [probe](../../apps/web/src/authoring/links.ts) gaps of at least 3 mm, edges at least twice as long, face area loss of at least 80% and volume error of at least 5%. Gaps measure distances between fixed vertex pairs. Missing probes on both sides at the trunk end of the abdominal part of pectoralis major and wrist end of the ulnar head of flexor carpi ulnaris are listed in `unavailable`.
- The [solver](../../apps/web/src/authoring/resolve.ts) reduces radius changes in response to new deformation flags. For new crossings it tests local offsets up to 2 mm in the humeral frame, excluding vertices within 2 mm of each probe. Candidates must reduce both the number of crossing poses and the combined face-pair count for the target interaction and the moved muscle’s self-intersections. If the combined result introduces new flags, the tool restores the original coefficients on both sides of the affected regions and checks again.
- The [penetration pass](../../apps/web/src/authoring/balance.ts) samples transverse muscle and bone crossings in both directions on this previous candidate. It takes the largest distance from an interior vertex to the nearest opposing triangle. An odd ray crossing count indicates an interior point on a closed mesh. Folds can affect this classification. Crossings without interior vertices have no depth reading.
- For overlaps of at least 1 mm between shared muscles, select at most one pair per muscle, prioritizing increases in crossing face pairs. Move one or both sides near the peak pose by up to 1 mm each, capped at 2 mm each including previous offsets. Require at least 0.05 mm improvement at that pose and a lower depth sum. Reject new flags, lost samples at persistent crossings, depth increases over 0.05 mm per pose, or increases in summed depth over 0.001 mm or total crossing face pairs per interaction, including neighbours. Retry the first failures at a quarter offset and recheck surviving combinations after removals. These thresholds are authoring settings.
- The [interval pass](../../apps/web/src/authoring/sequence.ts) selects the deepest shared muscle pair on each side with a peak of at least 1 mm across 145 poses. It tries moving regions around the opposing triangle's corners over sustained peaks, plus smaller offsets near the deepest pose. Both the 145- and 513-pose checks must show at least a 0.05 mm peak reduction and lower summed depth. The combined offset budget remains 2 mm per muscle. Neighbours are rechecked on the 145-pose grid and where adjustments apply on an additional 64-pose grid. The pass relocates the peak after each accepted change and stops when none of the top four candidates passes.
- The [coordinated pass](../../apps/web/src/authoring/group.ts) locates each side’s new peak across 513 poses and shifts the region around the nearest corner of the opposing triangle by up to 0.25 mm. If total crossing face pairs increase for two or more shared neighbours, newly crossing triangles guide initial trial offsets up to 0.5 mm on those neighbours. Overlapping intervals share a 2 mm limit per region including earlier adjustments. The peak and summed depth reduction criteria still apply on both the 145- and 513-pose grids. Recheck affected interactions within the changed interval on each of those grids and 64 additional poses. Any failed check rejects the whole group. Individual poses can have more crossing face pairs even when totals decrease.
- The [follow-up pass](../../apps/web/src/authoring/polish.ts) finds individual poses with more crossing face pairs per interaction after coordinated adjustment. It tests larger companion offsets up to 1 mm and intervals extended by up to 1/64 at each end. A change must still pass the checks and reduce the number of affected interaction–pose combinations without shifting the increase elsewhere. It stops when none remain or no trial improves the result.
- The [residual pass](../../apps/web/src/authoring/residual.ts) selects the deepest remaining muscle pair on each side if its estimated penetration reaches 1 mm. Muscles outside the shared set retain their original motion. Only shared surfaces receive local offsets of up to 1 mm, with a 2 mm limit including prior adjustments. Similar peaks in separate intervals are addressed together. When the same internal vertex switches closest faces, the pass also tries the bisector of the two exit directions. It tests up to four combinations. Both the 145- and 513-pose grids must show a peak reduction of at least 0.05 mm and a smaller depth sum. Neighbours are checked within the affected intervals on those grids and 64 additional poses. A rise in muscle, bone or self-crossing face pairs at even one checked pose rejects the combination. Both reports store the 513-pose peaks before and after, offsets, attempt count and any rejection reason under `residual`. Use the region buttons under **잔여 관통 보정** (residual penetration) to inspect the adjusted positions.
- [Three-surface shape optimization](../../apps/web/src/authoring/shape.ts) looks for one shared muscle surface overlapping two others on the same side by at least 3 mm each. It prioritizes high summed depth at poses where the internal vertices and exit directions stay stable across the adjustment interval. It checks up to four distinct central surfaces per side and up to 12 combinations per central surface against neighbouring structures. It applies the first passing group per side as a unit.
- Each surface moves by at most 0.5 mm at the central vertex, tapering to zero at a radius of 3 or 6 mm. Probe protection and the 2 mm limit including overlapping earlier adjustments still apply. Both pairs must improve by at least 0.05 mm at the selected pose. The smaller gain has greater weight. The pass checks for new flags, increased crossing face counts and increased measured penetration within the affected interval on the 145-pose grid and on a 2,049-pose grid excluding 64 poses reserved for volume validation. Where the baseline self-crossing count changes between samples, the pass checks self-crossings again at the quarter, half and three-quarter points, excluding the reserved poses. Under **세 부위 형태 최적화** (three-surface shape optimization), select a neighbour and switch between **형태 최적화 전** (before shape optimization) and **최종 후보** (final candidate). The two neighbour buttons show estimates at the selected adjustment pose. The peak over the full movement may stay unchanged.
- The [movement-wide pass](../../apps/web/src/authoring/sweep.ts) selects the deepest tracked pair on each side if its 513-pose peak reaches 1 mm. It groups near-peak poses from both grids, testing single and paired offsets within a 2 mm radius. Centre offsets reach 0.5 mm and taper over 2.5% of progress on either side. For intervals spanning at most 1% with multiple contact points, it also tries up to 0.125 mm with a 0.4% taper. After the neighbour checks above, the combined result must reduce the maximum across [all eligible muscle pairs](../../apps/web/src/authoring/maximum.ts) by at least 0.002 mm over 145 poses and 0.01 mm over 513 poses. These thresholds compare model samples. They cannot establish a continuous maximum or real tissue penetration.
- A flag is new when the current value falls below the threshold and the candidate reaches or exceeds it for the same structure and pose. An increase in face pairs at an existing crossing does not count as new. The checks exclude tangent and coplanar contact and containment. They cannot guarantee clearance between samples or anatomical accuracy. If the final mesh volume error reaches 5% on either side at any of 64 separate poses, the command exits with a failing status.

In each exercise file (`pull-up.json`, `bench-press.json`, `scapular-pull-up.json`), `current`, `rawRadii` and `radii` hold the current, thickness-only and final coefficients (start, maximum, midpoint). Apply `patches` alongside `radii` for the final shape. Each entry in `traces` lists `before`, `raw`, `local`, `balanced` and `after` values in `depths` order with model coordinates `pointMm` and face indices `faces` where applicable. See `rawStats.newFlags` and `stats.newFlags` for new flags after thickness fitting and final correction respectively. The original 64 thickness checks in `initialGrid` now inform the correction. Their maximum errors are in `initialGridPeak`. The `local`, `balanced` and `after` readings correspond to `localPatches` after flag correction, `balancedPatches` before interval correction and final `patches`, respectively. Where sampled, they include `pen.mm` and the interior and closest point coordinates. The interval pass records accepted changes in `steps`, comparisons at 513 poses in `curves` in `fineGrid` order and extra neighbour sampling positions in `neighbourGrid`. See `pairs` and `rejected` for accepted and excluded pairs and `validation` for the separate volume check.

See `intervalPatches` for the offsets before coordinated adjustment, `groups` for accepted combinations and comparisons at problem poses, and `skipped` for exclusion reasons.

### Outstanding checks and review candidates

Select **남은 항목** to see checks that still meet a flag threshold at one or more of the 145 poses. Checks with new flags come first, followed by higher estimated penetration. **검토 위치로** returns to the selected sample. Surfaces with missing probes appear separately.

- `<exercise ID>.review.json` records remaining checks, sample locations, missing probes and reasons for stopping or excluding adjustments. The full report’s `groups[].history` also appears in the review file under `groups[]`. The `start` and `pending` lists identify interactions and poses with increased crossing face counts before and after the follow-up pass.
- `<exercise ID>.candidate.json` requires no new flags at 145 poses, complete volume checks for all 42 surfaces at 64 separate poses with peak error below 5%, and no pending increases from accepted coordinated adjustments. On failure, the review file records the reasons in `blocked` and the command exits with a failure status.
- Use `candidateRig(exercise, atlas, models, json)` from the [candidate loader](../../apps/web/src/authoring/candidate.ts) for local review. Supply the matching original meshes, independently verified SHA-256 digests of both GLBs and the candidate file as a JSON string. The `arm-fit-v1` format combines three radius coefficients per region with local offsets in the humeral frame (mm). Call `apply(phase)` to pose the rig and `dispose()` when finished. Existing crossings may remain, so inspect the result before use. The default app and saved scenes stay unchanged.
- The full and review reports store the selected pose, both pairs’ estimates before and after the change and all three adjustments in `shapes`. The `skippedShapes` list records rejected groups and the last reason. Candidates ending with this optimization use `arm-fit-v2`. Offsets with `radiusMm` are grouped in order, with the central surface followed by its two neighbours. The loader also supports existing `arm-fit-v1` files.
- Candidates with movement-wide peak correction use `arm-fit-v3`. Their final offsets carry `sweep` set to `true` or `"short"` for the shorter interval. The loader also supports v1 and v2. Both reports record attempts and results per side in `sweeps`, with movement-wide peaks, pairs and poses for the 145- and 513-pose checks in `maxima.standard` and `maxima.fine`. The full report stores estimates immediately before this pass in `curves[].preSweep`.

## Editing muscles across exercises in Blender

The [shared authoring tool](../../apps/web/author-muscles.mjs) lets you edit both latissimi dorsi and both teres major muscles for pull-ups and scapular pull-ups in one scene. The torso stays fixed, with scapulae, humeri, clavicles and ribs as guides. Each exercise applies its own weights to the same meshes and shapes. The default app and public catalog remain unchanged.

From the repository root, use Node.js 22.12 or newer, dependencies installed with `npm --prefix apps/web ci`, and Blender 4.5 LTS. Set `BLENDER_BIN` to the executable path or put `blender` on your PATH. Use only trusted files you created and a fresh output directory for each run.

```sh
node apps/web/author-muscles.mjs build .local/shoulder-v1
node apps/web/author-muscles.mjs export .local/shoulder-check .local/edited.blend
node apps/web/author-muscles.mjs build .local/shoulder-v2 .local/edited.blend
```

1. Run the first command and open `.local/shoulder-v1/source.blend`. At 30 fps the pull-up occupies frames 1–127 (peak 64) and the scapular pull-up 128–218 (peak 173).
2. Select a muscle and open Data Properties → Shape Keys. Choose `Edit.All` (whole cycle), `Edit.Hang`, `Edit.Mid` (both directions) or `Edit.Top`. For normalized height t the respective displacement weights are 1, 1−t, 4t(1−t) and t. Move vertices in Edit Mode. The latissimus has Trunk, Fold (posterior axillary fold), Arm (upper belly) and Tendon groups. The Anchor group contains all 32 vertices on the last ring, projected obliquely onto the anteromedial surface of the corresponding humerus. Preserve this ring as it moves with the bone and edit the preceding sections. Keep earlier files and generate a new source. Changes to the rest positions at the fold and tendon prevent direct reuse of previous edits even when both meshes have 2,208 vertices. The reconstructed teres major has 1,032 vertices per side. Its scapular and humeral Anchor groups each hold 48 vertices at 24 locations shared by the rim and cap. Preserve both groups and edit the sections between them. Earlier teres major meshes have incompatible topology.
3. Preserve vertex order, faces, guides, Basis, Motion, key settings and curves. Unpin shape keys, switch to Object Mode, save as `.local/edited.blend` and run the second command.
4. The third command transfers only the four Edit offsets onto fresh motion paths if the structure set and initial geometry match. To add a compatible movement, register its ID and module in `exercises` and check timing, peak, progress and landmarks. Current support covers bar movements that peak halfway through a cycle.

Each command creates `muscles.glb` and `report.json`. Three.js reloads the GLB and checks muscle vertex playback error at every 30 fps sample (under 0.1 mm). Landmark changes over 0.1 mm or loop gaps over 0.02 mm block output. The report records mesh volume relative to the start in `volumeRange` and overlapping triangle pairs with bones and other exported muscles on the same side at five poses in `overlapPairs`. Inspect those frames to distinguish contact from penetration. These [review assets](anatomy-assets.md) include illustrative latissimus dorsi and teres major surfaces. Attachment surfaces, tendons, force and anatomical accuracy require separate validation.

## Start

This development tool records attachment regions, joint frames, and contact proxies on the 34 bundled right-leg surfaces for editing in Blender. It does not automatically generate a movement rig or reviewed clip, enable playback in the web viewer, or select a runtime engine.

Use Python 3.11 or newer and a separately installed Blender 4.5 LTS from the repository root. `blender` below denotes that executable. See the [Python setup guide](anatomy-guide.md#python) for dependency installation and [anatomy assets](anatomy-assets.md) for source rights, structure, and conversion.

```sh
.venv/bin/python -m authoring init .local/authoring/draft.json
blender --background --factory-startup --disable-autoexec --python-exit-code 9 \
  --python authoring/blender_scene.py -- build \
  --project .local/authoring/draft.json --output .local/authoring/source.blend
```

Open `source.blend` in Blender to edit it. Existing output files are never overwritten. JSON uses mm and Z-up; Blender uses m and Z-up. Quaternions use WXYZ order. Joint axes, ground, contact surfaces, and weights start unassigned. Generated display origins are not anatomical landmarks.

## Editable records

| Record | Editing workflow |
|---|---|
| Attachment and joint surface regions | Edit named vertex groups on the relevant structure in `01_SOURCE_STRUCTURES`. Capture includes vertices with group weights greater than 0.5. These memberships are separate from muscle rig weights. |
| Region evidence | Set `state`, `author`, `evidence`, and `method` in Custom Properties on the matching `region::<id>`. These hidden metadata objects have no meaningful location. |
| Joint frames | Unhide `frame::<id>::parent/child`, position and orient each locally to its own structure, then enable `frame_defined`. Record motion rules and evidence on `joint::<id>`. |
| Muscle–bone and muscle–tendon links | Record boundary preservation rules and omissions in `link::<id>.preservationRule`. Edit both regions of each link separately. |
| Ground and contact | Author the independent `GROUND_FRAME` and `contact::heel/forefoot/toes` meshes. Contact meshes start empty. Use `intervalRule` to describe contact, lift, and slip intervals. Bone minimum height is not skin contact. |
| Actual deformation | Author armatures, shape keys, or other deformation while preserving source basis vertices and topology. Source corrections require a separately versioned asset and region remapping. |
| Phases and conditions | Edit the six timeline markers, fps, and start/end frames. Record conditions, omissions, and clip provenance in the `ANATOMY_DRAFT.json` text block. |

Default contact records attach only to the heel, first metatarsal, and proximal hallux phalanx. They do not represent all five toes. Add records to JSON `contacts` before `build` for independently moving rays/toes. Copy an existing record with a unique `id` (lowercase letters, digits, underscores; starts with a letter; at most 40 characters) and a source bone `structure`, such as `forefoot5` / `FJ3359`. Start with empty points/triangles and author the evidence and contact surface separately.

States are `unassigned`, `candidate`, `authored`, `blocked`, and `stale`. `authored` means written, not approved. Review records belong in the separate `reviews` array in the **external captured `draft.json`** and reference its current `contentHash`. Reinserting them into the `.blend` text block changes the file fingerprint and prevents review reuse. Content changes preserve old reviews as stale. Document whether reviewers are AI or human, independence from the author, scope, date, and findings in the evidence.

Joint frames support static rigid transforms only; scale/shear, animation, and constraints are rejected. Contact annotations cannot use modifiers, shape keys, animation, or constraints. Author dynamic surfaces in the actual anatomy rig. The current contract supports integer fps only.

## Save and capture review material

Save the edited `.blend`, then use a separate background process. Capture reloads the saved disk file; it does not include unsaved changes in another editing window. Sources using external linked libraries or cache files are rejected.

```sh
blender --background --factory-startup --disable-autoexec \
  .local/authoring/source.blend --python-exit-code 9 \
  --python authoring/blender_scene.py -- capture --output .local/authoring/capture-01
.venv/bin/python -m authoring check .local/authoring/capture-01/draft.json
```

After adding review records to a captured draft, pass `--review-draft .local/authoring/capture-01/draft.json` on the next capture and choose a new output path. Records remain current only when the saved source, annotations, and sampled six-pose fingerprints match; otherwise they become stale. This mechanism does not determine review approval.

A new output directory contains `draft.json`, `inspection.json`, and `keyposes.json`: source hashes, saved `.blend` hash, annotations, and evaluated world-space vertices in mm at six phases. Capture rejects changed source geometry/topology and invalid references. The 0.001 mm Blender conversion check measures interchange precision, not anatomical acceptance.

`check` returns exit code 2 for incomplete annotations. Even with every annotation filled, `releaseAllowed` is always `false`. Detecting differences between six poses does not validate movement accuracy, continuity, contact, or attachments. Full playback, scrubbing, loop boundaries, muscle/tendon deformation, export parity, and quality, interaction, and performance on physical PCs, tablets, and phones require separate validation.

**The `.blend` is the source of the actual rig and animation.** Running `build` on captured JSON restores annotations only, not the rig or shape keys. It clears the previous rig fingerprint and marks affected reviews stale. Preserve the original `.blend`. The tool does not yet export a completed runtime clip.

## Software checks

```sh
.venv/bin/python -m pytest tests/test_anatomy_authoring.py -q
BLENDER_BIN=/absolute/path/to/blender .venv/bin/python -m pytest tests/test_anatomy_authoring.py -q
```

The first command checks the contract and skips the Blender integration test. The second uses actual Blender to test editing, saving, capture, annotation reconstruction, and source corruption rejection. Its shape-key fixture verifies interchange behavior; it is neither exercise content nor anatomical review evidence.

## Linking movement surfaces to the body map

Once both clips are ready, you can add an optional `atlasIndex` to a local catalog. Choose a new output filename in the original directory.

```sh
python3 scripts/index-anatomy-catalog.py path/to/catalog.json path/to/indexed.json
```

Each clip's `manifest` must be a relative file path inside the catalog directory. The tool verifies the SHA-256 hashes of the clip manifest and `mesh.json`. For each condition, `atlasIndex.manifestSha256` identifies the clip version and `links` maps body map surface IDs to movement surface IDs. Conflicts in side, name or structure type stop generation. Structures without a corresponding map surface are skipped. Generate a new file when the clips or map change. The index records surface membership. Muscle roles and attachment accuracy require separate review.

## Compressing bone motion

The [converter](../../scripts/pack-rigid-motion.py) extracts each bone’s first shape and per-frame rotation and translation from version 2 Float32 clips. It copies all other coordinates, including muscles and tendons, along with the surface indices and phase images unchanged. The separate authoring environment was tested with Python 3.12, NumPy 2.5.5 and SciPy 1.18.1. Run this example from the repository root.

```sh
python3 scripts/pack-rigid-motion.py path/to/catalog.json path/to/packed.json
```

Keep both catalogs in the same directory. Use ASCII letters, digits, underscores or hyphens followed by `.json`. The output file and `packed-clips/` directory must be new. Retain the original catalog and files. The converter adds the original as the first archive and accepts up to seven existing archives. Older saves reopen against their original edition. Copy new phase links after conversion.

The converter checks file hashes (SHA-256) and coordinate sizes. It stops publication if any reconstructed bone vertex differs by more than 0.001 model mm or if a clip does not shrink. This tolerance measures conversion precision. Review movement, attachments, intersections, zoom, selection and saved scenes separately. Direct wrist and elbow controls and calf starting-pose links require reviewed file hashes. Check any newly generated edition with different hashes separately.

## Serving saved editions

Keep the previous catalog and all clip files it references intact. The optional top-level `archives` field in the current catalog is an array of up to eleven objects. The bone converter adds the source catalog to this array, so its input can contain at most ten archive entries. Set each object's `catalog` to a filename in the same directory, such as `previous.json`, and `sha256` to the SHA-256 of the entire JSON file in 64 lowercase hexadecimal characters. Use only ASCII letters, digits, underscores and hyphens before the `.json` extension. Each filename and digest must be unique.

Only saved scenes that differ from the current edition trigger archive checks, in array order. The exercise ID, both clip editions and the explanations must match. The saved state and actual files must also pass validation. Nested archives are ignored. Missing or damaged archives leave the original save intact. The viewer identifies an archived scene with **저장 당시 판본** (Saved edition) and the first eight characters of its catalog digest.

## Fitting the gluteus maximus in a squat

Use the [surface fitter](../../scripts/fit-squat-surface.py) to reauthor the right gluteus maximus in two pinned squat editions. The input clips are separate from the default installation. We tested the tool in a separate authoring environment with Python 3.12, NumPy 2.5.5 and SciPy 1.18.1.

Each directory needs `motion-manifest.json`, `mesh.json` and `motion.bin`. The tool verifies the manifest and file SHA-256 digests. Vertex and face numbers apply only to the pinned editions. An existing output file stops the command.

```sh
python3 scripts/fit-squat-surface.py shallow /path/to/shallow shallow.npy
python3 scripts/fit-squat-surface.py deep /path/to/deep deep.npy
```

Each file contains a Float32 array of 121 frames × 2,689 vertices × XYZ in model mm and source vertex order. The fit retains 32 bone proximity markers and the first and last poses. It limits surface area changes and directional stretch, corrects enclosed volume and applies a constant offset during the bottom hold.

The markers cover only part of the attachment region. Area and volume limits are model quality settings. They cannot estimate muscle fibre strain or force. Review the candidate for intersections, attachment drift and knee and foot motion against the original before creating a separate edition and phase images. Existing catalogs and saved scenes remain unchanged.

## Muscle surfaces and tendon junctions

The optional [surface fitting module](../../scripts/fit_motion_surfaces.py) uses NumPy and SciPy. Coordinates are N×3 arrays in model millimetres. Faces are triples of zero-based vertex indices. Use landmarks and vertex ordering from the same edition.

- `surface_offsets(rest, pose, faces, locked, clearance)` proposes displacements to reduce volume drift and excessive stretch or compression relative to a reference pose on one consistently wound closed shell. Per-vertex distance to nearby structures modulates the correction.
- `volume_offsets(rest, pose, faces, locked, clearance)` holds attachment landmarks fixed on a single closed muscle surface and iteratively checks the resulting volume. Each displacement is limited to the smaller of 2.5 mm and 36% of the clearance above 0.08 mm. Weld coincident vertices only after verifying that they follow the same trajectory.
- `tendon_offsets(muscle, faces, tendon, tendon_faces, markers, locked, rest=rest)` draws designated muscle-end markers toward the nearest tendon surface and spreads the displacement to nearby vertices. The separate tendon and locked vertices stay fixed.

The three functions return candidate offsets for one pose. Compare landmarks and gaps before and after fitting. Check for intersections, surface flips and loop discontinuities, including interpolated poses. The functions guarantee neither collision avoidance nor biomechanical accuracy. Save the result as a new edition and preserve the original.

### Attachment refinement and stretch checks

- Pass a frames × vertices × 3 track, triangles, marker vertex indices and one radius in mm per marker to `refine_attachment_patch(track, faces, markers, radii)`. Edge fractions stay constant throughout the cycle. Adjacent faces share new vertices. The function returns the expanded track, new triangles and the original face index for each triangle. Existing vertex indices remain valid. Subdivision preserves the surface. Adjust marker trajectories afterward and recheck distances and intersections on both sides of the attachment.
- `principal_stretches(rest, pose, faces)` returns the minimum and maximum length ratios relative to the starting pose, in that order, for each corresponding triangle. Use the same vertex correspondence and face list for both poses. Group subdivided faces by original face index so small triangles remain in the comparison. Check orientation reversals separately.
