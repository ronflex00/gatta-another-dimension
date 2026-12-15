import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { shotCamera, shotRuntime } from '../minigame/runtime'
import { dampFactor } from '../player/movement'
import { playerState } from '../player/playerState'
import { PITCH_MAX, PITCH_MIN, clamp, followFactor, orbit, orbitOffset, resolveCameraDistance } from './orbit'

const HEAD = 1.45
/** How fast the camera eases into / out of the shooting view (1/s). */
const SHOT_EASE = 4.5
/** Screen shake: max offset (m) at full trauma, and its noise speed. */
const SHAKE = 0.14

/** Third-person orbit camera with spring-arm wall collision, plus the 5 SHOTS shooting view. Runs after the physics sync. */
export function CameraRig() {
  const camera = useThree((s) => s.camera)
  const { world, rapier } = useRapier()
  const look = useRef(new Vector3(playerState.position.x, HEAD, playerState.position.z))
  const distance = useRef(orbit.distance)
  const tmp = useRef(new Vector3())
  const shot = useRef({ was: false, pos: new Vector3(), look: new Vector3() })

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const s = shot.current
    if (shotCamera.active) {
      // shooting view: ease from wherever the camera is to the spot's view, then hold
      if (!s.was) {
        s.pos.copy(camera.position)
        s.look.copy(look.current)
        s.was = true
      }
      const k = dampFactor(SHOT_EASE, dt)
      s.pos.lerp(shotCamera.pos, k)
      s.look.lerp(shotCamera.look, k)
      camera.position.copy(s.pos)
      const t = shotRuntime.trauma ** 2 * SHAKE
      if (t > 0) {
        const e = clock.elapsedTime * 31
        camera.position.x += t * Math.sin(e * 1.3)
        camera.position.y += t * Math.sin(e * 1.7 + 1)
        camera.position.z += t * Math.sin(e * 1.1 + 2)
      }
      camera.lookAt(s.look)
      return
    }
    if (s.was) {
      // back to the orbit: continue from the current view so the cut is smooth
      s.was = false
      look.current.copy(s.look)
      const off = tmp.current.copy(camera.position).sub(look.current)
      const d = off.length()
      orbit.yaw = Math.atan2(off.x, off.z)
      orbit.pitch = clamp(Math.asin(off.y / Math.max(d, 1e-3)), PITCH_MIN, PITCH_MAX)
      distance.current = d
    }
    const target = tmp.current.set(playerState.position.x, playerState.position.y + HEAD, playerState.position.z)
    look.current.lerp(target, followFactor(look.current.distanceTo(target), dt))

    const [ox, oy, oz] = orbitOffset(orbit.yaw, orbit.pitch, 1)
    const ray = new rapier.Ray({ x: look.current.x, y: look.current.y, z: look.current.z }, { x: ox, y: oy, z: oz })
    const hit = world.castRay(ray, orbit.distance, true, undefined, undefined, undefined, playerState.body ?? undefined)
    distance.current = resolveCameraDistance(orbit.distance, hit ? hit.timeOfImpact : null, distance.current, dt)

    camera.position.set(
      look.current.x + ox * distance.current,
      look.current.y + oy * distance.current,
      look.current.z + oz * distance.current,
    )
    camera.lookAt(look.current)
  })
  return null
}
