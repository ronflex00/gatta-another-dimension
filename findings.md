# Findings & Decisions

## Requirements
- Source brief: PROMPT_CLAUDE_CODE_GATTA.md (user upload, 2026-12-14). Its key rules are summarised here.
- Desktop browser 3D portfolio, ~60 FPS on a decent PC; a simple fallback page on mobile.
- Stack: React + Vite + TS strict, three + R3F + drei, Tailwind, GSAP, Zustand, Rapier, Vitest + Playwright.
- Art direction "Urban Rebellion": cel-shaded anime 3D + explosive 2D UI, inspired by the energy of Persona-style UIs, but 100% original.
- Palette: #111116 / #EF3E42 / #FFF4E6 / #F7C843 / #5BBEC8. Fonts: Barlow Condensed, Space Grotesk, IBM Plex Mono (self-hosted).
- Avatar: young Black man, warm dark skin, short natural kinky hair / small afro (no dreads), anime face with blink, ~7 heads tall, hoodie (red or black+red), dark cargo pants, white+red sneakers, crossbody bag. ≤15k tris, ≤3 MB.
- Clips: Idle, Walk, Run, BasketballIdle, Dribble, AimShot, Shoot, Celebrate.
- Git: local commits only. No push, merge or deploy without explicit agreement. Do not touch the old Phaser portfolio.
- Stop after each phase with the standard report.

## Research Findings
### Machine (2026-12-14)
- Arch Linux, 16 threads, 14 GB RAM, AMD RX 7600-class dGPU + Radeon 680M iGPU.
- Node v26.13.1, npm available.
- **Blender 5.3.1 installed** (pacman, full system upgrade 2026-12-14). Headless smoke test OK: `blender -b --factory-startup -P script.py -- out.glb` exported a sphere + armature GLB (70 KB).
- gltf-transform: not installed globally. Use `@gltf-transform/cli` 4.5.1 as a devDependency.
- Playwright browsers already cached: chromium-1255, chromium_headless_shell-1255. Headless WebGL will probably use SwiftShader (software rendering), so FPS measured headless is NOT representative. Real FPS must be measured in a headed browser with the GPU.

### Latest npm versions (npm view, 2026-12-14)
| Package | Version |
|---|---|
| three | 0.187.0 |
| @react-three/fiber | 9.8.2 (peer react >=19 <19.4) |
| @react-three/drei | 10.7.9 |
| @react-three/rapier | 2.2.0 (peer fiber ^9.0.4, three >=0.159) |
| @react-three/postprocessing | 3.2.2 |
| react | 19.3.1 (fits within fiber's <19.4) |
| vite | 8.4.3 |
| typescript | 7.0.2: check the tooling (vite plugins, typescript-eslint) at scaffold time; fall back to latest 6.x/5.x if something breaks |
| tailwindcss | 4.3.5 |
| gsap | 3.15.1 |
| zustand | 5.1.0 |
| vitest | 5.1.2 |
| @playwright/test | 1.66.0 |

### Skills
- Gatta had downloaded the skills as `.skill` zip archives in `~/Téléchargements` (not installed). On 2026-12-14 I installed the 23 that the brief needs into `~/.claude/skills/`, and the session recognises them: brainstorming, design-system, executing-plans, finishing-a-development-branch, input-systems, level-design, performance-optimization, physics-tuning, procedural-gen, prototype-fast, requesting-code-review, save-systems, shader-programming, systematic-debugging, test-driven-development, threejs-gltf-loading, threejs-materials-lighting, threejs-scene-setup, ui-styling, ui-ux-pro-max, using-superpowers, verification-before-completion, writing-plans.
- Already available beforehand: planning-with-files, router, create-game-assets, camera-systems, game-feel, game-ai, game-ui-ux, audio-design.
- Not installed: the other-engine skills (Godot, Unity, Unreal, Roblox…) in the same folder, which this project does not need.
- No React Three Fiber skill exists (a gap the router acknowledges); threejs-* gives the three.js r187 API, and the R3F specifics are verified against the installed package types.

## Technical Decisions
| Decision | Rationale |
|----------|-----------|
| 1 unit = 1 m; character ~1.75 m; ball Ø 0.24 m; rim height 3.05 m, rim inner Ø 0.45 m | Real proportions make the physics tuning credible |
| Avatar faces +Z, origin at the feet | Standard glTF convention; the controller rotates the root |
| Kinematic character controller (Rapier KCC) rather than a dynamic body | Predictable movement, slopes and steps, no jitter |
| Fixed-step physics (Rapier default 1/60) plus an interpolated render | Smooth on 120/144 Hz screens |
| Mobile detection = coarse pointer + small viewport → 2D fallback page, which reuses the recruiter-mode components | One content source, no 3D on mobile |
| Recruiter mode lazy-loads nothing from three | Fast access; the 3D chunk is code-split |
| Portfolio content in typed `src/content/` | Overlays and recruiter mode share the same data |

## Issues Encountered
| Issue | Resolution |
|-------|------------|
| Remote repo empty, previous sprints lost/never pushed | Restart from zero (Gatta's decision) |

## Resources
- Repo: https://github.com/ronflex00/gatta-another-dimension (empty at clone time)

## Phase 3: world performance (measured 2026-12-15)
Tool: `tools/measure-perf.mjs` (vite preview of `dist`, headless Chromium on the real GPU: ANGLE Vulkan, AMD Radeon RX 7600S, vsync and frame cap off, DPR capped at 1.5, 1440×900). FPS = frames counted over 3 s; draw calls and triangles from `renderer.info` at that view.

| View | Before (Phase 2 test level + GLB avatar) | After (Phase 3 district) |
|------|------------------------------------------|--------------------------|
| spawn | 1211 fps · 67 calls · 56,960 tris | 829 fps · 90 calls · 170,490 tris |
| spawn-wide | 2499 fps · 63 calls | 1145 fps · 86 calls · 168,858 tris |

- Draw-call budget: < 150 (brief). Highest seen anywhere in the WIP captures and e2e runs: 90.
- How it stays low:
  - all buildings and ground are merged into one geometry per render layer (solid, lit, neon, puddle);
  - signs and murals are two 2048 px canvas atlases, one quad mesh each;
  - each of the 9 prop kinds is one InstancedMesh per layer;
  - cables and lanterns are merged;
  - life (pigeons, wings, clouds, smoke, leaves, passers-by) is one InstancedMesh each;
  - a single shadow-casting sun, its 2048 shadow map following the player.
- Not measured here: frame rate on a weaker integrated GPU, and the feel in `npm run dev` (Gatta tests it). SwiftShader (the CPU renderer used by the e2e) needs `workers: 1`: three parallel workers starved each other and timed out.
- The life simulation clamps dt to 50 ms per frame, so below 20 fps it runs in slow motion instead of jumping. This is visible only on software rendering.

## Phase 3.5: personal touches, performance (measured 2026-12-15)
Same tool and machine as Phase 3.

| View | Before (Phase 3) | After (Phase 3.5) |
|------|------------------|-------------------|
| spawn | 829 fps · 90 calls · 170,490 tris | 1027 fps · 91 calls · 180,234 tris |
| spawn-wide | 1145 fps · 86 calls · 168,858 tris | 1141 fps · 88 calls · 178,998 tris |

- FPS varies a lot between runs on this machine (the spawn value went up, not down): treat it as "well above 60", not as a precise number.
- Draw calls added: +1 for the two waving flags (one merged cloth), +1 for the LED ticker (both faces in one geometry), up to +4 for the cat (body, tail, head, eyes or "z"), culled when out of view.
- Added for free: every static model (mast, baobab, car rapide, dumpster, arcade, speakers, easel, ticker frame, crates, wall hardware) is merged into the existing city layers; the mural, the 3 GATTA tags, the poster, the car panels, the easel painting and the wax awning are painted into the existing mural atlas.
- Flag of Senegal: checked against https://commons.wikimedia.org/wiki/File:Flag_of_Senegal.svg (900×600, bands of 300, star centred at (450, 300), circumradius 100, colours #00853F / #FDEF42 / #E31B23). No legal colour spec exists (https://crwflags.com/fotw/flags/sn.html); https://en.wikipedia.org/wiki/Flag_of_Senegal describes the same design.

## Phase 4: court, performance (measured 2026-12-15)
Same tool and machine. New `court` view: standing at the gate, looking at the hoop.

| View | Phase 3.5 | Phase 4, run 1 | Phase 4, run 2 |
|------|-----------|----------------|----------------|
| spawn | 1027 fps · 91 calls | 1076 fps · 96 calls · 186,892 tris | 863 fps · 96 calls |
| spawn-wide | 1141 fps · 88 calls | 709 fps · 88 calls · 183,032 tris | 1039 fps · 88 calls |
| court | — | 893 fps · 85 calls · 179,144 tris | 703 fps · 85 calls |

- The two runs differ by up to 45 % on the same build: the FPS numbers only say "far above 60" on this GPU.
- Draw calls: the floor, lines, hoop and rack are merged into the city layers (0 extra); rim +1, net +1, ball +2 (body and outline). Highest seen: 96 (budget < 150).
- The four floodlights are real `SpotLight`s (no shadows). Lights in three.js cost per pixel on every lit material, not draw calls: on a weak integrated GPU this is the first thing to measure. A cheaper fallback, if needed, is to keep one or two spots and the baked light pools.
- Ball seams: two great circles and two small circles of 55° around ±x (like a real ball, the curved seams cross only the equator seam). The seam distance function is shared by the texture and the tests.

## Phase 5: 5 SHOTS CHALLENGE (2026-12-15)

### Physics: Rapier for the player, a small integrator for the ball
- @react-three/rapier 2.2.0 is compatible (peer deps fiber ^9, react ^19, three ≥ 0.159; rapier3d-compat 0.19.2) and keeps driving the player capsule and the world colliders.
- The ball uses its own fixed-step integrator (`src/game/minigame/ballPhysics.ts`): semi-implicit Euler at DT = 1/240 s, g = 9.81 m/s², light air drag 0.02.
- Why not a Rapier rigid body for the ball:
  1. Rapier has no torus primitive. The rim would have to be a ring of small spheres or a trimesh, both of which give bumpy deflections on the rim.
  2. The integrator is analytic: sphere vs exact torus (tube 0.011 m), sphere vs boxes (backboard, pole, arm), sphere vs plane (floor). The same code runs in Vitest without WASM, and the same input always gives the same path (a determinism test covers this).
  3. The shot model uses that same integrator to find the exact speed of a perfect shot by bisection, so the game and its tests agree.
- Restitution: floor 0.78 (a 2 m drop bounces back up to 0.9–1.3 m), rim 0.55, backboard 0.62, post 0.4.
- Friction: floor 0.18, rim 0.25. Under 0.35 m/s of normal speed a contact stops bouncing. The ball sleeps below 0.06 m/s for 0.35 s: no jitter at rest (tested).
- Basket sensor (`BasketDetector`):
  - armed when the ball's centre crosses the rim plane downward inside the ring;
  - counted once when it then goes below rimY − r;
  - a ball coming from below never counts.
  - Tests cover: swish, rim-in, ball coming up from below, and a ball that touches the rim and falls outside.

### Shot model and difficulty (`src/game/minigame/shot.ts`)
- Each spot has a launch angle computed for a 45° entry into the hoop. The speed of the perfect shot is found by bisection with the integrator (cached per spot).
- Gauge: ping-pong over `chargeTime` = 1.0 s. Perfect zone 0.70–0.86 (centre 0.78), drawn in gold on the gauge.
- Outside the perfect zone the speed changes by `spread` 0.5 per unit of gauge.
- **Assist** (`SHOT.assist` = 0.35): removes 35 % of the speed error and of the aim error. Aim errors under `aimSnap` (1.2°) are cancelled. The aim is capped at ±12°. Raise `assist` for an easier game, lower it for a harder one; 0 = raw, 1 = every shot perfect.
- Difficulty sweep (60 rounds of 5 shots, seed 7, simulated players):

  | Player | Timing σ | Aim σ | Average out of 5 |
  |---|---|---|---|
  | precise | small | small | ≈ 4.97 |
  | average | 0.12 s | 2.5° | ≈ 2.2 |
  | weak | larger | larger | ≈ 1.3 |

  The brief's target (an average player makes about 2–3 out of 5) is asserted by `shot.test.ts`.
- Spots: 2 next to the key (Raquette gauche / droite), free throw, wing, 1 behind the 3-point arc.
  - Baskets are worth 2 points, the long shot 3 (it was simple: `pts` per spot). Maximum 11.

### Animation clips and the ball
- New clips in `build_avatar.py`, keyed every frame, in place, same rig: BasketballIdle, Dribble, AimShot, Shoot, Celebrate.
  - The arms use a two-bone IK that also places the palm; the ankles stay planted.
- The script writes `src/game/avatar/avatarClips.json`, in glTF axes:
  - `shootRelease` = 0.4 s: the ball leaves the hand at that clip time;
  - the ball socket at AimShot and at the release;
  - the dribble timings (letGo 0.2, floor 0.55).
- The game reads that JSON instead of hard-coding the times. `avatarAsset.test.ts` checks the real GLB against the JSON: the socket at 0.4 s is within 3 cm of `releaseBall`, and the ball stays ≥ 0.25 m from the skull.
- At runtime the ball follows the `Hand_R` bone plus the measured socket. In flight it switches to the integrator.

### Quality and audio
- `src/game/render/quality.ts`: auto / high / low.
  - Low keeps 2 floodlights (opposite corners), a 1024 shadow map instead of 2048, and the light intensity ×1.5.
  - Auto switches to low once, after more than 3 s under 50 fps (2 s warm-up).
- Known cost: going to low hides two `SpotLight`s, which changes the light count and recompiles every lit material once. On a CPU renderer that freezes for 0.5–2 s; on a real GPU it is a short hitch, once.
  - The e2e specs therefore pin the quality (`e2e/pinQuality.ts`); otherwise phase2 failed when the switch happened mid-test.
- Audio: there was no audio bus yet, so a minimal one was added (`src/audio/bus.ts`: lazy AudioContext, master gain for mute, sfx gain).
  - Every sound is synthesized in WebAudio (`sfx.ts`): bounce, board, rim, net, a short crowd. No samples.
  - M toggles mute; the choice is saved.

### Phase 5 performance (measured 2026-12-15, `node tools/measure-perf.mjs`, RX 7600S, ANGLE Vulkan)
| View | Run 1 | Run 2 |
|------|-------|-------|
| spawn | 1280 fps · 96 calls · 186,892 tris | 1232 fps · 96 calls |
| spawn-wide | 1225 fps · 88 calls | 1168 fps · 88 calls |
| court | 1143 fps · 85 calls | 1139 fps · 85 calls |
| 5 SHOTS, ball in flight, high | 1138 fps · 79 calls · 170,144 tris | 1131 fps · 79 calls |
| 5 SHOTS, ball in flight, low | 1282 fps · 80 calls | 1295 fps · 80 calls |
- Low quality does not change the draw calls (lights cost per pixel, not calls). It gains ~13 % fps here, mostly from the two hidden spot lights and the smaller shadow map.
- In the Playwright browser (swiftshader, CPU) the same scene runs at ~6 fps: that number only shows that the CPU fallback works.

## Phase 6 — 0. Less « GATTA » in the city (2026-12-16)

Rule applied: the name appears only where it means something — the intro and the site title, the small HUD/menu logo, the content overlays, and **one** signature in the world. Captures before/after of the same views: `docs/screenshots/phase-6/branding/before-*.png` / `after-*.png`; the two court names side by side: `court-names-compare.png`.

### Inventory of the name in the 3D world and the UI
| Where | Text | Decision | Replaced by |
|---|---|---|---|
| Intro (`Intro.tsx`) | « Gatta / Another Dimension » | keep | — |
| Site title + meta (`index.html`) | « GATTA: ANOTHER DIMENSION » | keep | — |
| HUD logo (`Hud.tsx`) | « Gatta // Another Dimension » | keep | — |
| Content overlays, recruiter mode (`portfolio.ts` identity) | name, project title | keep | — |
| « Recherche alternance » poster, bottom corner | « GATTA » | **keep: the one signature in the world** | — |
| Court arch sign (`courtLot.ts`) | « GATTA STREETBALL » | replace | « 221 COURT » (default) or « STREETBALL »: Gatta picks; `?court=streetball` to compare |
| Wall behind the hoop (`lot-n` mural) | big « GATTA » tag | replace | wordless composition: target + bold arrows |
| Back of the court sign | « GATTA » tag | replace | chevron band (red / cream / yellow) |
| Court floor, centre half-circle | « GATTA » tag | replace | ball emblem (ring + seams) |
| Roller shutter, main street | « GATTA » tag | replace | abstract character on a slab with an arrow |
| Alley dumpster | « GATTA » sticker | replace | round abstract character sticker |
| LED ticker near Projets | « GATTA — ANOTHER DIMENSION » | replace | « ANOTHER DIMENSION » (name stripped from the title) |
| Easel painting | « G. » signature | remove | — |
| Alley-end mural | « DIMENSION » tag | replace (text density) | the one big abstract character |
| West-end mural | « CODE » tag | replace (text density) | target + arrows |

### Text density and hierarchy
- `src/game/world/worldText.ts` lists every readable text in the world with its letter height; `worldText.test.ts` enforces: the name once (poster), no words on seeded murals, ≤ 4 worded shop blades (none on a section landmark), the 8 section signs with the largest letters, ≤ 36 texts in all.
- Before → after: 55 → 35 readable texts (`worldTexts().length`); worded shop blades 17 → 4, the 13 others show a neon pictogram (cup, bowl, note, scissors, moon, key, flame, drop).
- Letter heights: section signs 0.445 m (unchanged). The court sign was 0.49 m (bigger than the sections) → same panel height as a section sign (0.72 m). Blade letters capped at 0.30 m (were 0.63 m). The DAKAR → BORDEAUX mural's painted letters 1.04 m → 0.44 m (still readable from the plaza, see `after-journey.png`).
- Kept on purpose: the Senegal references (flags, DAKAR → BORDEAUX mural, car rapide « 221 », wax awning, baobab) and the « Recherche alternance » poster.

## Phase 6 — avatar motion diagnostic (2026-12-16, before any change)
Recorded with `node tools/record-avatar-motion.mjs before` (GPU Chromium, main street and west street, side and 3/4 views): docs/screenshots/phase-6/avatar-motion/before.webm and before-metrics.json. Contact = lower foot within 1.5 cm of its lowest point.

| Segment | Speed | Planted-foot slip, mean / p90 (m/s) | Hip bob (m) |
|---|---|---|---|
| idle | 0 | 0.004 / 0.006 | — |
| walk, side | 2.4 | 0.90 / 3.75 | 0.065 |
| walk, 3/4 | 2.4 | 0.75 / 3.87 | 0.066 |
| run, side | 5.6 | 1.76 / 6.41 | 0.095 |
| run, 3/4 | 5.6 | 3.82 / 9.99 | 0.094 |
| stops (walk → idle, run → idle) | → 0 | 0.15–0.20 / 0.33–0.92 | — |

What is wrong, from the video, the samples and the clip code (`pose_fn` in build_avatar.py):
1. **The clips are sine curves**, not poses: every joint is `A·sin(phase)`, so there are no contact / down / passing / up poses, no ease into the contact, no hold.
2. **Feet slide.** The planted foot is not locked: it still moves at contact (heel strike while the foot travels forward) and at push-off. Stops slide 15–20 cm/s because Walk → Idle is a 0.22 s cross-fade while the body still moves.
3. **Shuffling swing foot:** the ankle clears the ground by only ~1.7 cm at mid-swing in the walk; the foot barely lifts.
4. **No heel–toe roll:** the foot angle is a fraction of the thigh angle; no heel strike, no toe-off.
5. **Hips:** the vertical bob is a pure cos(2φ) (6.5 cm walk, 9.5 cm run) not tied to the contacts; no lateral weight shift over the standing leg; the pelvis twist is ±0.09 rad with the shoulders counter-rotating only ±0.06: the upper body looks rigid.
6. **Arms:** symmetric sine swing from the shoulder only, small in the walk (±0.38 rad); in the run the elbows are locked near 90° (−1.1 rad constant), which reads as robotic. No delay between the shoulder and the elbow (no overlap), no hand relaxation.
7. **Torso and head:** constant lean; the head counter-rotates by a sine; no look-around, no stabilisation of the gaze.
8. **Idle:** a 3 s breathing sine on the chest and a small head sway; legs straight and symmetrical, weight on both feet, arms hanging in an A shape: it looks frozen.
9. **Transitions:** hard state switches (Idle / Walk / Run thresholds + 0.22 s cross-fades). No start or stop motion, no lean when accelerating, braking or turning; the facing turns at a fixed rate (TURN_RATE 14) with the whole body rigid.
10. **Speed match:** Walk's natural ground speed is 3.37 m/s for a 2.4 m/s walk (played at 0.71×), so the stride is too long for the speed: big compass steps.
11. **Locks:** a vertex-shader sway of the whole mass (tips lag ≤ 5 cm, plus a tiny idle wobble): they move as one block, do not swing per lock, do not react to stops or turns with any inertia, and their geometry (40 thick tubes of almost constant radius) reads as blocks.
12. **Hands:** mittens (no finger bones), so no grip on the ball and no relaxed hand.
13. **Menu pose « Expériences »** (Run 0.18): elbows at right angles, frozen posture, block locks: same causes as 5–6 and 11.
14. **Basketball clips:** IK keyframes (correct ball contact) but the same stiffness: no knee load before the jump, no follow-through of the wrist and the arm after the release, no weight transfer.

## Phase 6 — avatar motion, in-game fixes (2026-12-16)
- **Walk and Run never played in dev**: React StrictMode runs mount → cleanup → mount; the cleanup's
  `stopAllAction()` stopped every loop and the remount only restarted Idle, so the legs stayed in the
  bind pose while the body moved (that is also why the « before » foot-slide numbers equal the body
  speed). Fixed by `startLocomotion()` on every mount (test `locoActions.test.ts`, red then green).
  Production builds have no double mount, but the bug would come back with any remount.
- **The character controller keeps the capsule 2 cm off the floor** (`createCharacterController(0.02)`):
  the avatar is now lowered by `CONTROLLER_OFFSET` so the soles touch the ground.
- **Idle feet floated** 1–4 cm (82_08 ground estimate, one foot off): the still clip now goes
  through `plant_feet` with zero travel (a foot down for the whole loop is one long stance).
- **Bind space ≠ model space**: the skin's bind space of the quantized GLB is offset ~−0.99 m in y,
  so heights must be measured on the loaded scene's rest pose, never from `boneInverses`, and
  `skeleton.pose()` must not be used on this rig (it writes bind-space matrices).
- **Foot locking** (`footLock.ts` + `legIk.ts`): the lowest sole point (heel then ball, chained
  handoff) of a planted foot stays where it landed; two-bone IK keeps the bone lengths, the knee
  plane and the animated foot orientation; a dragged foot lets go past 25 cm; standing still, a
  foot more than 6 cm from its idle place takes an eased 5 cm-high settle step (one foot at a time);
  a teleport resets the locks.
- In-game sole drift per contact (`tools/record-avatar-motion.mjs`, max over the segment):
  walk 0.2–0.5 cm, run 1.3 cm, walking stops 0.3–1.9 cm, running stops 0.1–2.4 cm, walking turns
  0.5 cm, running turns 1.8 cm, shot 1.7 cm. Before the lock (blend only): stops 6–20 cm.

## Phase 6 — avatar model (2 bis), lock physics, shading, LOD (2026-12-16)
- **Proportions** (measured by the preview's grid: crown height / (crown − chin)): 7.7 heads for
  1.76 m, head 0.228 m (before: 7.57 heads, head 0.233 m). Grid renders in
  `docs/screenshots/phase-6/avatar-model/proportions-grille-avant-apres.png`.
- **Locks**: 64 tapered tubes (40 before), radius bulges and fine tips, gravity-driven paths,
  some crossing at the back, never across the face (front locks are pushed to the side), hairline
  lowered from 7.8 to 6.2 cm above the eye line. Grouped in 14 bundles by root *and* hanging
  direction: grouping by root only put front and side locks on one chain, and turning that chain
  lifted the front locks like antennae when running.
- **Lock spring physics** (`lockSpring.ts`): one chain of 3 bones per bundle (Lock{c}_1..3 + end
  joint), particles pulled to the rest shape (stiffness 380/220/120 /s², damping 12 /s relative to
  the head, air drag 0.3 /s), segment lengths kept, swing capped at 5/9/13 cm per joint, pushed out
  of six spheres (cranium, face, neck, upper back, shoulders) whose radius is shrunk per chain to
  the rest shape so nothing fights at rest. Gravity acts only beyond the authored shape (head
  tilts). A first version (stiffness 170/95/55, no cap) let the tips stray 38 cm when running.
  In game: tips trail ≤ 13 cm on a run, swing forward on a stop and settle within ~1 s.
- **Shading** (`toonify.ts`, `surfaceLook`): shadows tinted at constant luminance (warm on skin,
  cool violet on fabrics), warmth on the lit skin, a thin rim light, cel highlights by material
  (metal 0.65, leather 0.07, rubber 0.04, cotton 0). A highlight on skin read as plastic (a pale
  disc on the forehead) and was removed; the first leather highlight (0.22) looked like vinyl.
  Locks get thin rings along their length (texture of locs).
- **Outline**: width from the avatar's distance to the camera (0.0016 m per metre, clamped
  1.8–7.5 mm), half as wide on the locks: fine in close-ups, unchanged at the game camera.
- **LOD** (`avatarLod.ts`): a light lock mesh (`toon_locks_far`, 2.8 k triangles instead of 6.7 k,
  same bones) and no folds / laces / seams beyond 9.5 m (back under 8 m). The orbit camera zooms
  out to ~12 m, so a 16 m threshold never fired. The GLB has one skinned mesh with a primitive per
  material, so the LOD keys on materials, and the far material is one colour step off so the
  optimizer does not merge it. The LOD must only touch the primitives it manages: setting
  `visible` on everything re-showed the sunglasses lenses.
- **Foot lock fix**: past max slip, a foot whose partner was mid-step was released *without* a step
  and glided ~21 cm back (reproduced twice on the 3/4 walking stop). It now holds until the other
  foot lands (hard limit 45 cm) and always leaves with a lifted step.
- **Basketball clips**: `contrapposto()` adds weight on one leg (pelvis roll with the legs
  counter-rolled), pelvis yaw with a stronger shoulder twist, the chest lagging the legs on the
  shot, a head follow-through after the release, the dribble shoulder dipping with the push. The
  release time (0.4 s) and the dribble timings are unchanged; the ball sockets are recomputed from
  the poses.
- **Menu poses**: regenerated from the new clips; Expériences uses the mocap run (no right-angle
  arms), Loisirs the full fist-up frame (the 0.31 s frame was mid-raise, a right angle), Contact a
  step toward the viewer, Parcours the widest walking stride.


## Phase 6.B — Posture du haut du corps et clip de tir (2026-12-18)

### Posture : diagnostic en vue de profil stricte
Mesuré sur le GLB livré, clip seul (sans IK runtime), 40 images par clip, avec `tools/measure-posture.mjs`
(`src/game/avatar/posture.ts`). Les angles sont comptés depuis la verticale, positifs vers l'avant. Les distances
sont en cm, positives vers l'avant. « Ligne d'aplomb » : tête (milieu des yeux), épaules, hanches (articulations),
genoux, chevilles. Le centre de gravité est calculé avec les masses segmentaires de Winter.

| Clip | buste (hanches→épaules) | bassin (Hips→Spine) | épaules / hanches | chevilles / hanches | CG / chevilles | CG dans l'appui |
|---|---|---|---|---|---|---|
| Idle **avant** (45c18a9) | **−2,0°** | −7,1° | **−1,9 cm** | **−13,6 cm** | 12,8 cm | 8,7 cm |
| Idle **après** | **+0,4°** [−1,6 ; 1,7] | −7,1° | **+0,4 cm** | **−3,4 cm** [−4,6 ; −2,5] | 4,7 cm | 13,2 cm |
| Walk (inchangé) | +4,0° [2,7 ; 5,8] | −5,7° | +3,9 cm | −8,5 cm (moyenne sur le cycle) | — | — |
| Run (inchangé) | +9,6° [6,1 ; 11,3] | −4,9° | +9,2 cm | −18,2 cm (moyenne sur le cycle) | — | — |

Points de la ligne en Idle à 0,6 s avant le correctif (z en m, vers l'avant) : tête 0,179, épaules 0,131,
hanches 0,147, genoux 0,166, chevilles 0. Les hanches étaient 14,7 cm devant les chevilles et les jambes
penchaient vers l'avant, avec le buste en arrière au-dessus : une cambrure (« sway-back »). Debout et détendu,
on attend les hanches 3 à 6 cm devant la cheville.

**Causes vérifiées**
- **Clip idle mocap / pose de repos : cause retenue.** CMU 82_08 a les hanches nettement devant les chevilles.
  `retarget._set_stance` reprenait la position moyenne des chevilles du mocap (`feet_y`) au lieu de placer les
  pieds sous les hanches. Le décalage existait déjà à l'étape 2 (genou à 0,092) ; la flexion des genoux de
  l'étape 3 l'a accentué.
- Orientation / roll des os de la colonne au retargeting : pas en cause. Le buste suit le mocap (−2° vers
  l'arrière, déjà présent chez l'acteur). Aucun décalage ne s'accumule de vertèbre en vertèbre : la nuque est à
  +0,7° et le bassin à −7° sur tous les clips mocap.
- Compensation du bassin par l'IK des pieds : pas en cause à l'arrêt (descente du bassin ≈ 0 en idle), mais elle
  est en cause dans le tir (voir plus bas).
- Marche et course : buste déjà vertical (4°) et légèrement penché vers l'avant (9,6°), jamais vers l'arrière.
  Ces clips ne sont pas modifiés.

**Correctif** (`retarget._set_stance`, `IDLE_STANCE` : `behind` 0,04, `lean` 3°, `reach` 0,99) : les pieds sont
placés 4 cm derrière les hanches, et la colonne avec tout ce qu'elle porte est basculée de 3° vers l'avant
autour de sa base. La tête garde son orientation, donc le regard reste à l'horizontale. Le transfert de poids
sur la jambe gauche (`shift`) est conservé.

**Poses du menu** (même critère) : buste entre −0,07° (Shoot 0,42 s) et +14,5° (Dribble 0,12 s), jamais en
arrière. Pour les 5 poses statiques, le CG reste à 7 à 14 cm à l'intérieur de l'appui. Pour les 3 poses de
foulée (Walk 0,02, Walk 0,62 et Run 0,36), le CG est entre le talon arrière et l'avant-pied avant, ce qui est
normal en pleine foulée. Seule « about » (Idle) change à l'image.

### Clip de tir : pied à hauteur de hanche pendant le follow-through
- **Reproduit en jeu** (`tools/record-shots.mjs`, 5 positions, vue de dos ; profil avec `VIEW=profile`).
  - Sur le tir 0, le pied monte 2,3 cm au-dessus du genou, le genou se ferme à 96° et le genou plie vers
    l'arrière sur 15 images.
  - Sur la position « Aile » et les autres positions, le pied reste à seulement 18 à 22 cm sous le genou, alors
    que le clip seul donne au moins 45 cm. Le tir 2 compte 21 images de genou plié vers l'arrière.
- **Clip seul : propre.** Genou entre 122° et 164°, toujours vers l'avant, pieds au moins 45 cm sous les genoux.
  Le Shoot est une extension sur les pointes (talons levés, chevilles +7 cm) : les pointes ne quittent pas le
  sol. Le Celebrate saute de 16 cm.
- **Cause : `AnimationMixer` de three.js** (`PropertyMixer.apply`). Il n'écrit un os que si sa valeur animée a
  changé depuis l'image précédente. Pendant les clés tenues du Shoot (et après la fin d'un clip bloqué), il
  laisse donc les os tels quels.
  - La descente du bassin (`Hips`) et l'IK des jambes, appliquées après le mixer, s'ajoutaient alors à leur
    propre résultat de l'image précédente, à raison de quelques mm par image sur ~27 images.
  - Le bassin descendait d'environ 20 cm, la jambe se repliait, et le plan du genou (« le côté où il était
    animé ») finissait par basculer.
  - Les pieds « animés » lus par le verrouillage étaient eux-mêmes déjà faux (animY 0,32 et 0,58 m), ce qui
    explique la montée du pied sur le côté.
- Autres pistes écartées :
  - le crossfade AimShot → Shoot → Celebrate : la simulation avec les mêmes fondus est propre une fois le défaut
    corrigé ;
  - le pole vector : il ne flippait qu'à cause de l'accumulation ;
  - la « dérive de 5,6 cm de la racine » : c'est le glissement de la semelle mesuré sur le clip pendant
    l'extension sur les pointes, la racine ne bouge pas (−74,19 tout au long du tir). Le verrouillage
    l'absorbe : glissement maximal en jeu de 6,7 cm, sans pas parasite.
- **Correctif :** `poseGuard.ts`. Le guard mémorise la pose produite par le mixer et la remet en place avant la
  mise à jour suivante, pour les os des jambes, le bassin, la nuque et la tête.
- **IK en l'air :**
  - Le verrouillage relâche déjà le pied dès que la semelle animée dépasse 2 cm : son poids passe à 0 en
    0,1 s, ce qui coupe l'IK du pied.
  - À la réception, il reverrouille le pied à l'endroit où il était dessiné. Mesuré en jeu au Celebrate, sur les
    5 tirs : les deux pieds se reverrouillent sur la même image, avec au plus 4 mm de déplacement horizontal par
    image.
  - Le Shoot garde ses pointes au sol : le verrouillage y reste actif, ce qui est voulu.
- **Après, en jeu** (5 positions, dos et profil) : pied au moins 42,5 cm sous le genou, genou entre 119,9° et
  180°, 0 image de genou vers l'arrière, aucun pas en l'air.

### Caméra de tir
L'ancienne caméra était à 3,3 m derrière le tireur, à 2,6 m de haut, et visait le cercle. Avec 55° de champ
vertical, les pieds sortaient du cadre (y écran −1,36). La nouvelle caméra est 0,6 m plus en arrière (3,9 m),
plus basse (2,2 m) et vise un point situé 3 m devant le tireur, à 1,6 m de haut. Résultat : le corps entier est
visible et le cercle reste dans les 72 % centraux de l'écran, sur les 5 positions, en 16:9 comme en 4:3. Le
tireur occupe au moins 41 % de la hauteur de l'écran. La caméra n'est pas remontée : le cadrage passe par le
recul et la visée plus basse. La jauge de puissance couvrait alors les jambes ; elle est déplacée en bas à
droite.

## Pieds dans le sol et corps uniforme (2026-12-18, points 1 et 2)

### Pourquoi les tests disaient ±1 cm alors que la semelle rentrait dans le sol
- Les tests de l'étape 3 mesuraient bien la semelle réelle : les sommets skinnés les plus bas du mesh
  `toon_shoe_sole`, semelle de 3,4 cm comprise, et pas un os. Mais ils mesuraient par rapport au plan y = 0,
  qui est le sol physique (le cuboïde Rapier).
- Le sol visible est posé au-dessus de ce plan : dalle de la place et routes à 1 cm, marquages à 2 cm, terrain
  à 2,6 cm, peinture à 3 cm, disque jaune central à 3,5 cm. La semelle s'enfonçait donc exactement de
  l'épaisseur de la dalle : −1,0 cm sur la place (talon −1,0, avant −0,9), −2,6 à −3,0 cm sur le terrain et
  −3,5 cm sur le disque jaune.
- L'IK idle, le transfert de poids et la respiration ne changent pas la hauteur : sur 3 s, l'écart varie d'au
  plus 0,1 cm.
- **Correctif, sans toucher au monde :** `world/surface.ts` indexe les dalles de sol visibles dans une grille de
  4 m (boîtes tournées et disques compris). L'avatar cherche le dessus du sol sous le talon et sous l'avant de
  chaque pied. Il monte au plus de 8 cm, avec un lissage ; le verrouillage des pieds prend ce sol comme
  référence.
- **Vérifié dans la scène réelle** (`tools/measure-feet-ingame.mjs`, rayon vers le bas depuis les sommets de la
  semelle) à 11 endroits : départ, les 8 marquages des sections, la rue principale, le terrain, le disque
  jaune et son bord, la peinture du terrain, le passage piéton, le trottoir. Écart entre −0,1 et +0,1 cm
  partout. `e2e/feet-ground.spec.ts` couvre 6 de ces endroits ; il échoue quand on coupe la recherche du sol.

### Haut et bas du corps
- **Mesures avant :**
  - luminance linéaire : manches 0,917 contre 0,050 pour le cargo, soit un rapport de 18,5 ;
  - largeur des épaules 0,578 m contre 0,461 m pour les cuisses, soit un rapport de 1,25 ;
  - ombre : froide (COOL) sur la laine et les manches, avec une teinte et un rim propres au cuir, au caoutchouc et
    au coton.
- **Correctifs :**
  - manches et côtes : `#D3C4AE` / `#DDD0BC` ;
  - cargo : `#575A46` olive, plis en `#3C3F31` (rapport 0,3 à 0,6, pour que les plis restent lisibles) ;
  - cuisses : cargo plus ample en haut (`THIGH_EASE` 2,8 cm) ;
  - épaules : manches plus près du bras et arrondi d'épaule plus fort.
  - Un seul look tissu `CLOTH` dans `toonify.ts`, avec la même rampe à 3 tons, la même ombre froide, une teinte
    de 0,45 et un rim de 0,1 pour tous les vêtements et les sneakers. La peau garde son ombre chaude.
- **Après :**
  - rapport manches/cargo : 5,8 ;
  - épaules 0,568 m contre 0,514 m pour les cuisses, soit un rapport de 1,11 ;
  - 29 668 triangles.
- **Aplomb inchangé :** buste 0,4°, épaules au-dessus des hanches 0,4°, centre de gravité 13,2 cm à l'intérieur
  du polygone d'appui.

## Idle : tremblement et pas spontané (2026-12-18)

### Mesure
- `tools/record-idle.mjs` enregistre chaque image pendant 20 s sans clavier ni souris, à trois endroits : place
  (6, 6), disque jaune (0, −2) et terrain (4, −72). Il relève la capsule physique, la racine de l'avatar, la
  vitesse, le point bas de chaque semelle, l'état du verrou de chaque pied, le sol lu sous chaque pied, la
  rehausse et les poids idle/marche/course. `tools/plot-idle.py` trace les courbes. Les résultats sont dans
  `docs/screenshots/phase-6/avatar-idle/` (`mesures.json`, `courbes-*.png`).
- Téléporté puis laissé immobile, l'avatar ne bouge pas : 0,000 mm de dérive et aucun relâchement aux trois
  endroits. Le bug n'apparaît qu'après un déplacement, c'est-à-dire comme un joueur s'arrête réellement :
  - place, après une marche : la capsule dérive de 48 mm et la racine de 38 mm. Le pied gauche fait un pas
    9,5 s après le relâchement de la touche ;
  - disque jaune : dérive de 3 mm ;
  - après une course avec le CPU ralenti ×4 : dérive de 5 à 12 mm et un pas à 3,7 s.

### Cause : la capsule physique, pas la pose des pieds
- Pendant la marche, le pas physique pousse la capsule vers le bas à 1 m/s à chaque pas, pour la garder au sol.
  Le contrôleur de Rapier la laisse alors entrer dans sa marge (2 cm), voire dans le sol : sur la place, elle
  descend à y = −0,023 au lieu de +0,020. *(Corrigé le 2026-12-18 : la poussée n'en est pas la cause, voir
  « Enfoncement de la capsule : cause racine » plus bas.)*
- À l'arrêt, la poussée continue. Rapier ressort la capsule d'environ 0,1 mm par pas (6 mm/s). En haut de cette
  remontée, il résout le contact par des sauts latéraux de 5 à 8 mm, soit des pics de vitesse de 0,4 à
  0,5 m/s sans aucune entrée.
- La vitesse ne retombe pas non plus exactement à zéro : l'approche est exponentielle, il reste 1e-5 m/s et
  le contrôleur reçoit encore une demande de déplacement.
- Les pieds verrouillés restent où ils sont posés pendant que le corps glisse sous eux. Leur glissement monte
  par paliers jusqu'à 6,4 cm, au-delà du seuil de pas de repos (6 cm pendant 0,3 s), et le pied fait un pas.
  Le « tremblement » visible, ce sont ces sauts, combinés à la rehausse qui suit la remontée de la capsule
  (−38 mm en 6 s).
- Reproduit hors navigateur, en Rapier seul avec les mêmes réglages : la capsule passe de 0,020 à 0,010
  pendant la marche, puis fait un saut latéral de 7 mm 5,5 s après l'arrêt. Le rendu, l'interpolation et
  l'avatar ne sont donc pas en cause.

### Les causes proposées dans la demande, vérifiées une par une
1. **Lecture du sol sur la pose** : ce n'est pas un raycast mais une grille (`surfaceAt`), qui ne peut pas
   toucher l'avatar. À l'arrêt, le sol lu sous chaque pied varie de 0,00 mm. Rien n'est appliqué deux fois :
   la rehausse élève la racine, et le sol de chaque pied se compare à la racine déjà élevée. Il n'y a pas de
   boucle de rétroaction.
2. **Verrouillage** : il réagit correctement, mais au corps qui glisse et non au transfert de poids. Sans
   glissement, le glissement des pieds reste fixe (1 à 4 cm) pendant 20 s.
3. **Dérive du clip idle** : aucune. Téléporté et immobile, les semelles et la racine varient de 0,00 mm sur 20 s.
4. **Physique** : c'est la cause (voir plus haut).
5. **Interpolation** : rien de visible. La capsule elle-même bouge entre les pas physiques.

### Correctif
- Pas physique, extrait dans `src/game/player/controllerStep.ts` :
  - sans entrée et sous 2 cm/s, la vitesse vaut exactement zéro ;
  - au sol, immobile et posé (moins de 0,5 mm de déplacement vertical au dernier pas), le contrôleur n'est plus
    appelé et la capsule reste où elle s'est arrêtée ;
  - la position de repos sert de clé de cache : si la capsule a été déplacée de l'extérieur (téléportation du
    mini-jeu, réapparition), elle retombe normalement. Le contrôleur tourne alors deux pas avant de pouvoir
    se figer de nouveau, parce que Rapier répond encore depuis l'ancienne place du collider au pas qui suit
    une téléportation.
  - la marche n'est pas modifiée : sans la poussée de 1 m/s, la capsule décroche en bas d'un trottoir
    (9 images en l'air en simulation).
- Sol des pieds : un pied verrouillé lit le sol sous sa position tenue, une seule fois, et le garde en cache
  tant que son ancrage ne change pas. Un pied libre le lit sous la position animée.
- Résultat, sur la fenêtre qui commence 1,5 s après l'arrêt :
  - 0,000 mm de dérive de la capsule et de la racine, 0,00 mm de variation des semelles, aucun pas, aux trois
    endroits et après une course avec le CPU ralenti ;
  - la respiration et le transfert de poids restent : 29 mm aux hanches, 50 à 63 mm à la tête.
- Limite : après une marche, la capsule peut rester jusqu'à 2 cm plus bas que sa marge. C'était déjà le cas
  pendant la marche, et la rehausse le compense. Sur le disque jaune, cela fait 7,8 cm de rehausse, pour un
  plafond `RISE_MAX` de 8 cm. *(Corrigé le 2026-12-18, voir la section suivante.)*

## Enfoncement de la capsule : cause racine (2026-12-18)

### Symptôme
- Après une marche, la capsule restait jusqu'à 2 cm plus bas que sa marge de 2 cm, voire dans le sol. La
  rehausse de l'avatar compensait : jusqu'à 7,8 cm sur le disque jaune, pour un plafond de 8 cm.
- Mesuré en jeu sur l'ancien code (`e2e/capsule-ground.spec.ts`, rue principale) : −20,3 mm en marchant sur la
  route, −16,4 mm sur le trottoir, −18,8 mm arrêté sur la route. Rehausse jusqu'à 30 mm sur l'asphalte, qui
  n'est épais que de 10 mm.

### Ce n'était pas la poussée de 1 m/s
- L'explication de la section précédente était fausse. Les tests en Rapier seul (Node, mêmes réglages) :
  - sans autostep ni snap-to-ground, la hauteur varie quand même de 7,5 à 37 mm ;
  - une version qui ne laisse au contrôleur que le déplacement horizontal et pose la capsule par un lancer
    de capsule vers le bas montre encore des écarts de +40 mm.
- Ce lancer de capsule, mesuré seul à des hauteurs connues, répond faux. À 50 mm du sol, il donne 39,2 mm ;
  à 20 mm, il donne 1,2 mm.

### Cause : la tolérance des lancers de forme de Rapier croît avec la taille de la boîte
- Erreur maximale d'un lancer de capsule vers le bas, sur 400 à 600 positions :

  | Sol | Erreur max |
  |---|---|
  | Boîte de 240 m (l'ancien sol) | 33,8 mm |
  | Trimesh de 240 m | 33,1 mm |
  | Boîte de 40 m | 5,9 mm |
  | Trottoir de 60 m × 8 m | 10,8 mm |
  | Tuile de 6 m | 0,66 mm |
  | Tuile de 2 m × 2 m | 0,31 mm |
  | Demi-espace (plan) | 0,000 mm |

- Une sphère donne la même erreur que la capsule : c'est la boîte qui compte, pas la forme lancée. Les
  lancers de rayon, eux, sont exacts.
- Le contrôleur de personnage de Rapier pose la capsule avec ces mêmes lancers. Sur la boîte de sol de
  240 m, il la laissait jusqu'à 34 mm trop bas ou trop haut.

### Correctif
- **Sol** (`physicsGround`, `src/game/world/ground.ts`) :
  - le sol est un demi-espace à y = 0, exact pour tous les lancers. @react-three/rapier n'a pas de composant
    pour ce type de collider : `GroundPlane` le crée dans le monde (`City.tsx`) ;
  - les trottoirs sont découpés en tuiles d'au plus 2 m (`tileRect`, 128 colliders au lieu de 4).
- **Pose exacte** (`restHeight`, `src/game/player/groundSupport.ts`) :
  - même sur ces tuiles, le contrôleur soulève parfois la capsule d'un coup, de 1 à 4 mm, puis de 25 mm une
    fois qu'on la corrige, et la rabaisse à l'image suivante ;
  - au sol, `stepPlayer` relit donc le sol exact entre la hauteur précédente et celle que propose le
    contrôleur (± 1 cm) et pose la capsule dessus. La lecture se fait sur les colliders eux-mêmes : plan,
    boîtes debout tournées autour de y, et sphère qui roule sur l'arête d'un trottoir.
  - Hors de cette fourchette (chute réelle) ou sur une forme qu'on ne sait pas lire, le contrôleur garde la
    main.
- La poussée de 1 m/s reste nécessaire. Sans elle, la capsule flotte en bas des trottoirs (48 à 86 mm en
  simulation), parce que le contrôleur la croit encore au sol.

### Résultat
- Tests unitaires avec Rapier, sur le vrai tracé (`controllerStep.test.ts`, « capsule on the ground ») :
  - marche et course sur la route, sur le trottoir et le long du trottoir, avec un arrêt à chaque fois ;
  - écart à la marge sous 2 mm ;
  - les tests restent verts quelle que soit la taille des tuiles (1 m, 1,5 m, 2 m, 100 m), parce que la
    pose exacte ne dépend plus de la précision de Rapier ;
  - le test a d'abord échoué sur l'ancien code : 19,8 mm en marchant, 16,5 mm en courant.
- En jeu (`e2e/capsule-ground.spec.ts`, build de production) :
  - 0,00 mm sur la route et le trottoir, en marche, en course et à l'arrêt ;
  - le même test échoue sur l'ancien code (−20,3 mm).
- Rehausse de l'avatar à l'arrêt : elle ne compense plus que l'épaisseur du sol visible :

  | Endroit | Rehausse |
  |---|---|
  | Trottoir | 0 mm |
  | Route et parking | 10 mm |
  | Ruelle | 15 mm |
  | Terrain | 26 mm |
  | Disque jaune | 35 mm (maximum) |

  Elle reste donc à 45 mm du plafond de 8 cm.
- Les tests idle, pieds au sol, glissement et aplomb restent verts.

## Phase 6 end (2026-12-18)
- **Shader hitch on a quality switch.** Turning a SpotLight's `visible` off changes the light count, which is part
  of every lit material's program key: three builds new programs on the next frame. three keeps each material's
  programs in a Map by cache key, so `renderer.compile(scene, camera)` with the other light set (compile walks
  `traverseVisible` for lights and every object for materials) prepares them. Objects mounted later (GLB avatar,
  canvas decals after `document.fonts.load`) need another compile.
- **CLS from web fonts.** Fontsource fonts are referenced from the CSS, so the browser asks for them only after
  the CSS is parsed; the SPA paints first with fallbacks. Preloading the 6 latin woff2 used at first paint
  removed the shift (0.312 → 0). Other subsets stay on demand (unicode-range).
- **Rolldown groups** pull a group's dependencies into it by default (React ended up in vendor-r3f and main
  imported it): `includeDependenciesRecursively: false`.
- **Playwright `channel: 'chrome'`** reports `browserName` "chromium": name files after the project.
- **Lighthouse 13** adds an « agentic browsing » category (llms.txt, ARD manifest): 50 on recruiter mode, not in scope.
