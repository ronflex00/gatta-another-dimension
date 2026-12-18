/**
 * Side-view posture from bone positions (avatar space: faces +Z, Y up). Angles are in degrees from
 * the vertical, positive forward; distances in cm, positive forward. Shared by the asset test and
 * tools/measure-posture.mjs.
 */
type V = { x: number; y: number; z: number }
export type BoneAt = (name: string) => V

/** the sneaker's heel and push-off pivot sit about this far behind / ahead of the ankle (m) */
export const FOOT_BASE = { heel: 0.06, pivot: 0.19 }

const mid = (a: V, b: V): V => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 })
const lerp = (a: V, b: V, t: number): V => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })
/** lean of the segment a → b in the side view, from the vertical, forward positive (deg) */
export const sagittal = (a: V, b: V) => (Math.atan2(b.z - a.z, b.y - a.y) * 180) / Math.PI

export interface Posture {
  /** hips → shoulders */
  trunk: number
  /** Hips → Spine: the lumbar segment, the tilt the pelvis gives the spine */
  pelvis: number
  /** Chest → Neck → Head */
  neck: number
  head: number
  /** shoulders ahead of the hips (cm) */
  shoulderOverHip: number
  /** ankles ahead of the hips (cm): negative when the legs slant forward under a body leaning back */
  ankleOverHip: number
  /** centre of gravity ahead of the mean ankle on the ground (cm) */
  cogOverAnkles: number
  /** how far inside the feet's ground base (heel to push-off pivot) the centre of gravity falls (cm);
   * negative: outside it */
  cogMargin: number
  /** the plumb line points, for drawing: z and y (m) */
  line: { name: string; y: number; z: number }[]
  /** centre of gravity (m) */
  cog: V
}

export function postureOf(P: BoneAt): Posture {
  const at = (n: string) => P(n)
  const hip = mid(at('UpperLeg_L'), at('UpperLeg_R'))
  const shoulder = mid(at('UpperArm_L'), at('UpperArm_R'))
  const knee = mid(at('LowerLeg_L'), at('LowerLeg_R'))
  const ankle = mid(at('Foot_L'), at('Foot_R'))
  const head = at('Head'), neck = at('Neck'), chest = at('Chest'), spine = at('Spine'), hips = at('Hips')
  const eyes = mid(at('Eye_L'), at('Eye_R'))
  // segment masses and centres (Winter, Biomechanics of Human Movement)
  const parts: [V, number][] = [
    [lerp(neck, eyes, 0.6), 0.081],
    [lerp(hip, shoulder, 0.5), 0.497],
  ]
  for (const s of ['L', 'R']) {
    parts.push(
      [lerp(at(`UpperArm_${s}`), at(`LowerArm_${s}`), 0.436), 0.028],
      [lerp(at(`LowerArm_${s}`), at(`Hand_${s}`), 0.43), 0.016],
      [at(`Hand_${s}`), 0.006],
      [lerp(at(`UpperLeg_${s}`), at(`LowerLeg_${s}`), 0.433), 0.1],
      [lerp(at(`LowerLeg_${s}`), at(`Foot_${s}`), 0.433), 0.0465],
      [at(`Foot_${s}`), 0.0145],
    )
  }
  const m = parts.reduce((a, [, w]) => a + w, 0)
  const cog = parts.reduce((a, [p, w]) => ({ x: a.x + p.x * w / m, y: a.y + p.y * w / m, z: a.z + p.z * w / m }), { x: 0, y: 0, z: 0 })
  // feet on the ground: within 3 cm of the lower one
  const feet = [at('Foot_L'), at('Foot_R')]
  const low = Math.min(...feet.map((f) => f.y))
  const down = feet.filter((f) => f.y < low + 0.03)
  const lo = Math.min(...down.map((f) => f.z - FOOT_BASE.heel)), hi = Math.max(...down.map((f) => f.z + FOOT_BASE.pivot))
  const ankleZ = down.reduce((a, f) => a + f.z, 0) / down.length
  return {
    trunk: sagittal(hip, shoulder),
    pelvis: sagittal(hips, spine),
    neck: sagittal(chest, neck),
    head: sagittal(neck, head),
    shoulderOverHip: (shoulder.z - hip.z) * 100,
    ankleOverHip: (ankle.z - hip.z) * 100,
    cogOverAnkles: (cog.z - ankleZ) * 100,
    cogMargin: Math.min(cog.z - lo, hi - cog.z) * 100,
    line: [
      { name: 'head', y: eyes.y, z: eyes.z },
      { name: 'shoulder', y: shoulder.y, z: shoulder.z },
      { name: 'hip', y: hip.y, z: hip.z },
      { name: 'knee', y: knee.y, z: knee.z },
      { name: 'ankle', y: ankle.y, z: ankle.z },
    ],
    cog,
  }
}
