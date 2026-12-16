import gsap from 'gsap'

export type Channel = 'nav' | 'screen' | 'enter' | 'cards' | 'pose'

/**
 * Central transition manager for the menus: at most one live GSAP timeline per channel.
 * Starting a new one kills the previous (the new tweens start from wherever the elements are,
 * so a fast key press retargets instead of queueing), or finishes it first when its end state
 * matters (a screen swap). Nothing ever waits for an animation: the UI follows the input.
 */
export class TransitionManager {
  private timelines = new Map<Channel, gsap.core.Timeline>()

  run(channel: Channel, build: (tl: gsap.core.Timeline) => unknown, opts: { finishPrevious?: boolean } = {}): gsap.core.Timeline {
    const prev = this.timelines.get(channel)
    if (prev) {
      this.timelines.delete(channel)
      if (opts.finishPrevious) prev.progress(1)
      prev.kill()
    }
    const tl = gsap.timeline({
      onComplete: () => {
        if (this.timelines.get(channel) === tl) this.timelines.delete(channel)
      },
    })
    this.timelines.set(channel, tl)
    build(tl)
    return tl
  }

  live(channel: Channel): gsap.core.Timeline | undefined {
    return this.timelines.get(channel)
  }

  killAll(): void {
    for (const tl of this.timelines.values()) tl.kill()
    this.timelines.clear()
  }
}
