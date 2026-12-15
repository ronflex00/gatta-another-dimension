import { Canvas, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { Suspense, useEffect } from 'react'
import { preloadAvatar } from './avatar/GltfAvatar'
import { CameraRig } from './camera/CameraRig'
import { orbit } from './camera/orbit'
import { useMouseLook } from './camera/useMouseLook'
import { Player } from './player/Player'
import { playerState } from './player/playerState'
import { Atmosphere } from './world/Atmosphere'
import { City } from './world/City'
import { zones } from './world/district'

// Start streaming the avatar as soon as the 3D chunk arrives (the intro is still on screen).
preloadAvatar()

/** `?debug` exposes runtime state for Playwright checks and console inspection. */
function DebugHandle() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('debug')) return
    Object.assign(window, { __gatta: { renderer: gl, scene, camera, playerState, orbit, zones } })
  }, [gl, scene, camera])
  return null
}

function Scene() {
  useMouseLook()
  return (
    <>
      <Atmosphere />
      <Suspense fallback={null}>
        <Physics timeStep={1 / 60} interpolate updatePriority={-50}>
          <City />
          <Player zones={zones} />
          <CameraRig />
        </Physics>
      </Suspense>
      <DebugHandle />
    </>
  )
}

export default function Game() {
  return (
    <>
    <Canvas
      shadows
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 55, near: 0.1, far: 160, position: [0, 3, 10] }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <Scene />
    </Canvas>
    {/* cheap vignette: CSS over the canvas instead of a post-processing pass */}
    <div aria-hidden className="pointer-events-none fixed inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(17,17,22,0.55) 100%)' }} />
    </>
  )
}
