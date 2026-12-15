import { Canvas, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { Suspense, useEffect } from 'react'
import { preloadAvatar } from './avatar/GltfAvatar'
import { CameraRig } from './camera/CameraRig'
import { orbit } from './camera/orbit'
import { useMouseLook } from './camera/useMouseLook'
import { Player } from './player/Player'
import { playerState } from './player/playerState'
import { TestLevel } from './world/TestLevel'
import { zones } from './world/layout'

// Start streaming the avatar as soon as the 3D chunk arrives (the intro is still on screen).
preloadAvatar()

/** `?debug` exposes runtime state for Playwright checks and console inspection. */
function DebugHandle() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('debug')) return
    Object.assign(window, { __gatta: { renderer: gl, scene, camera, playerState, orbit } })
  }, [gl, scene, camera])
  return null
}

function Scene() {
  useMouseLook()
  return (
    <>
      <color attach="background" args={['#33263a']} />
      <fog attach="fog" args={['#33263a', 28, 75]} />
      <hemisphereLight args={['#ffd9b0', '#2e2333', 1.3]} />
      <directionalLight
        position={[14, 20, 9]}
        intensity={2.6}
        color="#ffe2bd"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <Suspense fallback={null}>
        <Physics timeStep={1 / 60} interpolate updatePriority={-50}>
          <TestLevel />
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
    <Canvas
      shadows
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 55, near: 0.1, far: 160, position: [0, 3, 10] }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <Scene />
    </Canvas>
  )
}
