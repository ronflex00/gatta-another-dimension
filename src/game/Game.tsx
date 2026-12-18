import { Raycaster } from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { Suspense, useEffect, useRef } from 'react'
import { useGameStore } from '../store/useGameStore'
import { useSettings } from '../store/useSettings'
import { preloadAvatar } from './avatar/GltfAvatar'
import { CameraRig } from './camera/CameraRig'
import { FiveShots } from './minigame/FiveShots'
import { avatarLink, shotCamera, shotRuntime } from './minigame/runtime'
import { useShots } from './minigame/useShots'
import { FpsWatch, effectiveQuality, needsPrecompile, precompileQualities } from './render/quality'
import { orbit } from './camera/orbit'
import { useMouseLook } from './camera/useMouseLook'
import { Player } from './player/Player'
import { playerState } from './player/playerState'
import { Atmosphere } from './world/Atmosphere'
import { City } from './world/City'
import { FRAME_ORDER } from './frameOrder'
import { zones } from './world/district'
import { getBus } from '../audio/bus'
import { musicLink } from '../audio/music'
import { READY_FRAMES, useLoading } from '../store/useLoading'

// Start streaming the avatar as soon as the 3D chunk arrives (the intro is still on screen).
preloadAvatar()

/** `?debug` exposes runtime state for Playwright checks and console inspection. */
function DebugHandle() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('debug')) return
    Object.assign(window, { __gatta: { renderer: gl, scene, camera, Raycaster, playerState, orbit, zones, shots: { runtime: shotRuntime, avatar: avatarLink, camera: shotCamera, store: useShots, settings: useSettings }, audio: { getBus, musicLink } } })
  }, [gl, scene, camera])
  return null
}

/**
 * Tells the loading screen the physics world is mounted (Rapier initialised), then counts the frames drawn
 * with everything in place: the first ones compile the shaders, behind the loading screen.
 */
function LoadingProbe() {
  useEffect(() => {
    useLoading.getState().setPhysics(true)
    return () => useLoading.getState().setPhysics(false)
  }, [])
  const seen = useRef<number | null>(null)
  useFrame(({ gl, scene, camera }) => {
    const s = useLoading.getState()
    if (s.frames < READY_FRAMES) s.frame()
    // Build the other quality's shader programs ahead of time, so the switch (auto drop to low) does not hitch.
    const st = useSettings.getState()
    const programs = gl.info.programs?.length ?? 0
    if (needsPrecompile({ drawn: useLoading.getState().frames >= 1, programs, seen: seen.current, mode: st.qualityMode, autoLow: st.autoLow })) {
      const done = precompileQualities(gl, scene, camera, effectiveQuality(st.qualityMode, st.autoLow))
      seen.current = done ? gl.info.programs?.length ?? 0 : seen.current
    } else if (seen.current !== null) seen.current = programs
  })
  return null
}

/** Auto quality: drops to low once if the frame rate stays under ~50 fps while playing. */
function QualityWatch() {
  const watch = useRef(new FpsWatch())
  useFrame((_, dt) => {
    const st = useSettings.getState()
    if (st.qualityMode !== 'auto' || st.autoLow) return
    const phase = useGameStore.getState().phase
    if (phase !== 'explore' && phase !== 'minigame') return
    if (watch.current.push(dt)) st.setAutoLow()
  })
  return null
}

function Scene() {
  useMouseLook()
  return (
    <>
      <Atmosphere />
      <Suspense fallback={null}>
        <Physics timeStep={1 / 60} interpolate updatePriority={FRAME_ORDER.physics}>
          <City />
          <Player zones={zones} />
          <FiveShots />
          <CameraRig />
          <LoadingProbe />
        </Physics>
      </Suspense>
      <DebugHandle />
      <QualityWatch />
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
