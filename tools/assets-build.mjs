// Regenerates the shipped avatar: Blender (headless) → rigged GLB → gltf-transform (meshopt).
// Usage: npm run assets:build            (MPFB-based avatar → public/models/gatta-avatar.glb)
//        npm run assets:build -- --legacy    (also the previous procedural avatar → gatta-avatar-legacy.glb, the fallback)
//        npm run assets:build -- --variants  (also the 3 static outfit variants, for the preview page)
// The MPFB base is read from ~/.cache/gatta-avatar (see docs/character-pipeline.md to create it once).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
const blender = process.env.BLENDER ?? 'blender'
const script = 'tools/blender/build_avatar.py'
const tmp = mkdtempSync(join(tmpdir(), 'gatta-avatar-'))
const out = 'public/models/gatta-avatar.glb'
const legacy = 'public/models/gatta-avatar-legacy.glb'

const optimize = (src, dst) => {
  run('npx', ['@gltf-transform/cli', 'optimize', src, dst,
    '--compress', 'meshopt', '--texture-compress', 'false',
    // keep the skeleton, per-material primitives and the custom lock attributes intact
    '--palette', 'false', '--prune-attributes', 'false', '--flatten', 'false', '--join', 'false',
    '--instance', 'false', '--simplify', 'false'])
  console.log(`assets:build → ${dst} (${(statSync(dst).size / 1024).toFixed(0)} KB)`)
}

// fails (exit 1) when the avatar is over its budget: 30k triangles, 4 MB
run(blender, ['-b', '--factory-startup', '-P', 'tools/blender/build_avatar_human.py', '--', '--out-dir', tmp,
  '--clips-json', 'src/game/avatar/avatarClips.json'])
optimize(join(tmp, 'gatta-human.glb'), out)
run('node', ['tools/measure-gait.mjs', out])

if (process.argv.includes('--legacy')) {
  run(blender, ['-b', '--factory-startup', '-P', script, '--', '--variant', 'v2', '--rig', '--out-dir', tmp,
    '--clips-json', join(tmp, 'legacy-clips.json')])
  optimize(join(tmp, 'gatta-v2-rigged.glb'), legacy)
}

if (process.argv.includes('--variants')) {
  run(blender, ['-b', '--factory-startup', '-P', script, '--', '--variant', 'all', '--out-dir', 'public/models/variants'])
}
