import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { colors } from '../../design/tokens'
import { toon } from '../render/toon'
import { landmarks, zones } from './layout'

const ACCENTS = [colors.red, colors.yellow, colors.cyan, colors.cream]

/** Greybox level for Phase 1: ground, plaza, 8 landmark totems and a few walls. Replaced in Phase 3. */
export function TestLevel() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[60, 0.5, 60]} position={[0, -0.5, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={toon('#3d3540')}>
          <planeGeometry args={[120, 120]} />
        </mesh>
      </RigidBody>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow material={toon('#5a4e55')}>
        <circleGeometry args={[15, 48]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={toon(colors.red)}>
        <ringGeometry args={[3.2, 3.6, 48]} />
      </mesh>

      {landmarks.map((l, i) => {
        const accent = ACCENTS[i % ACCENTS.length] ?? colors.red
        return (
          <RigidBody key={l.id} type="fixed" colliders="cuboid" position={[l.x, 0, l.z]} rotation={[0, l.yaw, 0]}>
            <mesh position={[0, 1.6, 0]} castShadow receiveShadow material={toon(colors.ink)}>
              <boxGeometry args={[1.4, 3.2, 1.4]} />
            </mesh>
            <mesh position={[0, 2.9, 0.71]} material={toon(accent, accent)}>
              <boxGeometry args={[1.2, 0.35, 0.02]} />
            </mesh>
          </RigidBody>
        )
      })}

      {zones.map((z) => (
        <mesh key={z.id} rotation={[-Math.PI / 2, 0, 0]} position={[z.x, 0.03, z.z]} material={toon(colors.yellow)}>
          <ringGeometry args={[0.55, 0.7, 32]} />
        </mesh>
      ))}

      {/* walls to exercise camera collision */}
      {[[-22, 0, -6, 2, 6, 14], [22, 0, 6, 2, 6, 14], [0, 0, -24, 18, 8, 2]].map(([x, y, z, w, h, d], i) => (
        <RigidBody key={i} type="fixed" colliders="cuboid" position={[x ?? 0, (y ?? 0) + (h ?? 1) / 2, z ?? 0]}>
          <mesh castShadow receiveShadow material={toon('#4a3f52')}>
            <boxGeometry args={[w ?? 1, h ?? 1, d ?? 1]} />
          </mesh>
        </RigidBody>
      ))}
    </group>
  )
}
