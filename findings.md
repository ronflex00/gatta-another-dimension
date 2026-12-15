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
