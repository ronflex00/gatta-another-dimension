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
