// Renders the avatar poses of the recruiter-mode menus (public/menu/pose-*.webp).
// Usage: npm run assets:menu   (Blender headless: builds the raw rigged GLB, then renders 8 poses)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
const blender = process.env.BLENDER ?? 'blender'
const tmp = mkdtempSync(join(tmpdir(), 'gatta-menu-'))
const out = 'public/menu'
// the shipped avatar (MPFB base, see docs/character-pipeline.md); clips json to tmp: the game's stays as built
run(blender, ['-b', '--factory-startup', '-P', 'tools/blender/build_avatar_human.py', '--', '--out-dir', tmp, '--clips-json', join(tmp, 'clips.json')])
run(blender, ['-b', '--factory-startup', '-P', 'tools/blender/render_menu_poses.py', '--',
  '--glb', join(tmp, 'gatta-human.glb'), '--clips', 'src/game/avatar/avatarClips.json', '--out', out, '--size', '900'])
for (const f of readdirSync(out)) console.log(`${out}/${f} ${(statSync(join(out, f)).size / 1024).toFixed(0)} KB`)
