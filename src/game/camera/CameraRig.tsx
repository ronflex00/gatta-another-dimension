import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { playerState } from '../player/playerState'
import { followFactor, orbit, orbitOffset, resolveCameraDistance } from './orbit'

const HEAD = 1.45

/** Third-person orbit camera with spring-arm wall collision. Runs after the physics sync. */
export function CameraRig() {
  const camera = useThree((s) => s.camera)
  const { world, rapier } = useRapier()
  const look = useRef(new Vector3(playerState.position.x, HEAD, playerState.position.z))
  const distance = useRef(orbit.distance)
  const tmp = useRef(new Vector3())

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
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
