import { getBus, isMuted } from './bus'

/**
 * Original synthesized court sounds (Web Audio, no samples, nothing to license): ball bounce,
 * backboard, rim ring, net swish and a light crowd cheer. All go through the SFX bus, so the
 * mute cuts them.
 */
export type UiSound = 'uiMove' | 'uiConfirm' | 'uiBack'
export type SfxKind = 'bounce' | 'board' | 'rim' | 'net' | 'crowd' | UiSound

interface UiNote { at: number; len: number; f0: number; f1: number; gain: number; type: OscillatorType }
/**
 * Menu sounds (Phase 6): short synthesized blips on the SFX bus. Move: one dry tick. Validate:
 * a rising two-note snap. Back: a falling blip. Original, generated at run time.
 */
export const UI_SOUNDS: Record<UiSound, { notes: UiNote[]; click: number }> = {
  uiMove: { notes: [{ at: 0, len: 0.045, f0: 1320, f1: 990, gain: 0.12, type: 'square' }], click: 0.05 },
  uiConfirm: {
    notes: [
      { at: 0, len: 0.06, f0: 660, f1: 700, gain: 0.14, type: 'square' },
      { at: 0.05, len: 0.09, f0: 990, f1: 1480, gain: 0.16, type: 'triangle' },
    ],
    click: 0.12,
  },
  uiBack: {
    notes: [
      { at: 0, len: 0.05, f0: 880, f1: 760, gain: 0.12, type: 'square' },
      { at: 0.04, len: 0.08, f0: 600, f1: 360, gain: 0.12, type: 'triangle' },
    ],
    click: 0.06,
  },
}

/** 0..1 loudness for an impact at `speed` m/s. */
export const impactGain = (speed: number) => Math.min(1, Math.max(0, speed / 7)) ** 0.8

let noise: AudioBuffer | null = null
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise
  const len = ctx.sampleRate
  noise = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = noise.getChannelData(0)
  let seed = 1234567
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    d[i] = (seed / 0x3fffffff) - 1
  }
  return noise
}

function env(ctx: AudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  g.connect(out)
  return g
}

function noiseBurst(ctx: AudioContext, out: AudioNode, t: number, len: number, type: BiquadFilterType, freq: number, q: number) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  src.connect(f).connect(out)
  src.start(t, Math.random() * 0.5, len + 0.05)
  return src
}

function tone(ctx: AudioContext, out: AudioNode, t: number, len: number, f0: number, f1 = f0, type: OscillatorType = 'sine') {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len)
  o.connect(out)
  o.start(t)
  o.stop(t + len + 0.05)
}

export function playSfx(kind: SfxKind, speed = 5): void {
  if (isMuted()) return
  const bus = getBus()
  if (!bus) return
  const { ctx, sfx } = bus
  const t = ctx.currentTime + 0.005
  const k = impactGain(speed)
  if (kind === 'uiMove' || kind === 'uiConfirm' || kind === 'uiBack') {
    const spec = UI_SOUNDS[kind]
    for (const n of spec.notes) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 3800
      lp.connect(sfx)
      tone(ctx, env(ctx, lp, t + n.at, n.gain, 0.003, n.len), t + n.at, n.len, n.f0, n.f1, n.type)
    }
    noiseBurst(ctx, env(ctx, sfx, t, spec.click, 0.001, 0.02), t, 0.03, 'highpass', 3000, 0.8)
    return
  }
  switch (kind) {
    case 'bounce': {
      // rubbery thump: falling sine + a dull slap
      tone(ctx, env(ctx, sfx, t, 0.9 * k, 0.004, 0.2), t, 0.2, 140, 55)
      noiseBurst(ctx, env(ctx, sfx, t, 0.35 * k, 0.002, 0.05), t, 0.06, 'lowpass', 1100, 0.7)
      break
    }
    case 'board': {
      tone(ctx, env(ctx, sfx, t, 0.6 * k, 0.003, 0.16), t, 0.16, 95, 70)
      noiseBurst(ctx, env(ctx, sfx, t, 0.4 * k, 0.002, 0.09), t, 0.1, 'bandpass', 520, 1.2)
      break
    }
    case 'rim': {
      // metal ring: inharmonic partials with different decays
      for (const [f, d, a] of [[612, 0.55, 0.32], [1493, 0.34, 0.2], [2377, 0.2, 0.12], [3411, 0.12, 0.06]] as const) {
        tone(ctx, env(ctx, sfx, t, a * k, 0.002, d), t, d, f, f * 0.995, 'sine')
      }
      noiseBurst(ctx, env(ctx, sfx, t, 0.2 * k, 0.001, 0.03), t, 0.04, 'highpass', 2500, 0.7)
      break
    }
    case 'net': {
      noiseBurst(ctx, env(ctx, sfx, t, 0.28, 0.025, 0.3), t, 0.36, 'bandpass', 3200, 0.9)
      noiseBurst(ctx, env(ctx, sfx, t + 0.04, 0.12, 0.02, 0.22), t + 0.04, 0.28, 'highpass', 5200, 0.7)
      break
    }
    case 'crowd': {
      // light cheer: band-limited noise, swelling, with a fast irregular tremolo (many voices)
      const swell = ctx.createGain()
      swell.gain.setValueAtTime(0.0001, t)
      swell.gain.exponentialRampToValueAtTime(0.16, t + 0.25)
      swell.gain.setTargetAtTime(0.0001, t + 0.7, 0.35)
      swell.connect(sfx)
      const trem = ctx.createGain()
      trem.gain.value = 0.7
      trem.connect(swell)
      for (const [f, a] of [[5.3, 0.18], [8.9, 0.12], [13.1, 0.08]] as const) {
        const lfo = ctx.createOscillator()
        lfo.frequency.value = f
        const depth = ctx.createGain()
        depth.gain.value = a
        lfo.connect(depth).connect(trem.gain)
        lfo.start(t)
        lfo.stop(t + 2.2)
      }
      noiseBurst(ctx, trem, t, 2.1, 'bandpass', 950, 0.6)
      noiseBurst(ctx, trem, t, 2.1, 'bandpass', 1900, 1.1)
      break
    }
  }
}
