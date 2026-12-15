import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BackSide, Color, ShaderMaterial, Vector3, type DirectionalLight, type Object3D } from 'three'
import { useSettings } from '../../store/useSettings'
import { playerState } from '../player/playerState'
import { QUALITY } from '../render/quality'

/** Dusk palette ("crépuscule urbain"): violet zenith, peach horizon, warm low sun. */
export const DUSK = {
  zenith: '#20183f',
  mid: '#6c3f7d',
  horizon: '#f2a06e',
  fog: '#9b5f78',
  sun: '#ffb27a',
  sky: '#8f7fd6',
  ground: '#5b3b44',
  /** Direction toward the sun: low in the west-south-west, so streets get raking light. */
  sunDir: new Vector3(-0.78, 0.58, 0.42).normalize(),
} as const

const SHADOW_HALF = 30

/** Sun whose bounded shadow frustum follows the player (one shadow map for the whole district). */
function Sun() {
  const light = useRef<DirectionalLight>(null)
  const target = useRef<Object3D>(null)
  const quality = useSettings((st) => st.quality())
  useEffect(() => {
    if (light.current && target.current) light.current.target = target.current
  }, [])
  // Low quality: a smaller shadow map (the old one is dropped, three re-creates it at the new size).
  useEffect(() => {
    const l = light.current
    if (!l) return
    const size = QUALITY[quality].shadowMap
    if (l.shadow.mapSize.x === size) return
    l.shadow.mapSize.set(size, size)
    l.shadow.map?.dispose()
    l.shadow.map = null
  }, [quality])
  useFrame(() => {
    const l = light.current
    const t = target.current
    if (!l || !t) return
    // snap to whole texels so the shadow edges do not shimmer while walking
    const texel = (SHADOW_HALF * 2) / l.shadow.mapSize.x
    const px = Math.round(playerState.position.x / texel) * texel
    const pz = Math.round(playerState.position.z / texel) * texel
    t.position.set(px, 0, pz)
    l.position.set(px + DUSK.sunDir.x * 60, DUSK.sunDir.y * 60, pz + DUSK.sunDir.z * 60)
  })
  return (
    <>
      <directionalLight
        ref={light}
        intensity={2.4}
        color={DUSK.sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-SHADOW_HALF}
        shadow-camera-right={SHADOW_HALF}
        shadow-camera-top={SHADOW_HALF}
        shadow-camera-bottom={-SHADOW_HALF}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <object3D ref={target} />
    </>
  )
}

/** Gradient sky dome with a soft sun glow (unlit, ignores fog, drawn behind everything). */
function Sky() {
  const material = useMemo(() => new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: { value: new Color(DUSK.zenith) },
      mid: { value: new Color(DUSK.mid) },
      horizon: { value: new Color(DUSK.horizon) },
      sunDir: { value: DUSK.sunDir.clone() },
      sunColor: { value: new Color('#ffd7a0') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_Position.z = gl_Position.w; // on the far plane
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 zenith; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, h));
        c = mix(c, zenith, smoothstep(0.25, 0.85, h));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 600.0) * 1.2 + pow(s, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }), [])
  const ref = useRef<Object3D>(null)
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return (
    <mesh ref={ref} material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[400, 32, 16]} />
    </mesh>
  )
}

export function Atmosphere() {
  return (
    <>
      <fog attach="fog" args={[DUSK.fog, 32, 120]} />
      <hemisphereLight args={[DUSK.sky, DUSK.ground, 2.3]} />
      <Sun />
      <Sky />
    </>
  )
}
