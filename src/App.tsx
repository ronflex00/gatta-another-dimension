import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from 'react'
import { needsFallback, readDeviceEnv, wantsRecruiterMode, type DeviceEnv } from './lib/device'
import { useGameStore } from './store/useGameStore'
import { Hud } from './ui/Hud'
import { Intro } from './ui/Intro'
import { MobileFallback } from './ui/MobileFallback'
import { PauseMenu } from './ui/PauseMenu'
import { RecruiterView } from './ui/RecruiterView'
import { SectionOverlay } from './ui/overlay/SectionOverlay'
import { useGlobalKeys } from './ui/useGlobalKeys'
import { useMusic } from './audio/useMusic'
import { LoadingScreen } from './ui/LoadingScreen'
import { loadWorld } from './lib/worldLoader'
import { useLoading, worldReady } from './store/useLoading'
import { ShotsHud } from './ui/minigame/ShotsHud'
import { WorldBoundary, WorldError } from './ui/WorldError'

// The 3D world is a separate chunk: recruiter mode and the phone page never download it. React.lazy keeps a
// failed import, so each new attempt gets its own (the loader forgets a failure and starts again). They are
// kept outside React: a lazy component created during a render that suspends would be created again. Each
// gets its own promise: React 19 marks a promise it has read as fulfilled, and a new lazy given that same
// promise is replayed at once while it still reads as pending, in a synchronous loop.
const worlds: LazyExoticComponent<ComponentType>[] = []
const worldFor = (attempt: number) => (worlds[attempt] ??= lazy(() => loadWorld().then((m) => m)))

export default function App({ env }: { env?: DeviceEnv }) {
  const [device] = useState(() => env ?? readDeviceEnv(window))
  const fallback = needsFallback(device)
  const phase = useGameStore((s) => s.phase)
  const overlay = useGameStore((s) => s.overlay)
  const worldLoaded = useGameStore((s) => s.worldLoaded)
  const ready = useLoading(worldReady)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const Game = worldFor(attempt)

  useGlobalKeys(!fallback)
  useMusic(!fallback)

  useEffect(() => {
    if (wantsRecruiterMode(device.search)) useGameStore.getState().openRecruiter()
  }, [device.search])

  if (fallback) return <MobileFallback />

  return (
    <>
      {worldLoaded && !failed && (
        <WorldBoundary key={attempt} onError={() => setFailed(true)}>
          <Suspense fallback={null}>
            <Game />
          </Suspense>
        </WorldBoundary>
      )}
      {worldLoaded && !failed && !ready && phase !== 'recruiter' && <LoadingScreen />}
      {failed && phase !== 'recruiter' && (
        <WorldError
          onRetry={() => {
            setFailed(false)
            setAttempt((a) => a + 1)
          }}
          onRecruiter={() => useGameStore.getState().openRecruiter()}
        />
      )}
      {phase === 'intro' && <Intro />}
      {phase === 'explore' && ready && <Hud />}
      {phase === 'minigame' && <ShotsHud />}
      {phase === 'paused' && <PauseMenu />}
      {phase === 'overlay' && overlay && <SectionOverlay id={overlay} />}
      {phase === 'recruiter' && <RecruiterView />}
    </>
  )
}
