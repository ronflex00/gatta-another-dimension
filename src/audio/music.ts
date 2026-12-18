import type { Phase } from '../store/useGameStore'

/**
 * Original procedural street groove (Phase 6): a relaxed boom-bap loop in F minor, synthesized at run time
 * (Web Audio, no samples, nothing to license). Composition and timing are plain data and pure functions,
 * tested on their own; the engine below only turns events into oscillators, a little ahead of the audio
 * clock. Near the court a second layer (clap, shaker, a delayed arpeggio) fades in with the distance.
 */

export const TEMPO = 86 // bpm
export const BAR_STEPS = 16 // sixteenths
export const LOOP_BARS = 8
/** sixteenth duration (s) */
export const STEP = 60 / TEMPO / 4
/** the off-beat sixteenths come late by this share of a step */
const SWING = 0.16

export type MusicKind = 'kick' | 'snare' | 'hat' | 'openHat' | 'bass' | 'keys' | 'clap' | 'shaker' | 'lead'
export interface MusicEvent {
  kind: MusicKind
  layer: 'street' | 'court'
  gain: number
  /** MIDI notes (pitched instruments) */
  notes?: number[]
  /** length in steps */
  len?: number
}

/** Two bars per chord: Fm9, Dbmaj7, Bbm9, C7(b9). Voicings for the keys; root for the bass. */
const CHORDS: { root: number; keys: number[] }[] = [
  { root: 41, keys: [53, 56, 60, 63, 67] }, // F2 | F Ab C Eb G
  { root: 37, keys: [49, 53, 56, 60] }, // Db2 | Db F Ab C
  { root: 34, keys: [49, 53, 56, 58, 60] }, // Bb1 | Db F Ab Bb C
  { root: 36, keys: [48, 52, 55, 58, 61] }, // C2 | C E G Bb Db
]
/** bass line per bar: [step, semitones over the root, length in steps] */
const BASS: [number, number, number][] = [[0, 0, 3], [3, 0, 1], [6, 7, 2], [10, 12, 2], [14, 7, 1]]
/** the court arpeggio: steps of the bar, and which chord tone (from the top) */
const LEAD: [number, number][] = [[0, 0], [3, 1], [6, 2], [8, 0], [11, 1], [14, 3]]

/** Events of the global sixteenth `step` (from the start of the music); `court` 0..1 scales the court layer. */
export function eventsAt(step: number, court: number): MusicEvent[] {
  const loop = Math.floor(step / (BAR_STEPS * LOOP_BARS))
  const bar = Math.floor(step / BAR_STEPS) % LOOP_BARS
  const s = step % BAR_STEPS
  const chord = CHORDS[Math.floor(bar / 2)]!
  const out: MusicEvent[] = []
  const street = (kind: MusicKind, gain: number, extra?: Partial<MusicEvent>) => out.push({ kind, layer: 'street', gain, ...extra })

  // drums
  if (s === 0 || s === 7 || s === 10 || (bar % 2 === 1 && s === 15)) street('kick', s === 0 ? 1 : 0.8)
  if (s === 4 || s === 12) street('snare', 1)
  if (bar % 2 === 1 && s === 15 && !(bar === LOOP_BARS - 1 && loop % 2 === 1)) street('snare', 0.18)
  const fill = bar === LOOP_BARS - 1 && loop % 2 === 1
  if (fill && s >= 13) street('snare', [0.3, 0.45, 0.6][s - 13]!)
  if (s === 14 && (bar === 3 || bar === 7)) street('openHat', 0.5)
  else if (s % 2 === 0) street('hat', 0.42)
  else street('hat', 0.2)

  // bass and keys
  for (const [at, iv, len] of BASS) if (at === s) street('bass', at === 0 ? 1 : 0.8, { notes: [chord.root + iv], len })
  const stabs = bar % 2 === 0 ? [[0, 6], [10, 4]] : [[2, 3], [6, 6]]
  for (const [at, len] of stabs) if (at === s) street('keys', 1, { notes: chord.keys, len })

  // the court layer
  if (court > 0.001) {
    const k = Math.min(1, court)
    const courtEv = (kind: MusicKind, gain: number, extra?: Partial<MusicEvent>) => out.push({ kind, layer: 'court', gain: gain * k, ...extra })
    if (s === 4 || s === 12) courtEv('clap', 0.55)
    courtEv('shaker', s % 2 === 0 ? 0.24 : 0.13)
    const top = [...chord.keys].sort((a, b) => b - a)
    for (const [at, i] of LEAD) if (at === s) courtEv('lead', 1, { notes: [top[i % top.length]! + 12], len: 2 })
  }
  return out
}

/** Time of `step` (s) from the music origin, with the swing. */
export const stepTime = (step: number) => (step + (step % 2 === 1 ? SWING : 0)) * STEP

/** Court rectangle (court.ts COURT, checked by music.test.ts); kept here so the main bundle does not load the world. */
export const COURT_AREA = { x0: -7.5, x1: 7.5, z0: -80, z1: -66 }
/** the court layer fades out over this distance from the court (m) */
const COURT_FADE = 20

/** 0..1: 1 on the court, fading to 0 at 20 m from it. */
export function courtWeight(x: number, z: number): number {
  const dx = Math.max(COURT_AREA.x0 - x, 0, x - COURT_AREA.x1)
  const dz = Math.max(COURT_AREA.z0 - z, 0, z - COURT_AREA.z1)
  const t = Math.min(1, Math.hypot(dx, dz) / COURT_FADE)
  return 1 - t * t * (3 - 2 * t)
}

/** Written by the game (Player) every frame; read by the engine. */
export const musicLink = { court: 0 }

export interface Cursor {
  /** audio time of step 0 */
  origin: number
  /** next step to schedule */
  step: number
}
/** a scheduled step is never this late (s): past it the scheduler skips ahead instead of catching up */
const STALL = 0.25

/** The steps to schedule now (each once), up to `lookahead` s ahead of `now`; skips what a stall missed. */
export function dueSteps(c: Cursor, now: number, lookahead: number): { step: number; time: number }[] {
  if (c.origin + stepTime(c.step) < now - STALL) c.step = Math.ceil((now - c.origin) / STEP) + 1
  const out: { step: number; time: number }[] = []
  while (c.origin + stepTime(c.step) <= now + lookahead) {
    const time = c.origin + stepTime(c.step)
    if (time >= now) out.push({ step: c.step, time })
    c.step++
  }
  return out
}

/** How loud the music plays in each part of the app (and not at all in a hidden tab). */
export function musicLevel(phase: Phase, hidden: boolean): number {
  if (hidden) return 0
  switch (phase) {
    case 'explore': return 1
    case 'minigame': return 0.7
    case 'overlay': return 0.5
    case 'paused': return 0.35
    default: return 0
  }
}

// ---------------------------------------------------------------- engine (Web Audio)

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12)

let noise: AudioBuffer | null = null
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noise.getChannelData(0)
  let seed = 7654321
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    d[i] = seed / 0x3fffffff - 1
  }
  return noise
}

/** attack then exponential fall to silence after `hold` + `decay` */
function envelope(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, hold: number, decay: number) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  g.gain.setValueAtTime(Math.max(0.0002, peak), t + attack + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay)
  g.connect(out)
  return g
}

function burst(ctx: BaseAudioContext, out: AudioNode, t: number, len: number, type: BiquadFilterType, freq: number, q = 0.7) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  src.connect(f).connect(out)
  src.start(t, (t * 7.31) % 0.8, len + 0.05)
}

function osc(ctx: BaseAudioContext, out: AudioNode, t: number, len: number, f0: number, f1: number, type: OscillatorType, detune = 0) {
  const o = ctx.createOscillator()
  o.type = type
  o.detune.value = detune
  o.frequency.setValueAtTime(f0, t)
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len)
  o.connect(out)
  o.start(t)
  o.stop(t + len + 0.05)
}

export interface Voices {
  drums: AudioNode
  bass: AudioNode
  keys: AudioNode
  lead: AudioNode
}

/** Builds the mix of one music output: drum, bass, keys and lead groups with their filters and echo. */
export function createVoices(ctx: BaseAudioContext, out: AudioNode): Voices {
  const drums = ctx.createGain()
  drums.gain.value = 0.9
  drums.connect(out)
  const bassLp = ctx.createBiquadFilter()
  bassLp.type = 'lowpass'
  bassLp.frequency.value = 520
  bassLp.connect(out)
  const keysLp = ctx.createBiquadFilter()
  keysLp.type = 'lowpass'
  keysLp.frequency.value = 1500
  keysLp.Q.value = 0.4
  keysLp.connect(out)
  // the court arpeggio, with a dotted-eighth echo
  const lead = ctx.createBiquadFilter()
  lead.type = 'lowpass'
  lead.frequency.value = 2400
  lead.connect(out)
  const echo = ctx.createDelay(1)
  echo.delayTime.value = STEP * 3
  const fb = ctx.createGain()
  fb.gain.value = 0.32
  const wet = ctx.createGain()
  wet.gain.value = 0.35
  lead.connect(echo)
  echo.connect(fb).connect(echo)
  echo.connect(wet).connect(out)
  return { drums, bass: bassLp, keys: keysLp, lead }
}

/** Plays one event at audio time `t`. */
export function playEvent(ctx: BaseAudioContext, v: Voices, e: MusicEvent, t: number) {
  const g = e.gain
  const len = (e.len ?? 1) * STEP
  switch (e.kind) {
    case 'kick':
      osc(ctx, envelope(ctx, v.drums, t, 0.95 * g, 0.003, 0.02, 0.28), t, 0.3, 140, 44, 'sine')
      break
    case 'snare':
      burst(ctx, envelope(ctx, v.drums, t, 0.42 * g, 0.002, 0.01, 0.15), t, 0.18, 'bandpass', 1900, 0.8)
      osc(ctx, envelope(ctx, v.drums, t, 0.22 * g, 0.002, 0, 0.08), t, 0.1, 200, 165, 'triangle')
      break
    case 'hat':
      burst(ctx, envelope(ctx, v.drums, t, 0.16 * g, 0.001, 0, 0.035), t, 0.05, 'highpass', 7200)
      break
    case 'openHat':
      burst(ctx, envelope(ctx, v.drums, t, 0.15 * g, 0.002, 0.03, 0.2), t, 0.25, 'highpass', 6800)
      break
    case 'clap':
      for (const [dt, d] of [[0, 0.03], [0.011, 0.03], [0.023, 0.14]] as const) {
        burst(ctx, envelope(ctx, v.drums, t + dt, 0.3 * g, 0.001, 0, d), t + dt, d + 0.02, 'bandpass', 1300, 1.1)
      }
      break
    case 'shaker':
      burst(ctx, envelope(ctx, v.drums, t, 0.1 * g, 0.012, 0, 0.045), t, 0.07, 'bandpass', 6200, 1.4)
      break
    case 'bass':
      for (const m of e.notes ?? []) {
        const out = envelope(ctx, v.bass, t, 0.5 * g, 0.008, Math.max(0, len - 0.09), 0.09)
        osc(ctx, out, t, len + 0.1, midiHz(m), midiHz(m), 'sine')
        osc(ctx, envelope(ctx, v.bass, t, 0.12 * g, 0.008, Math.max(0, len - 0.09), 0.09), t, len + 0.1, midiHz(m), midiHz(m), 'triangle')
      }
      break
    case 'keys':
      for (const m of e.notes ?? []) {
        const out = envelope(ctx, v.keys, t, 0.055 * g, 0.012, Math.max(0, len - 0.25), 0.35)
        osc(ctx, out, t, len + 0.4, midiHz(m), midiHz(m), 'triangle', -6)
        osc(ctx, out, t, len + 0.4, midiHz(m), midiHz(m), 'sine', 5)
      }
      break
    case 'lead':
      for (const m of e.notes ?? []) {
        osc(ctx, envelope(ctx, v.lead, t, 0.05 * g, 0.004, 0.03, 0.2), t, 0.3, midiHz(m), midiHz(m), 'square')
      }
      break
  }
}

export interface MusicSources {
  /** 0..1 loudness for the current app state */
  level: () => number
  /** 0..1 nearness to the court */
  court: () => number
}

/**
 * Starts the groove on an audio context (created after a user gesture: getBus). Returns `stop`. The level
 * glides (0.4 s) when the app changes state; at level 0 nothing is scheduled and the loop restarts on the
 * next bar once it plays again.
 */
export function startMusic(ctx: AudioContext, out: AudioNode, src: MusicSources): { stop: () => void } {
  const level = ctx.createGain()
  level.gain.value = 0
  level.connect(out)
  const voices = createVoices(ctx, level)
  let cursor: Cursor | null = null
  let court = 0
  let last = 0
  const tick = () => {
    const now = ctx.currentTime
    const target = src.level()
    level.gain.setTargetAtTime(target, now, 0.4)
    // the court layer follows the walk smoothly (rate 1.5/s)
    court += (src.court() - court) * (1 - Math.exp(-1.5 * Math.max(0, now - last)))
    last = now
    if (target <= 0) {
      cursor = null
      return
    }
    cursor ??= { origin: now + 0.05, step: 0 }
    for (const { step, time } of dueSteps(cursor, now, 0.12)) {
      for (const e of eventsAt(step, court)) playEvent(ctx, voices, e, time)
    }
  }
  const id = window.setInterval(tick, 25)
  tick()
  return {
    stop: () => {
      window.clearInterval(id)
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.1)
      window.setTimeout(() => level.disconnect(), 600)
    },
  }
}
