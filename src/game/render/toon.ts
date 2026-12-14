import { DataTexture, MeshToonMaterial, NearestFilter, RedFormat, type ColorRepresentation } from 'three'

/** 3-step ramp shared by every toon material (shadow, mid, light). */
export const toonRamp = (() => {
  const tex = new DataTexture(new Uint8Array([70, 160, 255]), 3, 1, RedFormat)
  tex.minFilter = NearestFilter
  tex.magFilter = NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
})()

const cache = new Map<string, MeshToonMaterial>()

/** Shared toon material per colour, so identical props reuse one material. */
export function toon(color: ColorRepresentation, emissive?: ColorRepresentation): MeshToonMaterial {
  const key = `${String(color)}|${String(emissive ?? '')}`
  let m = cache.get(key)
  if (!m) {
    m = new MeshToonMaterial({ color, gradientMap: toonRamp })
    if (emissive !== undefined) {
      m.emissive.set(emissive)
      m.emissiveIntensity = 1.2
    }
    cache.set(key, m)
  }
  return m
}
