// Regenerates the shipped avatar: Blender (headless) → rigged GLB → gltf-transform (meshopt).
// Usage: npm run assets:build            (rigged V2 → public/models/gatta-avatar.glb)
//        npm run assets:build -- --variants  (also the 3 static outfit variants, for the preview page)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
const blender = process.env.BLENDER ?? 'blender'
const script = 'tools/blender/build_avatar.py'
const tmp = mkdtempSync(join(tmpdir(), 'gatta-avatar-'))
const out = 'public/models/gatta-avatar.glb'

run(blender, ['-b', '--factory-startup', '-P', script, '--', '--variant', 'v2', '--rig', '--out-dir', tmp,
  '--clips-json', 'src/game/avatar/avatarClips.json'])
run('npx', ['@gltf-transform/cli', 'optimize', join(tmp, 'gatta-v2-rigged.glb'), out,
  '--compress', 'meshopt', '--texture-compress', 'false',
  // keep the skeleton, per-material primitives and the custom lock attributes intact
  '--palette', 'false', '--prune-attributes', 'false', '--flatten', 'false', '--join', 'false',
  '--instance', 'false', '--simplify', 'false'])
console.log(`assets:build → ${out} (${(statSync(out).size / 1024).toFixed(0)} KB)`)
run('node', ['tools/measure-gait.mjs', out])

if (process.argv.includes('--variants')) {
  run(blender, ['-b', '--factory-startup', '-P', script, '--', '--variant', 'all', '--out-dir', 'public/models/variants'])
}
