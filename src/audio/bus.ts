import { useSettings } from '../store/useSettings'

/**
 * Minimal audio bus (Phase 5): one AudioContext, master gain (mute) → destination, and an SFX
 * group under it. Created lazily on the first sound, i.e. after a user gesture, so browsers
 * allow it to start. The settings store drives both gains (mute, master and effects volumes).
 */
export interface Bus {
  ctx: AudioContext
  master: GainNode
  sfx: GainNode
  /** music group: the procedural street groove (music.ts) */
  music: GainNode
}

let bus: Bus | null = null

/** SFX group level at full volume (headroom under the master). */
const SFX_LEVEL = 0.8
/** Music group level at full volume: a bed under the effects, never over them. */
const MUSIC_LEVEL = 0.3

/** Gains of the bus for the current settings: mute and the two volume sliders. */
export function busGains(s: { muted: boolean; masterVolume: number; sfxVolume: number; musicVolume: number }): { master: number; sfx: number; music: number } {
  const r = (v: number) => Math.round(v * 1000) / 1000
  return { master: s.muted ? 0 : s.masterVolume, sfx: r(SFX_LEVEL * s.sfxVolume), music: r(MUSIC_LEVEL * s.musicVolume) }
}

export function getBus(): Bus | null {
  if (bus) {
    if (bus.ctx.state === 'suspended') void bus.ctx.resume().catch(() => {})
    return bus
  }
  const Ctx = typeof window === 'undefined'
    ? undefined
    : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  try {
    const ctx = new Ctx()
    const master = ctx.createGain()
    const g = busGains(useSettings.getState())
    master.gain.value = g.master
    master.connect(ctx.destination)
    const sfx = ctx.createGain()
    sfx.gain.value = g.sfx
    sfx.connect(master)
    const music = ctx.createGain()
    music.gain.value = g.music
    music.connect(master)
    bus = { ctx, master, sfx, music }
    useSettings.subscribe((s) => {
      if (!bus) return
      const next = busGains(s)
      bus.master.gain.setTargetAtTime(next.master, bus.ctx.currentTime, 0.03)
      bus.sfx.gain.setTargetAtTime(next.sfx, bus.ctx.currentTime, 0.03)
      bus.music.gain.setTargetAtTime(next.music, bus.ctx.currentTime, 0.03)
    })
    return bus
  } catch {
    return null
  }
}

export const isMuted = () => useSettings.getState().muted
