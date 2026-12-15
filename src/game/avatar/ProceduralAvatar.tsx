import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { BackSide, MeshBasicMaterial, type Group } from 'three'
import { colors } from '../../design/tokens'
import { toon } from '../render/toon'
import { playerState } from '../player/playerState'
import { RUN_SPEED } from '../player/movement'

/**
 * Placeholder avatar built from primitives (≈1.75 m, origin at the feet, faces +Z).
 * Stays as the permanent fallback when the GLB avatar fails to load.
 */
const outline = new MeshBasicMaterial({ color: colors.ink, side: BackSide })
const SKIN = '#6b3f26'
const HAIR = '#16100c'
const CARGO = '#2b2b33'

function Part({ geo, color, position, scale = 1, rotation }: {
  geo: 'capsule' | 'sphere' | 'box'
  color: string
  position: [number, number, number]
  scale?: number | [number, number, number]
  rotation?: [number, number, number]
}) {
  const g =
    geo === 'capsule' ? <capsuleGeometry args={[0.5, 1, 4, 10]} /> :
    geo === 'sphere' ? <sphereGeometry args={[0.5, 16, 12]} /> :
    <boxGeometry args={[1, 1, 1]} />
  const s: [number, number, number] = typeof scale === 'number' ? [scale, scale, scale] : scale
  return (
    <group position={position} rotation={rotation}>
      <mesh scale={s} material={toon(color)} castShadow>{g}</mesh>
      <mesh scale={[s[0] * 1.08 + 0.012, s[1] * 1.04 + 0.012, s[2] * 1.08 + 0.012]} material={outline}>{g}</mesh>
    </group>
  )
}

export function ProceduralAvatar() {
  const legL = useRef<Group>(null)
  const legR = useRef<Group>(null)
  const armL = useRef<Group>(null)
  const armR = useRef<Group>(null)
  const body = useRef<Group>(null)
  const phase = useRef(0)

  useFrame((_, dt) => {
    const s = Math.min(playerState.speed / RUN_SPEED, 1)
    phase.current += dt * (4 + playerState.speed * 1.6)
    const swing = Math.sin(phase.current) * 0.9 * s
    if (legL.current) legL.current.rotation.x = swing
    if (legR.current) legR.current.rotation.x = -swing
    if (armL.current) armL.current.rotation.x = -swing * 0.8
    if (armR.current) armR.current.rotation.x = swing * 0.8
    if (body.current) {
      body.current.position.y = Math.abs(Math.sin(phase.current)) * 0.05 * s + Math.sin(phase.current * 0.25) * 0.008
      body.current.rotation.x = s * 0.12
    }
  })

  return (
    <group ref={body} name="ProceduralAvatar">
      {/* legs: pivot at the hips */}
      <group ref={legL} position={[-0.11, 0.86, 0]}>
        <Part geo="capsule" color={CARGO} position={[0, -0.42, 0]} scale={[0.15, 0.48, 0.15]} />
        <Part geo="box" color={colors.cream} position={[0, -0.82, 0.05]} scale={[0.13, 0.09, 0.27]} />
      </group>
      <group ref={legR} position={[0.11, 0.86, 0]}>
        <Part geo="capsule" color={CARGO} position={[0, -0.42, 0]} scale={[0.15, 0.48, 0.15]} />
        <Part geo="box" color={colors.red} position={[0, -0.82, 0.05]} scale={[0.13, 0.09, 0.27]} />
      </group>
      {/* hoodie torso */}
      <Part geo="capsule" color={colors.red} position={[0, 1.18, 0]} scale={[0.4, 0.34, 0.26]} />
      {/* arms: pivot at the shoulders */}
      <group ref={armL} position={[-0.27, 1.38, 0]}>
        <Part geo="capsule" color={colors.red} position={[0, -0.26, 0]} scale={[0.11, 0.38, 0.11]} />
        <Part geo="sphere" color={SKIN} position={[0, -0.56, 0]} scale={0.1} />
      </group>
      <group ref={armR} position={[0.27, 1.38, 0]}>
        <Part geo="capsule" color={colors.red} position={[0, -0.26, 0]} scale={[0.11, 0.38, 0.11]} />
        <Part geo="sphere" color={SKIN} position={[0, -0.56, 0]} scale={0.1} />
      </group>
      {/* head, ~1/7 of the height */}
      <Part geo="sphere" color={SKIN} position={[0, 1.6, 0]} scale={[0.22, 0.25, 0.23]} />
      {/* short natural afro */}
      <Part geo="sphere" color={HAIR} position={[0, 1.67, -0.015]} scale={[0.25, 0.21, 0.25]} />
      {/* eyes on the +Z face */}
      <mesh position={[-0.05, 1.61, 0.105]} material={outline}><sphereGeometry args={[0.018, 8, 6]} /></mesh>
      <mesh position={[0.05, 1.61, 0.105]} material={outline}><sphereGeometry args={[0.018, 8, 6]} /></mesh>
    </group>
  )
}
