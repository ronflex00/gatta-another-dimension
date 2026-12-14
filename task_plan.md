# Task Plan: GATTA: ANOTHER DIMENSION — portfolio web 3D (from scratch)

## Goal
A desktop browser 3D portfolio. It is an original anime/cel-shaded urban district, explored in third person by a code-generated avatar of Gatta. It has a GATTA STREETBALL court with a "5 SHOTS CHALLENGE" mini-game, animated React overlays for the portfolio content, a recruiter mode and a mobile fallback page. It targets ~60 FPS.

## Next Step
Gatta picks V1, V2 or V3. Then: armature + skinning in build_avatar.py, Idle/Walk/Run in place, lock secondary motion (per-vertex root→tip weight), export, runtime loader with crossfades + procedural fallback.

## Current Phase
Phase 2: the 3 variants are done; WAITING for Gatta's choice before rig and animation

## Context change (2026-12-14)
The GitHub repo `ronflex00/gatta-another-dimension` was empty, and no copy of the earlier code (sprints 3A–4C) exists on this machine. Gatta chose to **restart from zero**. The brief's Phases 1–5 are therefore shifted by one, and a new **Phase 1 — Socle** builds the foundation that the brief assumed already existed (controls, camera, intro, HUD, Esc menu, overlays, recruiter mode, mobile page).

## Phases

### Phase 0: Audit & plan
- [x] Repo cloned (empty), branch `feat/refonte-avatar-monde-streetball` created
- [x] Tooling inventory (Node, Blender, gltf-transform, Playwright, versions and peer deps)
- [x] Skills inventory (available vs missing)
- [x] Detailed plan for phases 1–6
- **Status:** complete
- Note: no "current state" screenshots, because there was nothing to run.

### Phase 1: Socle — scaffold, controls, camera, app shell
- [x] Vite + React + TS strict + Tailwind + GSAP + Zustand + R3F/drei/rapier; self-hosted fonts (Barlow Condensed, Space Grotesk, IBM Plex Mono)
- [x] Scripts: dev, build, preview, typecheck, test (Vitest), e2e (Playwright), assets:build (stub)
- [x] Design tokens v0 (palette, fonts, easing) in one file, consumed by Tailwind and three.js
- [x] Rapier world: ground plane, kinematic character controller (capsule), placeholder test blocks
- [x] Input: ZQSD + WASD + arrows (by `event.code`, so AZERTY and QWERTY both work), Shift to run, E to interact, Esc to pause; tested pure input→intent mapping
- [x] Third-person camera: mouse orbit (pointer lock), bounded zoom on wheel, smoothing, wall collision via ray (camera-systems)
- [x] Placeholder procedural avatar (toon capsule + head) = the permanent fallback
- [x] App shell: intro screen, HUD, Esc pause menu, overlay system (GSAP enter/exit, keyboard close), interaction prompt "E", recruiter mode (direct 2D access to all sections, no 3D load), mobile/touch fallback page
- [x] Content model `src/content/*.ts` (typed), filled ONLY with data Gatta provides (placeholders clearly marked TODO otherwise)
- [x] Tests: input mapping, store transitions, overlay open/close, recruiter mode route; Playwright smoke (intro → explore → open overlay → Esc → recruiter mode); screenshots in docs/screenshots/phase-1/
- **Status:** complete
- Notes: the real-GPU FPS was not measured (headless = software rendering). Pointer lock cannot be tested headless (the drag-to-look fallback works). `layout.ts` tests were written after the code (TDD gap, disclosed).

### Phase 2: Avatar (brief's Phase 1)
- Direction change (Gatta, 2026-12-14): freeform locs (not an afro), 3 outfit variants, budget ≤20k tris (locks ≤6k).
- [x] docs/art/avatar-style.md (create-game-assets)
- [x] build_avatar.py generates V1/V2/V3 within budget (17.1k / 19.8k / 18.0k tris, locks 5.0k, GLB ~0.4 MB)
- [x] Turnarounds rendered with the runtime look (toon + outline) and reviewed; fixed arches/spikes, feminine face, pelvis panel, floating collar, tee poking through
- [ ] STOP: Gatta's choice
- [ ] Generation script (Path A: `tools/blender/build_avatar.py` headless; Path B: `tools/avatar/*.ts` SkinnedMesh + code skeleton + distance weights, cached to GLB via GLTFExporter)
- [ ] Toon material (3-step gradient map) + inverted-hull outline; blink
- [ ] Clips exactly named: Idle, Walk, Run (+ BasketballIdle, Dribble, AimShot, Shoot, Celebrate, which can wait until Phase 5); in place, clean loops, origin at feet
- [ ] gltf-transform optimisation; budget ≤15k tris, ≤3 MB
- [ ] Integration in `src/game/avatar/` with characterConfig, speed-based crossfades, automatic fallback to the procedural avatar
- [ ] docs/character-pipeline.md
- [ ] Tests: GLB loads, clips present by name, fallback when the file is missing, clip selection by speed; screenshots front/side/back, idle/walk/run
- **Status:** pending

### Phase 3: World "Urban Rebellion" (brief's Phase 2)
- [ ] Layout (level-design): central plaza, 2–3 streets/alleys, one landmark building per portfolio section, natural path to the court
- [ ] Modular buildings (cornices, balconies, fire escapes, AC units, shutters), lit shop windows, original neon signs, procedural street-art (canvas/SVG)
- [ ] Props instanced: lamps, benches, bins, bollards, bikes, boxes, plants, overhead cables, puddles
- [ ] Ground: sidewalks, curbs, crosswalks, markings
- [ ] Golden-hour lighting, one shadow-casting sun, fog, gradient sky, light bloom/vignette if budget allows
- [ ] Life: clouds/smoke, neon flicker, pigeons/leaves, static idle NPC silhouettes
- [ ] Perf: InstancedMesh, merged statics, atlas, DPR ≤1.5, <150 draw calls; before/after numbers in findings.md
- **Status:** pending

### Phase 4: GATTA STREETBALL court + ball (brief's Phase 3)
- [ ] Half-court with canvas-texture lines, fence, floodlights, benches, original sign
- [ ] Hoop: pole, backboard, torus rim, light swaying net
- [ ] Ball: Ø 0.24 m (1 unit = 1 m), procedural pebbled orange + 8-panel black seams, toon + outline
- [ ] E interaction point near the ball (no shooting yet)
- **Status:** pending

### Phase 5: Mini-game "5 SHOTS CHALLENGE" (brief's Phase 4)
- [ ] Enter with E → GSAP 2D transition → dedicated shooting camera; avatar in BasketballIdle/Dribble
- [ ] Hold to charge (HUD gauge), mouse aim, release → AimShot/Shoot
- [ ] Rapier physics: ground, backboard, rim ring of small sphere colliders, restitution/damping tuned (physics-tuning, or an equivalent if that skill is missing)
- [ ] Top→bottom sensor under the rim, no double counting
- [ ] 5 shots × 2 pts, results screen, replay / back to town, best score in localStorage (versioned key)
- [ ] Juice: "SWISH! +2", short hit-stop / light shake, Celebrate, net reaction, SFX
- [ ] Tests: scoring, anti double count, 5-shot cycle, replay, exit; Playwright enter/exit
- **Status:** pending

### Phase 6: UI, audio, polish, final perf (brief's Phase 5)
- [ ] Centralised design system tokens; harmonise intro/HUD/pause/overlays/recruiter mode; WCAG AA, full keyboard navigation
- [ ] Original procedural music (Web Audio), UI/footstep/ball SFX, buses, mute, autoplay-safe start
- [ ] Loading screen with real progress, GLB preload
- [ ] Final measures (FPS, draw calls, bundle gzip, assets), code review, finish branch (no push)
- **Status:** pending

## Decisions Made
| Decision | Rationale |
|----------|-----------|
| Restart from zero (Gatta, 2026-12-14) | Remote repo empty, no local copy |
| Insert Phase 1 "Socle" and shift the brief's phases by +1 | The brief assumed controls/UI/overlays already existed |
| Rapier via @react-three/rapier 2.2 | Peer deps: react ^19, three ≥0.159, fiber ^9.0.4, so compatible |
| Keyboard mapping by `KeyboardEvent.code` | ZQSD on AZERTY = WASD codes; one mapping covers both layouts plus arrows |
| Avatar path A: Blender headless (bpy scripts in tools/blender/) | Blender 5.3.1 installed and smoke-tested 2026-12-14 |

## Errors Encountered
| Error | Resolution |
|-------|------------|
| GitHub repo empty | User chose to restart from zero |
| manualChunks made index statically import the 3D chunk | Removed manualChunks; Vite splits the lazy Game chunk correctly |
| Playwright 1.66 needs chromium-1259 | `npx playwright install chromium` (user cache) |
| Camera slid across the level after a teleport | followFactor hard-cut beyond 4 m (test first) |
