# Web builds and verification

[한국어](../ko/development.md) · [Movement Anatomy Lab](../../README.en.md)

Install web dependencies using the [quick start](../../README.en.md#quick-start). Run commands from the repository root unless indicated.

## How the movements work

- **Playback and dragging** — The [full-body player](../../apps/web/src/anatomy/fullBody/FullBodyPlayer.tsx) uses one cycle position for both. When the bar passes the same height twice, the [height control](../../apps/web/src/anatomy/fullBody/cycle.ts) finds the time that matches the current ascent or descent.
- **Support and equipment** — [Squats and deadlifts](../../apps/web/src/anatomy/fullBody/standingRig.ts) use both feet as reference points. [Hanging movements](../../apps/web/src/anatomy/fullBody/hanging.ts) reposition the body to keep the midpoint between the hands on the bar.
- **Bones and muscles** — The [surface code](../../apps/web/src/anatomy/fullBody/bindSurface.ts) moves bones as rigid objects and changes muscle shape by blending transforms with different weights at each vertex.

The web app uses React, TypeScript and Three.js with Vite. Optional [typed questions](anatomy-guide.md#scene-questions-and-the-local-model) about catalog clips use Python, FastAPI and a local model.

## Run modes

The [full-body explorer](http://127.0.0.1:5173/) opens at the root URL. The existing `/anatomy` link opens the same map. Both the map and the [detailed atlas](http://127.0.0.1:5173/anatomy/atlas) work without the Python API.

If you have compatible exercise data, set `VITE_ANATOMY_STUDIES_URL` to the [catalog URL](anatomy-guide.md#connecting-an-exercise-catalog) when starting the server.

`npm --prefix apps/web run build` creates a static anatomy viewer. In `npm --prefix apps/web run preview`, the root route `/` opens the full-body explorer. The static build verifies the [bundled files](../../apps/web/static-files.json). Separate exercise catalogs, typed questions and API forwarding are available only on the development server above. After [installing Playwright Chromium](#browser-tests), run `npm --prefix apps/web run test:static` to check the static viewer.

The development server and regular static build include all seven full-body exercises. The filtered `build:demo` excludes all seven. Preview and development use the same default port, so run them one at a time.

### Preview a filtered demo

Each `npm --prefix apps/web run build:demo` creates a new `apps/web/build/demo-<id>/site` with the full-body map, original right leg and notices. It excludes calf starting poses, injury examples, default fallback images and archived editions. The adjacent `inventory.json` records file sizes and SHA-256 hashes outside the site.

If you have the separate files, set `DEMO_WRIST_DIR` in the build process to the absolute path of the folder containing the source catalog. Only wrist flexion and extension, their phase images and explanations from the [pinned edition](../../apps/web/demoPolicy.ts) are added. These files are not in the repository. A version or checksum mismatch stops the build. Searches stay in the tab and favorites are saved in the browser.

Replace `<id>` below with the value printed by the build. The test uses Playwright Chromium and a temporary loopback server. Preview at `http://127.0.0.1:5173/`.

```sh
npm --prefix apps/web run test:demo -- build/demo-<id>
npm --prefix apps/web run preview -- --outDir build/demo-<id>/site
```

## Tests and dependency checks

Run `npm --prefix apps/web test` for web unit tests and `npm --prefix apps/web run build` for a production build. Some [browser tests](#browser-tests) require separate exercise data.

Run `python3 -I -B scripts/check_security.py` with Python 3.11+ to check the Git index for sensitive files and dependency lock consistency offline. To run it before each commit, first check for existing hooks, then use `git config --local core.hooksPath .githooks`. Check a web build separately with `python3 -I -B scripts/check_security.py --dist apps/web/dist`. These checks do not query vulnerability databases.

CI runs `python3 -I -B scripts/check_security.py --python-advisories` before installation. After the index checks pass, this option uses the authenticated GitHub CLI (`gh`) to send package names and versions from the Python lock file and build requirements to GitHub. CI stops if a GitHub-reviewed advisory applies or if the lookup fails. Withdrawn advisories are excluded.

Before installing web dependencies, CI checks the lockfile against [npm advisories](https://docs.npmjs.com/cli/v11/commands/npm-audit/). The command below overrides offline mode and sends package names and versions, including development, optional and peer dependencies, to the official npm registry. A `high` or `critical` finding or a failed lookup stops verification.

```sh
(cd apps/web && npm audit --package-lock-only --include=dev --include=optional --include=peer --ignore-scripts --offline=false --audit-level=high --registry=https://registry.npmjs.org)
```

[CI](../../.github/workflows/verify.yml) checks security before installation on pushes and pull requests, then runs unit tests, regular and restricted demo builds with output checks, and browser tests in parallel. Four separate runners share the 3D suite, each running one test at a time. The required `verify` check aggregates their results. Two runners share the desktop and touch viewport checks for the static viewer. File inventory and hash checks run for both builds even when browser tests are skipped.

CI skips browser tests only when a successful full push run started in the same repository within the past 24 hours. A push to `main` must match that exact commit. On other branches the run must cover the first parent, and changes must be limited to public documentation and guide images. Missing evidence, full workflow reruns, pull requests, and scheduled runs trigger the full suite.

Full verification is also scheduled on the default branch every Monday at 00:27 UTC (09:27 Korea time). [GitHub scheduled runs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can be delayed, and GitHub can disable schedules in public repositories after 60 days of inactivity.

## Browser tests

```sh
(cd apps/web && npx playwright install chromium)
```

The same installation works for the static and filtered demo tests. Use the same browser path for installation and testing. Start the development server and run `npm --prefix apps/web run test:anatomy` in another terminal. For a different port, set `WEB_URL=http://127.0.0.1:5181`. These checks use software rendering to exercise real meshes, restoration, and failure paths. They do not establish GPU performance or replace physical-device checks.

Tests that require motion data also need the matching catalog and test-specific environment variables. The default run skips these cases.

## Catalogs and clips

The catalog is a [Study-format](../../apps/web/src/anatomy/motion.ts) `{ "version": 1, "studies": [...] }` document. Use the optional `bodyAreas` field to list the [area IDs](../../apps/web/src/anatomy/bodyAreas.ts) where an exercise appears. The optional `initialView` field accepts `front`, `back`, `side`, `above` or `oblique` per exercise. Try a front view for wrist deviation, a side view for seated knee extension and an overhead view for trunk rotation. Set `initialStructure` to the ID to highlight on opening. List structure IDs common to both clips in `frameStructures` to frame their full trajectories. Use **전체 맞춤** (Fit all) to see all structures.

SHA-256 checks cover each clip manifest and the surface and frame files listed in it. Host the catalog and clips on the same server, and allow the web app via CORS if it is on another origin. Access the app over HTTPS or localhost. Use relative clip paths under the catalog directory. Redirects and paths outside it are rejected. The catalog limit is 2 MiB and the clip manifest limit is 1 MiB. Each transfer has a 60-second deadline by default, 180 seconds for individual clip files and 20 seconds for the supplemental atlas. On failure, check connectivity and file versions before retrying.

Exercise scenes show layer controls for the structures present. Set `sourceLayer` to `ligaments`, `discs` or `cartilage` for ligaments, intervertebral discs or cartilage, respectively. Each clip supports up to 96 MiB for `mesh.json` and 112 MiB for `motion.bin`. List structure IDs shared by both clips in `focusStructures` to enable **관절 확대** (Zoom to joint). When the list includes the kneecap, the view centers on it with space for adjacent bones. After zooming to the selection or joint, switch to the front, side or oblique view. Use **전체 맞춤** (Fit all) to exit the close-up.

Copy a link from **운동 단계 링크** (Exercise phase link) to open a confirmed exercise. A planning tool using the same catalog can append three URLSearchParams-encoded fields to `/anatomy/studies#`. Use the study `id` as `exercise`, the chosen clip’s `manifestSha256` as `variant` and the phase `label` as `phase`. Playback starts paused at the first frame of that phase. Omit personal data, health details and external file URLs. Mismatched versions and ambiguous phases are rejected.

If 3D is unavailable, the body map and calf view show fixed reference images, and the injury guides show an image for each step. Motion clips can optionally provide a representative pose for each phase. Place JPEG files starting at `phase-0.jpg` in phase order next to the clip manifest and list each file’s `bytes` and `sha256` under `files` in that manifest. Each image is limited to 2 MiB. Stills do not reflect camera or layer changes.

## Clip format and phase notes

Clip manifest `schemaVersion` 1 uses scaled Int16 coordinates. To preserve small gaps at attachment surfaces, use version 2 with `coordinateScale: 1` and store millimetres as Float32. Both formats use little-endian values ordered by structure, frame, vertex, then XYZ. Float32 doubles the coordinate file size for the same structures and frame count.

Version 3 from the [converter](anatomy-authoring.md#compressing-bone-motion) also uses little-endian Float32 with `coordinateScale: 1`. In `mesh.json` order, each `bones` structure stores the first frame’s XYZ vertices once, followed by a unit rotation quaternion XYZW and translation XYZ (mm) for each frame. Rotation precedes translation. The first transform is the identity. Other structures retain version 2 ordering. Both the file and the equivalent full sequence of vertex coordinates must fit within 112 MiB.

The optional clip manifest field `supportReferenceMm` draws a fixed line between the initial heel and forefoot landmarks. Supply two distinct points in source millimetres with the same Z height, heel first. For example, `[[-72,-44,-77],[-128,-174,-77]]` places both points at a ground height of −77 mm. Isolating a structure hides the line. The guide cannot establish actual foot contact or pressure.

Catalog phases can link to three lessons on force and muscle length, sarcomere filament sliding, and the force demand of an illustrative load.

Choose **비스듬히** (Oblique) to look down from the front and see depth, such as a knee bending backwards in a side-lying exercise. An optional exercise-level `comparison` object adds the model scope (`limitation`) below the phase description. In **두 조건 비교** (Compare), it also shows what to look for (`lookFor`). Both fields are required when present. Changing either updates the saved scene version.

Use the optional `structureNotes` field on a phase to associate a structure ID with an anatomy note, an observation cue, and a reference link. Readers can select the structure from that phase. Changing the notes also changes the saved scene's content version.

To provide single-view text, add an optional `guide` to each catalog entry in `clips[]`. Supply an overview in `guide.observation`. In `guide.phases`, match each study phase’s order and `label` and provide its condition-specific `explanation`. The optional `observations` object maps structure IDs to cues. Each ID must occur in the clip and that phase’s `structureNotes`. For a phase linked to the load lesson, an optional `demand` explains the pose before the separate elbow example. These fields contribute to the saved edition. To support existing saves, list the previous catalog file and hash in `archives` and retain its clips.

## Clip playback and direct manipulation

### 1. Returning to the same elbow pose from either direction

Flexion and extension can run at different speeds, so frame numbers alone are a poor guide to joint angle. The [elbow model](../../apps/web/src/anatomy/elbowPose.ts) centers the ulna vertices and fits their rotation by least squares. The forearm and hand bones rotate around the joint axis. [Cubic Hermite interpolation](../../apps/web/src/anatomy/angularSamples.ts) reconstructs muscle surfaces between poses sampled at uneven angle intervals.

[Tests with a synthetic clip](../../apps/web/src/anatomy/elbowPose.test.ts) check the angles of all 121 frames and sample coordinates on five muscle surfaces after reversing direction and returning to the same angle.

### 2. Handling a fingertip target beyond reach

In a side view of the palm-up right arm model, wrist flexion shortens the projected distance from the elbow to the center of the middle finger's distal phalanx. The [inverse kinematics solver](../../apps/web/src/anatomy/handIK.ts) uses bisection to recover wrist flexion from that distance. It then subtracts the wrist's contribution to the target direction to find elbow flexion.

If the target is out of reach, the solver prioritizes direction and the viewer marks the target and modeled fingertip separately. A [browser test](../../apps/web/anatomy-e2e/handTarget.spec.ts) drags the target out of reach and back, checking that the elbow returns to 35° and the wrist to 13°.

### 3. Matching phases across clips of different lengths

The same frame number can fall on the way down in one clip and on the way up in another. The [player](../../apps/web/src/anatomy/motion.ts) maps progress within the current phase to the corresponding phase in the other clip. In a [synthetic example with 30 and 37 frames](../../apps/web/src/anatomy/motion.test.ts), the player pairs the start of phase three at indices 14 and 7, and the end at 19 and 9. Frame indices start at zero.

### 4. Keeping a saved pose paired with its original explanation

Changing phase boundaries or notes can change the meaning of a saved frame. [Scene restoration](../../apps/web/src/anatomy/motionScene.ts) checks the asset, motion and explanation versions of both clips, consulting registered archives if necessary. If no edition matches or the [archive catalog fails its hash check](../../apps/web/src/anatomy/motionArchive.test.ts), the app stops loading and keeps the saved scene intact.
