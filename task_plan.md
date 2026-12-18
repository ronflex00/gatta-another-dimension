# Task Plan: GATTA: ANOTHER DIMENSION — portfolio web 3D (from scratch)

## Goal
A desktop browser 3D portfolio. It is an original anime/cel-shaded urban district, explored in third person by a code-generated avatar of Gatta. It has a GATTA STREETBALL court with a "5 SHOTS CHALLENGE" mini-game, animated React overlays for the portfolio content, a recruiter mode and a mobile fallback page. It targets ~60 FPS.

## Next Step
Phase 6 end: global code review (requesting-code-review), fixes, finishing-a-development-branch without push, then STOP with the report and the pre-launch list. Phase 7 (skate) only after Gatta validates Phase 6.

## Current Phase
Phase 6 in progress (2026-12-16): 6.0 branding done, menu checkpoint done, waiting for review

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
- [x] Gatta's choice: V2 (2026-12-14)
- [x] Path A: rig (21 bones) + skinning + clips Idle/Walk/Run in build_avatar.py (`--rig`), NLA export at 30 fps
- [x] Weight fixes found on posed renders: sleeve webbing (garment distance weights), tee poking through (copies bomber weights), arm swing order (Euler YXZ)
- [x] Toon + outline (existing toonify), blink (eye bone scale), lock sway shader (toon + outline)
- [x] gltf-transform meshopt: 808 KB → 188 KB; 19,834 tris (budget 20k from the Phase 2 brief), locks 5,040
- [x] Integration: characterConfig, locomotion with hysteresis, crossfades with gait phase sync, timeScale from measured natural speeds, AvatarSlot + AvatarBoundary fallback
- [x] `npm run assets:build` = Blender + gltf-transform + gait measurement (reproducible)
- [x] docs/character-pipeline.md, ASSETS_LICENSES updated
- [x] Tests: GLB contract (7), locomotion, blink, lock sway, slot/boundary; e2e idle/walk/run + fallback; in-game captures
- Deferred: clips BasketballIdle, Dribble, AimShot, Shoot, Celebrate → Phase 5. Polish options still open: blocky shoes, mitten hands.
- **Status:** complete

### Phase 3: World "Urban Rebellion" (brief's Phase 2)
Design (2026-12-15, level-design): metric = capsule r 0.3 m, autostep 0.3 m, no jump, walk 2.4 / run 5.6 m/s → passages ≥ 1.2 m, curbs ≤ 0.3 m.
Map (+X east, −Z north; spawn (0,4), camera looks north):
- Plaza 30×30 m (x,z ∈ [−15,15]), closed by buildings. Landmarks with doors on the plaza: about (N-W), projects (N-E), education + journey (W), experience + skills (E), contact (S, centre).
- Main street north x ∈ [−6,6] down to z = −60 (road + sidewalks): hobbies (a sports shop) on it, then the court lot x ∈ [−16,16], z ∈ [−84,−60] (court built in Phase 4; Phase 3 = asphalt, fence, floodlights visible from the plaza as a leading landmark).
- East alley z ∈ [−3,3] to x = 48 (dead end with a mural); west street z ∈ [−5,5] to x = −50 (dead end).
- Checks as tests: rects never overlap; walkables bounded (flood fill never escapes); every zone + court gate reachable from spawn on a 0.25 m grid with props; zones ≥ 2×INTERACT_RADIUS apart and out of colliders.
Rendering plan: static geometry merged into ONE vertex-coloured toon mesh (+ lit windows, 3 neon colours, sign atlas, mural atlas), props as InstancedMesh, sky gradient sphere, sun with player-following bounded shadow, CSS vignette, neon glow baked in the sign canvas (no post-process unless budget allows).
- [x] Layout data + reachability tests (district.ts, grid flood fill)
- [x] Building kit (facade modules: cornices, balconies, fire escapes, AC, shutters, shopfronts) → merged vertex-colour geometry
- [x] Ground: roads, sidewalks + curbs, crosswalks, markings, manholes, puddles
- [x] Signs (original neon names per section) + procedural street-art atlas
- [x] Props instanced: lamps, benches, bins, barriers, bollards, bikes, boxes, plants, cables (props.ts + Props.tsx: 9 kinds, InstancedMesh per kind/layer, cables + lanterns merged, lamp light pools; tests incl. lane to the court)
- [x] Lighting: dusk sun + hemisphere, gradient sky, fog, vignette
- [x] Life: clouds, smoke, neon flicker, pigeons (scatter near the player), leaves, idle NPC silhouettes (life.ts + Life.tsx; court lot placeholder courtLot.ts)
- [x] Colliders, e2e updated (zones exposed in debug), screenshots, draw calls/FPS before & after in findings.md
- **Status:** complete

### Phase 3.5: personalisation (asked 2026-12-15)
- [x] Glasses in build_avatar.py (thin round black frame + gold detail, lightly tinted clear lenses), sunglasses variant (dark lenses, #EF3E42 glint), `glasses` option in characterConfig; face + 3/4 renders of both in docs/screenshots/phase-3_5/; no clipping with locks, brows or outline in Idle/Walk/Run
- [x] Senegal at Parcours: correct flag on a waving mast (official proportions and colours, checked), facade pennant; mural « DAKAR → BORDEAUX » with travel line, discreet French flag, dates from portfolio.ts (keep « À confirmer »); baobab, wax-inspired generated awning, simplified original « car rapide »
- [x] 4–5 personal touches: GATTA tag as logo, « RECHERCHE ALTERNANCE » poster opening Contact, hobby objects at Loisirs, LED ticker of project names near Projets, a discreet easter egg
- [x] Tests (E points reachable, lanes clear, no text overlap), captures reviewed, draw calls before/after in findings.md, local commit
- **Status:** complete

### Phase 4: GATTA STREETBALL court + ball (brief's Phase 3)
- [x] Half-court replacing the placeholder lot: coloured surface in the palette, crisp lines (key, free-throw, 3-pt arc); fence, floodlights that really light the court, benches, GATTA graffiti, arch kept
- [x] Hoop: pole, backboard, torus rim, light swaying net
- [x] Ball: Ø 0.24 m (1 unit = 1 m), procedural pebbled orange + 8-panel black seams, toon + outline
- [x] E interaction point near the ball (no shooting yet)
- [x] Tests, captures, measures, local commit, report, then STOP (the only stop after 3.5)
- **Status:** complete

### Phase 5: Mini-game "5 SHOTS CHALLENGE" (brief's Phase 4)
- [x] Blender clips BasketballIdle, Dribble, AimShot, Shoot, Celebrate (in place, same rig); ball on the Hand_R socket, release at 0.4 s from avatarClips.json
- [x] Enter with E → GSAP « 5 SHOTS CHALLENGE » → dedicated shooting camera; « Échap pour quitter » always visible; Escape restores camera, controls, ball on its rack
- [x] 5 spots (2 key, free throw, wing, 1 behind the arc worth 3); mouse aim, hold/release gauge with a perfect zone, light assist (SHOT.assist)
- [x] Physics: Rapier kept for the player; the ball uses a home-made 240 Hz integrator with an exact torus rim (Rapier has no torus); see findings.md
- [x] Top→bottom sensor, no double count, no false positive (tests)
- [x] HUD, result screen, best score in localStorage (gatta.5shots.v1), Rejouer / Retour en ville
- [x] Juice: SWISH! / Panier / Raté, net kick, shake + hit-stop on a swish, Celebrate, synthesized SFX on a new audio bus (M = mute)
- [x] Quality auto/high/low (low = 2 floodlights, 1024 shadows; auto → low under 50 fps)
- [x] Unit tests, Playwright (enter, 5 shots, result, replay, Escape, back in town, low quality), measures, captures, local commit
- **Status:** complete

### Phase 6: UI, audio, polish, final perf (brief's Phase 5)
- [x] 6.0 Less « GATTA » in the city: inventory, wordless street art, court name candidates, before/after captures (commit c1c8d03)
- [x] Design tokens (colours, type, spacing, radii, shadows, motion budgets) mirrored in CSS and tested; WCAG pairs tested
- [x] Menu infrastructure: TransitionManager (one killable timeline per channel), choreography builders tested against the budgets, UI sounds on the SFX bus, « réduire les animations » setting
- [x] CHECKPOINT: recruiter main menu + Projets screen, video and captures in docs/screenshots/phase-6/menus/
- [x] Gatta's review of the checkpoint: menu and Projets style validated, court name « 221 COURT » kept (2026-12-16)
- [ ] 6.A Avatar motion + model checkpoint (see Phase 6.A below), then STOP for review
- [x] Same style on pause, in-game overlays, mini-game result, HUD and the 7 other recruiter screens (2026-12-18): shared section cards, SlabMenu (pause + result), overlay in the screen grammar, captures in docs/screenshots/phase-6/ui-harmonie/. The options screen comes with the options menu below.
- [x] Options menu (quality, master and effects volumes, mute, mouse sensitivity, invert Y, reduce motion) from the pause and from recruiter mode, stored per browser (2026-12-18)
- [x] Idle regression (asked 2026-12-18): the body crept and stepped on its own after a stop; cause in the physics step (findings.md), body at rest no longer moved by the controller, floor cached under planted feet, Rapier unit test + e2e 20 s idle at 3 places, curves and video in docs/screenshots/phase-6/avatar-idle/
- [x] First-launch controls help (2026-12-18): card in the street on the first visit (Enter or « C'est parti », remembered per browser), « Aide aux commandes » in the pause reopens it, one controls list shared with the pause; captures in docs/screenshots/phase-6/aide/
- [x] Original procedural music (Web Audio), variation near the court, autoplay-safe start (2026-12-18): 86 bpm groove in F minor, court layer by distance, level per app phase, « Musique » slider in the options; offline render and spectrogram in docs/screenshots/phase-6/musique/
- [x] Capsule sinking, root cause (2026-12-18, commit 3f90165): inexact Rapier casts on large boxes; half-space ground, ≤ 2 m sidewalk tiles, exact resting height; < 2 mm walking, running, stopped, on sidewalks
- [x] Loading screen with real progress (2026-12-18): streamed chunks + avatar GLB bytes, physics, first frames; only goes up; HUD waits for it
- [x] Bundle reduction (2026-12-18): main chunk 759.6 → 380 kB (gzip 227 → 126 kB), 3D vendors in their own chunks, static-import guard test; recruiter mode downloads no 3D code
- [x] Browsers (2026-12-18): Chrome 147 stable and Firefox 162, 4/4 (`npm run test:browsers`); Edge not installed here, to check by hand
- [x] Lighthouse on recruiter mode (2026-12-18): mobile 80 → 97-98 after preloading the first-paint fonts (CLS 0.31 → 0), desktop 100; a11y / best practices / SEO 100
- [x] SEO tags, favicon, Open Graph image (2026-12-18); absolute og:image / canonical wait for the domain
- [x] AimShot face (2026-12-18): visible from the front, partly covered at three-quarter
- [x] Low-quality hitch (2026-12-18): other quality's shaders precompiled; the auto drop compiles 0 programs (was 22)
- [ ] Final measures, code review, finish branch (no push)
- **Status:** in_progress

### Phase 6.A: avatar motion realism + model upgrade (asked 2026-12-16)
- [x] Diagnostic: before.webm, metrics, 14 problems in findings.md
- [x] CMU licence verified; clips chosen and downloaded (not committed)
- [ ] ASF/AMC parser + retarget in Blender (Idle, Walk, Run, start/stop/turn), loops, in place, feet planted by IK
- [ ] Runtime: speed blend tree, playback rate = speed / stride speed, slip test, lean, smoothed turn, head look-at
- [ ] Locks: bone chains + spring simulation with collisions, finer lock geometry
- [ ] Model: proportions, face, articulated fingers, locks, clothes folds, materials/outline, LOD
- [ ] Basket clips (mocap body + IK arms, release synced)
- [ ] 8 menu poses regenerated
- [ ] Before/after video + model renders, tests, measures, commit, STOP
- **Status:** in_progress

### Phase 6.B: new character base (asked 2026-12-17)
- [x] Step 1: compare the MPFB2 and Quaternius bases (commit 8f109d1). Gatta chose A, MPFB2.
- [x] Step 2: finish the MPFB base: face style 2, face lighting in the shader, clothes, sneakers, locks, budget 29.9k triangles, clips, legacy fallback, menu poses, captures, video
- [x] Step 3 (widened to legs and feet, asked 2026-12-17): track width and knees from the hips, flat feet, idle stance, wider cargo, 29 cm sneakers with a thick white sole, foot locking (soles, heading, steps that land), lean without sinking, frame order, ±1 cm ground tests, 8 menu poses, before/after video, foot curves
- [x] Posture and shot (asked 2026-12-18, items 3 and 4; items 1 and 2 never arrived): plumb-line diagnosis (findings.md), feet under the hips and spine tipped 3° forward in the idle stance, pose guard against the mixer's held keyframes (feet rising in the shot), full-body shot camera, gauge moved, posture and shot tests, before/after video
- [x] Items 1 and 2 (asked 2026-12-18): soles on the visible floor (plaza slab, emblems, court paint) through an avatar-side floor lookup, tested in the real scene at 11 places; top and bottom harmonised (sleeve/cargo luminance 18.5 → 5.8, shoulders/thighs 1.25 → 1.11, one shadow colour and tint for every garment), plumb line unchanged, captures in docs/screenshots/phase-6/avatar-harmonie/
- **Status:** complete

## Decisions Made
| Decision | Rationale |
|----------|-----------|
| Restart from zero (Gatta, 2026-12-14) | Remote repo empty, no local copy |
| Insert Phase 1 "Socle" and shift the brief's phases by +1 | The brief assumed controls/UI/overlays already existed |
| Rapier via @react-three/rapier 2.2 | Peer deps: react ^19, three ≥0.159, fiber ^9.0.4, so compatible |
| Ball physics: home-made fixed-step integrator, not Rapier (Phase 5) | No torus collider in Rapier; exact rim, deterministic, testable in Node, shared with the shot model |
| Three-point shot worth 3 | Simple (a `pts` per spot); max score 11 |
| Keyboard mapping by `KeyboardEvent.code` | ZQSD on AZERTY = WASD codes; one mapping covers both layouts plus arrows |
| Avatar path A: Blender headless (bpy scripts in tools/blender/) | Blender 5.3.1 installed and smoke-tested 2026-12-14 |
| Face style 2 out of 3 (2026-12-17) | Style 1 has 4-5 tone patches (too realistic); style 3 flattens the nose and the eyes fill the lenses; style 2 keeps nose/lips and 2-3 tones |
| Pose guard instead of switching the IK off during the shot (2026-12-18) | The feet rising came from IK edits accumulating on held keyframes (three.js skips unchanged values), not from the IK itself; the foot lock already lets go in the air |
| Feet on the visible floor via an avatar-side lookup of the floor slabs (`world/surface.ts`), not by moving the colliders (2026-12-18) | Colliders stay at y=0 ("ne touche pas au monde"); the avatar rises at most 8 cm, smoothed, over the slab it stands on |
| One cloth look for every garment (2026-12-18) | Same toon ramp, shadow colour, tint and rim on wool, sleeves, cargo and sneakers; only skin keeps its warm shadow |
| One SlabMenu for short menus (pause, 5 SHOTS result), one SectionContent for recruiter screens and in-game overlays (2026-12-18) | Same list, slab, choreography and sounds everywhere; a section's cards look identical in both modes |
| Options dialog isolates the keyboard by stopping keydown at the window in the capture phase (2026-12-18) | Native controls keep their keys (arrows on sliders/radios) while the game, the pause list and the recruiter shortcuts behind never fire |
| Face lighting in the shader (fill from the camera, floor, hue lock), world untouched | A three.js light cannot target one object; the brief forbids touching the world |

## Errors Encountered
| Error | Resolution |
|-------|------------|
| GitHub repo empty | User chose to restart from zero |
| manualChunks made index statically import the 3D chunk | Removed manualChunks; Vite splits the lazy Game chunk correctly |
| Playwright 1.66 needs chromium-1259 | `npx playwright install chromium` (user cache) |
| Camera slid across the level after a teleport | followFactor hard-cut beyond 4 m (test first) |
| phase2 e2e failed after Phase 5: auto quality went low mid-test in swiftshader and recompiled the lit materials | e2e specs pin the quality (e2e/pinQuality.ts); low path tested on its own |
| Menu focus lost in jsdom after GSAP touched an element | GSAP re-attaches elements whose offsetParent is null (always in jsdom: no layout); src/test/setup.ts gives connected elements their parent as offsetParent |
| Escape during the opening wipe was ignored (screen not swapped yet) | RecruiterMenu keeps the intended screen in a ref; test checked to fail without it |
| Projects gallery did not scroll: the menu's implicit grid column grew to the gallery's width | grid-template-columns: minmax(0, 1fr); gallery scrolled with scrollTo (scrollIntoView also scrolled the fixed menu) |
| phase2 e2e gait check intermittent under full-suite load | expect.poll on the gait instead of a fixed 800 ms wait |

## Later (noted 2026-12-15, NOT to do now)
- A bike to ride around the district: get on/off with E, riding controls, adapted camera.
- Keep the player control open to a "vehicle" without rewriting it. No refactor now; report anything that would block it.
- Check done at the end of Phase 4: nothing blocks it. Movement is a pure function (movement.ts) fed to one kinematic controller in Player.tsx; a vehicle mode can swap the speed and turn model and the capsule size. The camera reads `playerState`, so it follows whatever drives it (distance and pitch are plain orbit state). E prompts now take any `InteractId` (the ball uses it), so a 'bike' prompt fits without touching the sections. To plan then: the avatar's riding pose (a new clip in build_avatar.py) and the bike's collider.
