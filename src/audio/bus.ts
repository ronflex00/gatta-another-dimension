import { useSettings } from '../store/useSettings'

/**
 * Minimal audio bus (Phase 5): one AudioContext, master gain (mute) → destination, and an SFX
 * group under it. Created lazily on the first sound, i.e. after a user gesture, so browsers
 * allow it to start. Mute (settings store) ramps the master gain to 0.
 */
export interface Bus {
  ctx: AudioContext
  master: GainNode
  sfx: GainNode
}

let bus: Bus | null = null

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
    master.gain.value = useSettings.getState().muted ? 0 : 1
    master.connect(ctx.destination)
    const sfx = ctx.createGain()
    sfx.gain.value = 0.8
    sfx.connect(master)
    bus = { ctx, master, sfx }
    useSettings.subscribe((s) => {
      bus?.master.gain.setTargetAtTime(s.muted ? 0 : 1, bus.ctx.currentTime, 0.03)
    })
    return bus
  } catch {
    return null
  }
}

export const isMuted = () => useSettings.getState().muted
