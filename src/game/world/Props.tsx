import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo } from 'react'
import {
  AdditiveBlending, CanvasTexture, Color, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3,
  type BufferGeometry,
} from 'three'
import type { Layer } from './buildingKit'
import { FLOOD_POOLS } from './courtLot'
import { cityMaterials } from './materials'
import { mergeParts } from './mergeParts'
import { PROP_KINDS, PROP_SIZE, cableParts, cables, propParts, props, type Prop, type PropKind } from './props'

const UP = new Vector3(0, 1, 0)

function matrixOf(p: Prop) {
  return new Matrix4().compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromAxisAngle(UP, p.rotY), new Vector3(1, 1, 1))
}

/** Soft warm disc under each street lamp (baked-looking light, no real light source). */
function lightPoolTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.45, 'rgba(255,255,255,0.45)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

/** Street furniture: one InstancedMesh per prop kind and layer, merged cables, lamp light pools, colliders. */
export function Props() {
  const { batches, cableGeos, pools } = useMemo(() => {
    const batches: { key: string; mesh: InstancedMesh; layer: Layer }[] = []
    for (const kind of PROP_KINDS) {
      const list = props.filter((p) => p.kind === kind)
      if (!list.length) continue
      for (const [layer, geo] of mergeParts(propParts(kind))) {
        const mesh = new InstancedMesh(geo, cityMaterials[layer], list.length)
        mesh.name = `props-${kind}-${layer}`
        list.forEach((p, i) => mesh.setMatrixAt(i, matrixOf(p)))
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
        mesh.castShadow = layer === 'solid'
        mesh.receiveShadow = layer === 'solid'
        batches.push({ key: `${kind}-${layer}`, mesh, layer })
      }
    }
    const cableGeos = mergeParts(cables.flatMap((c) => cableParts(c)))

    // light pools: under each lamp head (arm along local +x, 1.2 m), then the court floodlights
    const spots = [
      ...props.filter((p) => p.kind === 'lamp').map((p) => ({ x: p.x + 1.2 * Math.cos(p.rotY), z: p.z - 1.2 * Math.sin(p.rotY), size: 4.4, flood: false })),
      ...FLOOD_POOLS.map((f) => ({ ...f, flood: true })),
    ]
    const poolGeo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const poolMat = new MeshBasicMaterial({
      map: lightPoolTexture(), transparent: true, opacity: 0.32,
      blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    })
    const pools = new InstancedMesh(poolGeo, poolMat, spots.length)
    pools.name = 'props-light-pools'
    const warm = new Color('#ffb46b')
    const cool = new Color('#d6e4ff').multiplyScalar(0.8)
    spots.forEach((s, i) => {
      pools.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, 0.13, s.z), new Quaternion(), new Vector3(s.size, 1, s.size)))
      pools.setColorAt(i, s.flood ? cool : warm)
    })
    pools.instanceColor!.needsUpdate = true
    pools.instanceMatrix.needsUpdate = true
    pools.computeBoundingSphere()
    pools.renderOrder = 1
    return { batches, cableGeos, pools }
  }, [])

  useEffect(() => () => {
    for (const b of batches) b.mesh.geometry.dispose()
    for (const g of cableGeos.values()) g.dispose()
    pools.geometry.dispose()
    const m = pools.material as MeshBasicMaterial
    m.map?.dispose()
    m.dispose()
  }, [batches, cableGeos, pools])

  return (
    <group name="Props">
      {batches.map((b) => <primitive key={b.key} object={b.mesh} />)}
      {[...cableGeos].map(([layer, g]: [Layer, BufferGeometry]) => (
        <mesh key={layer} name={`cables-${layer}`} geometry={g} material={cityMaterials[layer]} castShadow={false} />
      ))}
      <primitive object={pools} />

      <RigidBody type="fixed" colliders={false}>
        {props.map((p, i) => {
          const [w, h, d] = PROP_SIZE[p.kind as PropKind]
          return <CuboidCollider key={i} args={[w / 2, h / 2, d / 2]} position={[p.x, p.y + h / 2, p.z]} rotation={[0, p.rotY, 0]} />
        })}
      </RigidBody>
    </group>
  )
}
