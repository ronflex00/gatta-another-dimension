/** Neon brightness over time. seed 0 = steady; any other seed = a tired tube with short stutters. */
const hash = (n: number) => {
  const s = Math.sin(n) * 43758.5453
  return s - Math.floor(s)
}

export function neonLevel(t: number, seed: number): number {
  if (seed === 0) return 1
  // about one second in six is a "bad" second, during which the tube blinks at 12 Hz
  const bad = hash(Math.floor(t * 0.9 + seed * 3.1) * 12.9898 + seed) > 0.84
  if (!bad) return 1
  return hash(Math.floor(t * 12 + seed * 17) * 78.233) > 0.45 ? 1 : 0.22
}

/** GLSL twin of neonLevel (same constants), for the sign shader. */
export const NEON_GLSL = /* glsl */ `
float neonHash(float n) { return fract(sin(n) * 43758.5453); }
float neonLevel(float t, float seed) {
  if (seed == 0.0) return 1.0;
  bool bad = neonHash(floor(t * 0.9 + seed * 3.1) * 12.9898 + seed) > 0.84;
  if (!bad) return 1.0;
  return neonHash(floor(t * 12.0 + seed * 17.0) * 78.233) > 0.45 ? 1.0 : 0.22;
}`
