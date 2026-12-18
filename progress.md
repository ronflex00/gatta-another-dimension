# Progress Log

## Session: 2026-12-14

### Current Status
- **Phase:** 2 - Avatar: 3 variants ready, waiting for Gatta's choice
- **Started:** 2026-12-14

### Actions Taken
- Cloned https://github.com/ronflex00/gatta-another-dimension: the repo is empty (no commits).
- Searched the machine for earlier code (characterConfig.ts, character-pipeline.md, gatta folders): nothing found.
- Gatta decided to restart from zero.
- Created branch `feat/refonte-avatar-monde-streetball` (unborn, no commits yet).
- Initialised planning files at the repo root.
- Tooling and version inventory recorded in findings.md.
- Wrote the plan for phases 1–6 in task_plan.md.

- Blender 5.3.1 installed via a full pacman upgrade (a kernel update is pending a reboot). Headless GLB export smoke test OK.
- Installed 23 skills from ~/Téléchargements/*.skill into ~/.claude/skills.
- Phase 1: deleted the logic written before its tests, then redid it with TDD (red verified each time). UI behaviour tests first, then components.
- Built the 3D world (Rapier KCC in the fixed step, interpolated render, spring-arm camera), the UI shell and the recruiter/mobile views.

### Test Results (fresh run 2026-12-14, after the last edit)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npm run typecheck (TS 7.0.2 strict) | exit 0 | exit 0 | ✔ |
| npm test (Vitest) | all pass | 54/54, 8 files | ✔ |
| npm run build | exit 0 | exit 0; index 104.7 kB gz, Game chunk 1.10 MB gz (lazy) | ✔ |
| npx playwright test | all pass | 3/3, no console errors | ✔ |
| render stats (headless SwiftShader) | <150 calls | 72 calls, 8.1k tris | ✔ |
| real-GPU FPS | ~60 | NOT MEASURED | ⚠ |

### Errors
| Error | Resolution |
|-------|------------|
| Empty remote repo | Restart from zero |

## Phase 2 (2026-12-14)
- Style guide docs/art/avatar-style.md. Generator tools/blender/build_avatar.py (skin modifier + subsurf, deformed-sphere head, raycast-placed face, 40 noise-driven 6-sided lock tubes with head, face, neck and shoulder avoidance).
- toonify.ts (TDD: 6 tests red → green): flat toon_* materials → MeshToonMaterial + inverted-hull outline (skinned-ready). Shader bug (objectNormal undefined in MeshBasicMaterial) caught by the preview render and fixed.
- Dev preview avatar-preview.html + tools/render-avatar-previews.mjs (vite + playwright) → docs/screenshots/phase-2/variantes/.
- Fresh checks: tsc ✔, vitest 60/60 ✔, build ✔, playwright 3/3 ✔.
- Known: the 3 variant GLBs (1.2 MB) are copied to dist via public/; keep only the chosen one after the choice.

## Phase 2, after the choice of V2 (2026-12-14 → 12-15)
- Rig and animation added to build_avatar.py. Defects found by rendering posed frames (tools/render-avatar-poses.mjs) and fixed:
  - clips 25% too long (scene at 24 fps, keys placed for 30): scene fps set to 30;
  - membrane under the sleeves: heat weights replaced on the tops;
  - tee poking through the bomber: tee copies the bomber's weights;
  - swinging arm going out sideways: Euler YXZ.
- Natural speeds measured on the GLB (planted foot): Walk 3.37 m/s, Run 5.44 m/s.
- Runtime TDD:
  - locomotion, blink, lockSway (+ idempotence for StrictMode), AvatarBoundary, AvatarSlot: RED seen each time;
  - avatarAsset: contract test on the generated file, proven by making it fail on a wrong speed.
- R3F 9 reports caught errors via reportError, which tripped the fallback e2e. Switched to AvatarSlot (loading outside Suspense).

### Test Results (fresh run 2026-12-15, after the last edit)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npm run typecheck | exit 0 | exit 0 | ✔ |
| npm test | all pass | 87/87, 15 files | ✔ |
| npm run build | exit 0 | exit 0; index 104.7 kB gz, Game chunk 1.12 MB gz (lazy), avatar GLB 188 KB | ✔ |
| npx playwright test | all pass | 5/5 | ✔ |
| real-GPU FPS with the GLB avatar | ~60 | NOT MEASURED (Gatta tests it) | ⚠ |

## Phase 3: world "Urban Rebellion" (2026-12-15)
- **Layout** (district.ts): plaza, main street, east alley, west street, court lot; 8 landmarks and 17 fillers. Flood-fill tests: closed, reachable, prompts clear; mutation-checked.
- **Building kit:** cornices, windows, balconies, fire escapes, AC units, shutters, shopfronts, awnings. Merged into one geometry per layer.
- **Ground:** sidewalks and curbs, crosswalks, lane marks, manholes, puddles.
- **Signs and street art:** fascia signs with section titles, blade signs with invented shop names, procedural murals. GLSL flicker.
  - Bug found on a capture: the court sign's title ran into its kicker. Fixed by the pure, tested `fasciaLayout`, which measures both texts.
- **Props** (props.ts / Props.tsx): 9 kinds, InstancedMesh, cables with lanterns, lamp light pools.
  - Tests: footprint vs model, prompts and spawn clear, free lane to the court, props raised onto sidewalks.
  - Mutation-checked: a barrier in the lane and a bin on a prompt both fail.
- **Court lot placeholder** (courtLot.ts): fence with an opening, floodlights with light pools, arch with the GATTA STREETBALL sign. Tests: reachability into the court, model inside its colliders.
- **Life** (life.ts / Life.tsx):
  - pigeons: scatter, circle, land again (pure state machine, mutation-checked);
  - cel billboard clouds on a camera dome;
  - chimney smoke, leaves, 6 idle passers-by with colliders.
- **e2e:** phase1.spec updated (zones from `__gatta`, camera-wall test on the hobbies facade). New phase3.spec: real keyboard walk spawn → court, all 8 prompts, pigeons take off, < 150 calls, no console error. Playwright set to `workers: 1` (SwiftShader starvation).
- **Fixes found by looking at captures:**
  - a plaza lamp hid PRÉSENTATION;
  - clouds were too high to be seen, then looked like rocks: replaced by billboards;
  - fence corner posts sat outside their colliders (found by a test).

### Test Results (fresh run 2026-12-15, after the last edit)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npm run typecheck | exit 0 | exit 0 | ✔ |
| npm test | all pass | 237/237, 28 files | ✔ |
| npm run build | exit 0 | exit 0; index 104.7 kB gz, Game chunk 1,134.8 kB gz (lazy) | ✔ |
| npx playwright test | all pass | 6/6 (workers: 1) | ✔ |
| measure-perf (real GPU) | < 150 calls | spawn 829 fps / 90 calls; spawn-wide 1145 fps / 86 calls | ✔ |
| feel / FPS in `npm run dev` on Gatta's side | — | NOT CHECKED BY ME | ⚠ |

## Session: 2026-12-15 (Phase 3.5, personalisation)
- **Glasses** (build_avatar.py, survives regeneration): thin black frame with a gold bridge and hinges, lightly tinted clear lenses; sunglasses variant (dark lenses, red #EF3E42 glint). `AVATAR.glasses` = 'clear' | 'sun' | 'none' (switches by material name: rig_character joins all objects). 19,930 tris. Renders in docs/screenshots/phase-3_5/ (face, 3/4, Idle/Walk/Run, side view for the temples).
- **Senegal at Parcours** (senegal.ts, tested against the reference drawing): flag on a mast in the plaza corner and a smaller one on the facade, both waving in the vertex shader; DAKAR → BORDEAUX mural on the plaza-sw wall (dotted route, plane, French flag smaller on the Bordeaux side, dates from portfolio.ts with « À CONFIRMER »); baobab replacing the plaza tree; wax-inspired generated awning on Parcours; car rapide parked on the west street.
- **Personal touches** (personal.ts): GATTA tag on the alley dumpster, a main-street roller shutter and the back of the court sign; « RECHERCHE ALTERNANCE » poster next to Contact with its own E prompt (opens CV & Contact); arcade cabinet, speakers + boombox + American football, easel outside Loisirs; LED ticker of the project titles near Projets; easter egg: a ginger cat asleep on crates at the alley's dead end, which wakes and watches the player.
- Zones can now share a section (`key`); district/e2e tests updated.

## Session: 2026-12-15 (Phase 4, court and ball)
- **Court** (court.ts, FIBA dimensions tested): half-court 15 × 14 m in the fenced lot, blue floor with apron, red key, cream lines 5 cm (key, free-throw circle with its dashed half, 3-point arc and corners, restricted arc, half centre circle). Benches on both sides. GATTA graffiti on the wall behind the hoop and on the floor at midcourt; the GATTA STREETBALL arch is unchanged.
- **Floodlights:** four real spot lights from the mast heads (the court was too dark in Phase 3).
- **Hoop:** padded pole behind the baseline, arm and brace, backboard with the shooter's square, rim (torus), net of line segments swaying in the vertex shader.
- **Ball:** Ø 0.24 m on a rack at the top of the arc, baked pebbled orange with black seams, toon + ink outline. E point in front of it: the prompt « Ballon · 5 SHOTS »; E shows a note (mini-game in Phase 5), no overlay.
- `InteractId` = section or 'ball'; store `interact()` and `note`.
- e2e phase4.spec: 4 spot lights, ball prompt, E note without dialog, net moves (pixel diff on the net's screen rect; checked to fail when the sway is zeroed), < 150 calls, no console error.

### Test Results (fresh run 2026-12-15, after the last edit)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npm run typecheck | exit 0 | exit 0 | ✔ |
| npm test | all pass | 287/287, 32 files | ✔ |
| npm run build | exit 0 | exit 0; Game chunk 1,146.8 kB gz (lazy) | ✔ |
| npx playwright test | all pass | 7/7 (workers: 1) | ✔ |
| measure-perf (real GPU) | < 150 calls | max 96 calls; 703–1076 fps depending on view and run | ✔ |
| feel / FPS in `npm run dev` on Gatta's side | — | NOT CHECKED BY ME | ⚠ |

## Session: 2026-12-15 (Phase 5, 5 SHOTS CHALLENGE)
- Clips: BasketballIdle, Dribble, AimShot, Shoot, Celebrate in build_avatar.py (palm-frame IK, planted ankles); avatarClips.json with the release time (0.4 s) and the ball sockets. Renders with the ball in docs/screenshots/phase-5/clips/ (contact-sheet.png), checked: the ball is in the hand, it is hidden after the release, and the locks and glasses don't clip.
- Game: minigame/ (ballPhysics, shot, fiveShots reducer, runtime, FiveShots.tsx), ui/minigame/ShotsHud.tsx, store phase 'minigame', CameraRig shot mode, quality settings, audio bus + synthesized SFX.
- In-game run (tools/play-5shots.mjs, dev server): 4/5 baskets, 9 pts, « Nouveau record ! », Escape → ball on its rack, normal camera. Captures in docs/screenshots/phase-5/play-*.png, checked.
- Found during the final run: phase2 e2e failed because the auto quality switched to low mid-test (swiftshader ~6 fps) and recompiled the lit materials (programs 27 → 41, frames up to 2 s). Fixed in the tests by pinning the quality; a new e2e checks the low quality (2 floodlights, 1024 shadows) and was checked to fail when forced to high.

### Test Results (fresh run 2026-12-15)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npm run typecheck | exit 0 | exit 0 | ✔ |
| npx vitest run | all pass | 351/351, 40 files | ✔ |
| npm run build | exit 0 | exit 0; Game chunk 1,051 kB gz (lazy) | ✔ |
| npx playwright test | all pass | 9/9 | ✔ |
| measure-perf (RX 7600S, Vulkan) | < 150 calls | max 96 (spawn); 5 SHOTS in play: 79 calls high / 80 low; 1131–1295 fps | ✔ |
| game feel / difficulty in a real hand | — | NOT CHECKED BY ME (simulated players only) | ⚠ |

## Session: 2026-12-16 (Phase 6.0 and the menu checkpoint)
- **6.0 branding** (commit c1c8d03): world texts listed by `worldText.ts` (55 → 35 readable texts, worded blades 17 → 4); the name only on the « RECHERCHE ALTERNANCE » poster in the world; wordless street art; court name « 221 COURT » or « STREETBALL » (`?court=`), comparison in docs/screenshots/phase-6/branding/court-names-compare.png.
- **Design tokens** (`src/design/tokens.ts` + `src/styles.css`), tested: CSS mirror, AA pairs, motion budgets.
- **Menu poses**: `npm run assets:menu` renders 8 toon poses of the rigged avatar with Blender (public/menu/pose-*.webp, ~193 KB in all).
- **Recruiter menu** (`src/ui/recruiter/`): diagonal list, slab selection with overshoot, ransom-note titles, preview with real data, pose per entry, wipe of diagonal bands between screens, Projets gallery of tilted cards, CV & contact dock on every screen, number keys 1–8, Escape/Backspace/right click back, wheel, reduced motion = short fades. Other sections use a provisional screen until the style is validated.
- Recording: `node tools/record-menus.mjs` (GPU Chromium) → docs/screenshots/phase-6/menus/ (navigation.webm + 11 captures, all looked at; fixes made after the first look: gallery scroll, title word wrap, kicker overlap, mobile dock).

### Test Results (fresh run 2026-12-16, after the last edit)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| typecheck | exit 0 | exit 0 | ✔ |
| npx vitest run | all pass | 393/393, 46 files | ✔ |
| npm run build | exit 0 | exit 0; index 221.9 kB gz, Game chunk 1,051 kB gz (lazy) | ✔ |
| npx playwright test | all pass | 9/9 (phase2 gait check hardened after 1 intermittent failure) | ✔ |
| frame times, menu (RX 7600S) | 60 fps | 16 fast moves: max 16.8 ms, 0 frame > 20 ms; 3 open/back: max 16.8 ms | ✔ |
| feel of the menu in a real hand | — | NOT CHECKED BY ME | ⚠ |

## Session: 2026-12-16 (Phase 6.A — mocap locomotion, step 1)
- CMU mocap retargeted (Idle 82_08, Walk 07_12, Run 16_46) with foot planting; 60 fps export; GLB 321 KB.
- Runtime: blend tree on one shared phase (zero-slip rate), lean, head look-at, foot locking + leg IK.
- Gameplay speeds changed: walk 2.4 → 2.0 m/s, run 5.6 → 4.6 m/s (the mocap gaits' natural speeds), accel 12 → 6, decel 8, turn 14 → 9.
- Bug found by recording in game: Walk/Run stopped by the StrictMode remount (see findings).

### Test Results (fresh run 2026-12-16)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| typecheck | exit 0 | exit 0 | ✔ |
| npx vitest run | all pass | 422/422, 50 files | ✔ |
| npm run build | exit 0 | exit 0; index 222.0 kB gz, Game 1,054 kB gz | ✔ |
| npx playwright test | all pass | 9/9 | ✔ |
| in-game sole drift per contact | < 2–3 cm | ≤ 2.4 cm on every segment | ✔ |

## Session: 2026-12-16 (Phase 6.A — model 2 bis, lock physics, checkpoint)
- Model: proportions (7.7 heads), face (nose, lips, lids), hands with Thumb/Index/Fingers bones (3 each),
  outfit volumes and folds, 64 tapered locks on 14 spring chains, material looks, distance outline, far LOD.
- Runtime: `lockSpring.ts` (spring chains with colliders and swing cap), `avatarLod.ts`, foot-lock fix
  (no glide when the other foot is stepping).
- Basketball clips reworked (weight shift, counter-rotation, overlap); menu poses regenerated.
- Captures: `docs/screenshots/phase-6/avatar-model/*` (before rendered from a worktree of c13f50d with its own
  shader), `docs/screenshots/phase-6/avatar-motion/avant-apres.mp4` (same course, aligned on its start),
  `menu-poses-avant-apres.png`, before/after metrics JSON.

### Test Results (fresh run 2026-12-16, after the last code edit)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npx tsc -b | exit 0 | exit 0 | ✔ |
| npx vitest run | all pass | 443/443, 52 files | ✔ |
| npm run build | exit 0 | exit 0; index 222.0 kB gz, Game 1,057.0 kB gz | ✔ |
| npx playwright test | all pass | 9/9 (4.5 min) | ✔ |
| GLB size | ≤ 4 MB | 750 KB (near view 26.8 k triangles, far locks 2.8 k) | ✔ |
| in-game sole drift per contact (2 runs after the fix) | small | ≤ 4.4 cm, most segments ≤ 2 cm (before the phase: up to 42 cm) | ✔ |
| frame time while recording (RX 7600S, ANGLE Vulkan) | 60 fps | median 16.7 ms, p90 16.7 ms | ✔ |

## Session: 2026-12-17 (Phase 6.B step 2 — MPFB base finishing)
- Build `tools/blender/build_avatar_human.py` from the cached MPFB base; `npm run assets:build` now ships it, `--legacy` rebuilds the old one.
- Face: 3 styles rendered, style 2 kept. Lighting: `fill`/`floor`/`hueLock` on skin and face looks in `toonify.ts`.
- Clothes: varsity sleeve seam on the arm-weight iso-line, smoothed ribs, ink folds, sneakers with tongue, laces, red stripes and toe cap; feet parallel (toe-out ≤ 6°).
- Budget: 29,952 triangles (body under the clothes deleted, weighted decimation), GLB 820 KB.
- Fallback: `gatta-avatar.glb` → `gatta-avatar-legacy.glb` → procedural (`avatarSource.ts`, unit and e2e tests).
- Captures in `docs/screenshots/phase-6/avatar-mpfb/` (views, styles, 5 lighting spots before/after, menu poses, `marche-course.mp4`).

### Test Results (fresh run 2026-12-17)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npx tsc -b | exit 0 | exit 0 | ✔ |
| npx vitest run | all pass | 452/452, 53 files | ✔ |
| npm run build | exit 0 | exit 0 | ✔ |
| npx playwright test | all pass | 10/10 (fallback test updated: the old GLB now loads first; new test for the procedural fallback) | ✔ |
| in-game foot slip (planted mean) | step 3 | straight lines better than before; turns worse (walk 0.31 vs 0.20, run 1.18 vs 1.03) | for step 3 |

## Session: 2026-12-17 (Phase 6.B step 3 — legs and feet)
- Retarget: track width from the hips, knee over the toes, flat feet, idle stance at hip width, sole points as the ground reference.
- Cargo volume and leg weights; sneakers 29 cm, sole 3.4 cm, upper #F4F1EA with a rubber hue lock.
- Runtime: sole probes, foot lock with heading hold, pelvis drop, steps that land on a fixed spot, lean without sinking, player facing before the avatar (`frameOrder.ts`).
- Menu poses regenerated: "experience" moved to the widest stride of the run (t=0.36).
- Captures in `docs/screenshots/phase-6/avatar-jambes/`: `jambes-avant-apres.mp4`, `jambes-avant-apres-zoom.png`, `jambes-flexion.png`, `menu-poses-avant-apres.png`, `courbes-pieds.png`, metrics JSON.

### Test Results (fresh run 2026-12-17)
| Test | Expected | Actual | Status |
|------|----------|--------|--------|
| npx tsc -b | exit 0 | exit 0 | ✔ |
| npx vitest run | all pass | 472/472, 55 files | ✔ |
| npm run build | exit 0 | exit 0 | ✔ |
| npx playwright test | all pass | 10/10 (4.5 min) | ✔ |
| in-game planted sole drift (2 runs) | ≤ 1 cm | ≤ 0.1 cm on the ground in every segment; 1.4 cm in the shot within the 1 cm band | ✔ |
| in-game lowest sole point | ±1 cm | −0.4 to +0.3 cm (before: −1.3 to −3.6) | ✔ |
| lateral gap between the feet (back view) | never across | min 18.4 cm walking, 19.4 cm running (before: 2.7 / −1.9) | ✔ |
| triangles | ≤ 30,000 | 29,704 | ✔ |

## Session: 2026-12-18 (Phase 6.B — upper-body posture and the shot clip)
- Only items 3 and 4 of the request arrived (1 and 2 missing): reported to Gatta.
- Posture: `posture.ts` (plumb line, segment COG), `tools/measure-posture.mjs`, a plumb overlay in the preview
  (`&plumb=1`, `PLUMB=1`). Idle stance: feet 4 cm behind the hips, spine tipped 3° forward, head level.
  Trunk −2.0° → +0.4°, ankles −13.6 → −3.4 cm behind the hips. Numbers in findings.md.
- Shot: three.js's mixer skips bones whose value is unchanged, so the IK and the pelvis drop accumulated
  on held keyframes → `poseGuard.ts` restores the animated pose before each mixer update.
- Shot camera: full body (3.9 m back, 2.2 m up, aimed 3 m ahead at 1.6 m); power gauge moved to the
  lower right. `shotCameraFor` moved into `shot.ts` (pure, tested).
- `tools/record-shots.mjs`: in-game recording of 5 SHOTS (back view, `VIEW=profile`), leg metrics per shot.
- Captures: `docs/screenshots/phase-6/avatar-posture-tir/` (`posture-tir-avant-apres.mp4`, plumb profile,
  idle 3/4 on the plaza, shots back and profile, menu poses, metrics).

## Session: 2026-12-18 (Phase 6.B — items 1 and 2: feet on the visible floor, one body)
- Feet: the step-3 tests measured the real sole against y=0 (physics); the visible slabs are 1-3.5 cm higher.
  `world/surface.ts` (floor-slab lookup, tested) + `playerState.surfaceAt` (set by City) + the avatar rising
  over its slab (≤ 8 cm, smoothed) and locking the feet on it. In-game, 11 places: −0.1..+0.1 cm (before −0.9..−3.5).
- `e2e/soleGap.ts` + `e2e/feet-ground.spec.ts` (6 places, red without the lookup), `tools/measure-feet-ingame.mjs`
  (`ONLY`, `SHOTS` close-ups, `NOFIX` reproduces the bug).
- Body: `tools/measure-body.mjs`; colours/volumes in `build_avatar_human.py`; shared `CLOTH` look in `toonify.ts`;
  balance tests in `avatarAsset.test.ts` and `toonify.test.ts`. Sleeve/cargo 18.5 → 5.8, shoulders/thighs 1.25 → 1.11.
- Plumb line: idle trunk 0.4°, shoulders over hips 0.4°, COG margin 13.2 cm (`measure-posture.mjs`).
- Menu poses regenerated and checked. Captures: `docs/screenshots/phase-6/avatar-harmonie/`.

## Session: 2026-12-18 (Phase 6 — same style across the UI)
- `SectionContent` rebuilt as cards in the recruiter grammar (`sections.css`): fact sheet (about), numbered
  steps (journey), cards (experience, education, projects), one card per skill group, stickers (hobbies),
  big actions (contact). Used by the recruiter screens and the in-game overlays.
- `SectionOverlay`: back button « Retour en ville », kicker, ransom title, panel cut on a diagonal over the
  street (`overlay.css`); gsap.context + revert (a killed .from() left the panel off screen under StrictMode).
- `menu/SlabMenu.tsx`: the recruiter list for short menus. Pause (with a controls card) and the 5 SHOTS result
  (with a per-shot card) use it; `frame.css` holds their shared backdrop.
- HUD: recruiter buttons and key chips. Phone: section titles capped at 12.5vw (they overflowed before).
- Tests: SectionContent (6), PauseMenu (4), SectionOverlay (2), result menu (1), each seen failing first.
  tsc OK, vitest 510/510, build OK, e2e 11/11 (phase1 + phase5 rerun after the last CSS edits: 5/5).
- `tools/capture-ui.mjs`: every UI screen (intro, HUD, pause, overlays, recruiter screens, 5 SHOTS).
  Before/after boards: `docs/screenshots/phase-6/ui-harmonie/`.

## Session: 2026-12-18 (Phase 6 — options)
- Settings: master and effects volumes (`gatta.audio.volume.v1`), mouse sensitivity 25-200 % and invert Y
  (`gatta.look.v1`), `resetAll`; stored JSON read defensively. `applyLook` takes { sensitivity, invertY };
  `busGains` drives the master and SFX gains (mute, volumes).
- `ui/options/OptionsDialog.tsx`: Image (quality radios, reduce motion), Son (2 sliders, mute), Caméra
  (sensitivity, invert Y), « Réglages par défaut ». Opened from the pause (SlabMenu entry « Options ») and the
  recruiter top bar. Keyboard isolated by a capture-phase listener; Escape closes and returns to the menu.
- Checked in the browser: Escape goes back to the pause, the slider reacts to the arrows (1 → 1.2), no console error.
- Tests: store (4), orbit (1), bus (1), dialog (3), pause (1 + updated), recruiter (1), each seen failing first.
  tsc OK, vitest 521/521, build OK, e2e 11/11.
- Captures: `docs/screenshots/phase-6/options/` (the pause one predates the opaque backdrop).

## Session: 2026-12-18 (Phase 6 — idle regression)
- Diagnosis: `tools/record-idle.mjs` (20 s, 3 places, every frame) + `tools/plot-idle.py`. Teleported idle was
  already still; after a walk or a run the physics capsule crept 3-48 mm and a foot stepped 3.7-9.5 s after
  the stop. Cause: the controller's 1 m/s downward push sinks the capsule while walking, and at rest Rapier
  pushes it back out with sideways jumps; plus a residual micro-velocity. Reproduced in Rapier alone.
- Fix: `src/game/player/controllerStep.ts` (step extracted from Player.tsx): zero velocity below 2 cm/s
  without input; grounded, still and settled → no controller call, position-keyed (teleports fall again).
  GltfAvatar: floor cached under a planted foot; foot debug state also under `?debug` for the e2e.
- Tests: `controllerStep.test.ts` (6, Rapier: 20 s idle at 3 places after walk/run < 1 mm, teleport at rest,
  landing on a raised slab, walk-off), seen failing first; `e2e/idle-still.spec.ts` (20 s, 3 places: root
  < 1 mm, soles < 2 mm, no foot let go), red on the old step (22 mm), green 3/3 repeats.
- After: 0.000 mm drift, 0.00 mm sole variation, no step in every recording; idle sway kept (hips 29 mm).
- Video: `docs/screenshots/phase-6/avatar-idle/idle-pieds-avant-apres.mp4` (step visible in the before half).

## Session: 2026-12-18 (Phase 6 — controls help)
- `store/useHelp.ts` (`gatta.help.seen.v1`), `ui/help/ControlsHelp.tsx` + `help.css`: non-modal card in the HUD on the
  first visit; Enter or « C'est parti » dismisses it for good; the pause entry « Aide aux commandes » resumes with
  it shown. `ui/controls.ts` holds the list used by the pause and the card.
- Tests: store (4), card (4), pause (+1, entries updated), App (+1), seen failing first; e2e `controls-help.spec.ts`;
  the other specs play as returning visitors (`pinQuality`). tsc OK, vitest 537/537, build OK, e2e 13/13.
- Checked in the browser: card at 1440×900 and 1280×620, gone after Enter and after a reload, back from the pause,
  no console error. Captures: `docs/screenshots/phase-6/aide/`.

## Session: 2026-12-18 (Phase 6 — music)
- `src/audio/music.ts`: original groove (86 bpm, F minor, Fm9 / Dbmaj7 / Bbm9 / C7(b9), 8-bar loop, a fill every
  other loop), synthesized at run time; court layer (clap, shaker, delayed arpeggio) scaled by `courtWeight`
  (1 on the court, 0 at 20 m); look-ahead scheduler that skips after a stall; level per phase (street 1, court 0.7,
  overlay 0.5, pause 0.35, title/recruiter/hidden tab 0). `useMusic`: starts on the first click or key press.
  Bus: music group (0.3 × « Musique », default 70 %). Player writes `musicLink.court`.
- Tests: music (9), bus, settings, options dialog (updated, seen failing first), `useMusic` (no context before a
  gesture; written after the hook, checked by mutation). tsc OK, vitest 548/548, build OK, e2e 13/13.
- Measured: offline render peak −2 dBFS at gain 0.45 → level lowered to 0.3. Live in Chromium: street −24.9 dB RMS,
  court −24.3 dB (court weight 1), pause −34.1 dB, recruiter silent, no console error.
- Not heard by me: `docs/screenshots/phase-6/musique/groove-rue-puis-terrain.mp3` (street then court) is for Gatta's ear.

## Session: 2026-12-18 (Phase 6 — capsule sinking, root cause)
- Root cause: Rapier's shape casts against a box are off by a tolerance that grows with the box (33.8 mm on the
  240 m ground box, 10.8 mm on a 60 m sidewalk, 0.31 mm on a 2 m tile, 0 on a half-space). The character
  controller places the capsule with them. The 1 m/s downward push was not the cause (findings.md corrected).
- Fix: ground = half-space (`GroundPlane` in City.tsx), sidewalk steps cut into ≤ 2 m tiles (`physicsGround`,
  `tileRect`); `stepPlayer` sets the grounded capsule on the exact ground read from the colliders
  (`groundSupport.restHeight`), between its previous height and the controller's (± 1 cm).
- Tests: `groundSupport.test.ts` (8, incl. rotation sign checked by mutation), `controllerStep.test.ts` now on the
  game's layout + « capsule on the ground » (walk/run on road, onto, along and off a sidewalk, stops; < 2 mm),
  red first (19.8 / 16.5 mm); `ground.test.ts` (+3); e2e `capsule-ground.spec.ts` (0.00 mm in game; red on the
  old code, −20.3 mm). tsc OK, vitest 561/561, build OK, e2e 14/14.
- Avatar rise at rest now = visible floor thickness only: sidewalk 0, road 10, alley 15, court 26, disc 35 mm (max;
  ceiling 80). Measures: `docs/screenshots/phase-6/capsule/mesures.json`.

## Session: 2026-12-18 (Phase 6 — end of the programme)
- Bundle (commit 5dceceb): 5 SHOTS HUD no longer imports three (`shotInput.ts`, `avatarClips.ts`); 3D vendors in
  vendor-three / vendor-r3f / vendor-rapier (`includeDependenciesRecursively: false`); `world-chunks.json` emitted
  for the loader. Main chunk 759.6 → 380 kB (gzip 227 → 126 kB). `bundle.test.ts` red first (2 chains).
- Loading (b1f68dc): `worldLoader` streams chunks + avatar GLB, `useLoading` weights 90/5/5, `LoadingScreen`
  progressbar. 8 Mbps: 0 → 90 % in 2.1 s, ready 8.7 s (SwiftShader). Captures `phase-6/chargement/`.
- Quality hitch (b1f68dc): `precompileQualities` + `needsPrecompile` (quality.test.ts +6, red first). Auto drop to
  low: 22 programs / 30 materials compiled before, 0 after (3/3 runs). First version ran once and missed the avatar
  and the signs, which mount later (2 runs out of 3 still compiled 13): re-run when new programs appear in auto.
  `phase-6/qualite/mesures.json`. Frame times under SwiftShader (≈ 180 ms) too noisy to give a ms figure.
- AimShot (2cb860c): set point +3 cm up, +3 cm to the shooting side, guide hand on the ball's side, guide elbow
  back. Face visible from the front; at three-quarter still partly covered. Two iterations, renders compared.
- SEO / favicon / OG (d58a606): `public/og-image.png` from an in-game frame + `tools/og/og.html`.
- Browsers (d47cc1a): `playwright.browsers.config.ts`, Chrome 147.0.7727.137 + Firefox 162.0, 4/4. Edge: not installed.
- Lighthouse 13.9.0 (f3ed806): recruiter mobile 80 (CLS 0.312, web fonts) → 97/98/97 after font preloads (CLS 0);
  desktop 100. Reports `phase-6/lighthouse/`.
- Checks: tsc OK, vitest 587/587, build OK, e2e 14/14 (before the font preload commit; re-run after the review).
