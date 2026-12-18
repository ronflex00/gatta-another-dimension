import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { FLOOR_TOP, HOOP } from '../world/court'
import { SPOTS, shotCameraFor } from './shot'

/** Game.tsx's camera: 55° vertical field of view. */
const FOV = 55

/** Normalised screen position (-1..1) of a world point seen by the shooting camera of a spot. */
function onScreen(spot: (typeof SPOTS)[number], aspect: number, p: Vector3) {
  const cam = new PerspectiveCamera(FOV, aspect, 0.1, 160)
  const pos = new Vector3(), look = new Vector3()
  shotCameraFor(spot, pos, look)
  cam.position.copy(pos)
  cam.lookAt(look)
  cam.updateMatrixWorld(true)
  return p.clone().project(cam)
}

describe('shooting camera', () => {
  for (const aspect of [16 / 9, 4 / 3]) {
    it(`shows the whole shooter, feet to raised ball, and the rim, on every spot (${aspect.toFixed(2)})`, () => {
      for (const s of SPOTS) {
        // the shooter's feet, the ball held high at the release (≈2.4 m up), the rim and the top of the board
        const points = {
          feet: new Vector3(s.x, FLOOR_TOP, s.z),
          ball: new Vector3(s.x, FLOOR_TOP + 2.4, s.z),
          rim: new Vector3(HOOP.x, HOOP.rimY, HOOP.z),
          board: new Vector3(HOOP.x, HOOP.board.bottom + HOOP.board.h, HOOP.board.z),
        }
        for (const [name, p] of Object.entries(points)) {
          const q = onScreen(s, aspect, p)
          expect(Math.abs(q.x), `${s.id} ${name} x`).toBeLessThan(0.9)
          expect(Math.abs(q.y), `${s.id} ${name} y`).toBeLessThan(0.9) // a margin above and below
          expect(q.z, `${s.id} ${name} in front`).toBeLessThan(1)
        }
      }
    })
  }

  it('keeps the shooter big enough to read: at least a third of the screen height', () => {
    for (const s of SPOTS) {
      const feet = onScreen(s, 16 / 9, new Vector3(s.x, FLOOR_TOP, s.z))
      const head = onScreen(s, 16 / 9, new Vector3(s.x, FLOOR_TOP + 1.8, s.z))
      expect((head.y - feet.y) / 2, s.id).toBeGreaterThan(1 / 3)
    }
  })
})
