import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo } from 'react'
import type { BufferGeometry } from 'three'
import { colors } from '../../design/tokens'
import { toon } from '../render/toon'
import { buildingParts, publicSpans, type Layer } from './buildingKit'
import { courtBlockers, courtParts } from './court'
import { Court } from './Court'
import { courtLotBlockers, courtLotParts } from './courtLot'
import { Decals } from './Decals'
import { groundSurfaceAt } from './surface'
import { playerState } from '../player/playerState'
import { buildings, walkables, zones } from './district'
import { groundParts, sidewalkSteps } from './ground'
import { cityMaterials } from './materials'
import { mergeParts } from './mergeParts'
import { Props } from './Props'
import { Life } from './Life'
import { fixtures, personalParts } from './personal'
import { Personal } from './Personal'

function Layers({ geos, cast }: { geos: Map<Layer, BufferGeometry>; cast: boolean }) {
  return (
    <>
      {[...geos].map(([layer, g]) => (
        <mesh key={layer} geometry={g} material={cityMaterials[layer]} castShadow={cast && layer === 'solid'} receiveShadow={layer === 'solid' || layer === 'puddle'} />
      ))}
    </>
  )
}

/** The "Urban Rebellion" district: merged static buildings and ground, plus their colliders. */
export function City() {
  useEffect(() => {
    playerState.surfaceAt = groundSurfaceAt
    return () => { playerState.surfaceAt = () => -Infinity }
  }, [])
  const { city, ground } = useMemo(() => ({
    city: mergeParts([...buildings.flatMap((b) => buildingParts(b, publicSpans(b, walkables))), ...courtLotParts(), ...courtParts(), ...personalParts()]),
    ground: mergeParts(groundParts(walkables)),
  }), [])
  const steps = useMemo(() => sidewalkSteps(walkables), [])

  return (
    <group name="City">
      <Layers geos={city} cast />
      <Layers geos={ground} cast={false} />
      <Decals />
      <Props />
      <Life />
      <Personal />
      <Court />

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[120, 0.5, 120]} position={[0, -0.5, -30]} />
        {buildings.map((b) => {
          const r = b.rect
          return (
            <CuboidCollider key={b.id} args={[(r.x1 - r.x0) / 2, b.height / 2, (r.z1 - r.z0) / 2]}
              position={[(r.x0 + r.x1) / 2, b.height / 2, (r.z0 + r.z1) / 2]} />
          )
        })}
        {courtLotBlockers().map((r, i) => (
          <CuboidCollider key={`lot-${i}`} args={[(r.x1 - r.x0) / 2, 1.5, (r.z1 - r.z0) / 2]} position={[(r.x0 + r.x1) / 2, 1.5, (r.z0 + r.z1) / 2]} />
        ))}
        {courtBlockers().map((r, i) => (
          <CuboidCollider key={`court-${i}`} args={[(r.x1 - r.x0) / 2, 1, (r.z1 - r.z0) / 2]} position={[(r.x0 + r.x1) / 2, 1, (r.z0 + r.z1) / 2]} />
        ))}
        {fixtures.flatMap((f) => f.colliders.map((c, i) => (
          <CuboidCollider key={`${f.id}-${i}`} args={[(c.rect.x1 - c.rect.x0) / 2, c.height / 2, (c.rect.z1 - c.rect.z0) / 2]}
            position={[(c.rect.x0 + c.rect.x1) / 2, c.height / 2, (c.rect.z0 + c.rect.z1) / 2]} />
        )))}
        {steps.map((s, i) => (
          <CuboidCollider key={i} args={[(s.rect.x1 - s.rect.x0) / 2, s.height / 2, (s.rect.z1 - s.rect.z0) / 2]}
            position={[(s.rect.x0 + s.rect.x1) / 2, s.height / 2, (s.rect.z0 + s.rect.z1) / 2]} />
        ))}
      </RigidBody>

      {zones.map((z) => (
        <mesh key={z.key ?? z.id} rotation={[-Math.PI / 2, 0, 0]} position={[z.x, 0.05, z.z]} material={toon(colors.yellow, colors.yellow)}>
          <ringGeometry args={[0.55, 0.7, 32]} />
        </mesh>
      ))}
    </group>
  )
}
