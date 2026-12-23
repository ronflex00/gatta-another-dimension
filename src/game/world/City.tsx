import { CuboidCollider, RigidBody, useRapier } from '@react-three/rapier'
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
import { groundParts, physicsGround } from './ground'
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

/**
 * The ground: a plane at y = 0. @react-three/rapier has no component for it, so it is made in the world
 * directly. A plane is exact for every cast, where Rapier answered the 240 m ground box within 3 cm.
 */
function GroundPlane() {
  const { world, rapier } = useRapier()
  useEffect(() => {
    const c = world.createCollider(new rapier.ColliderDesc(new rapier.HalfSpace({ x: 0, y: 1, z: 0 })))
    // <Physics> frees its world before its children clean up: only remove what the world still holds
    return () => {
      if (world.getCollider(c.handle)) world.removeCollider(c, false)
    }
  }, [world, rapier])
  return null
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
  const walking = useMemo(() => physicsGround(walkables), [])

  return (
    <group name="City">
      <Layers geos={city} cast />
      <Layers geos={ground} cast={false} />
      <Decals />
      <Props />
      <Life />
      <Personal />
      <Court />

      {walking.plane && <GroundPlane />}
      <RigidBody type="fixed" colliders={false}>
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
        {walking.boxes.map((b, i) => (
          <CuboidCollider key={`walk-${i}`} args={[(b.rect.x1 - b.rect.x0) / 2, (b.top - b.bottom) / 2, (b.rect.z1 - b.rect.z0) / 2]}
            position={[(b.rect.x0 + b.rect.x1) / 2, (b.top + b.bottom) / 2, (b.rect.z0 + b.rect.z1) / 2]} />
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
