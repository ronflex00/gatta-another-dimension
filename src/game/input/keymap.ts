/**
 * Named actions; bindings are data. Bindings use KeyboardEvent.code (physical key position),
 * so ZQSD on AZERTY sends the same codes as WASD on QWERTY. Arrows are bound too.
 */
export type MoveAction = 'forward' | 'back' | 'left' | 'right' | 'run'

export const MOVE_BINDINGS: Readonly<Record<string, MoveAction>> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'run',
  ShiftRight: 'run',
}

export const INTERACT_CODE = 'KeyE'
export const PAUSE_CODE = 'Escape'

export interface MoveIntent {
  /** +1 forward, -1 back. */
  forward: number
  /** +1 right, -1 left. */
  right: number
  run: boolean
}

export function intentFromCodes(pressed: ReadonlySet<string>): MoveIntent {
  const active = new Set<MoveAction>()
  for (const code of pressed) {
    const action = MOVE_BINDINGS[code]
    if (action) active.add(action)
  }
  const axis = (pos: MoveAction, neg: MoveAction) => (active.has(pos) ? 1 : 0) - (active.has(neg) ? 1 : 0)
  return { forward: axis('forward', 'back'), right: axis('right', 'left'), run: active.has('run') }
}

/** Held keys, read by the fixed physics step (no React re-render per key). */
export const pressedKeys = new Set<string>()
