import { lazy, Suspense, useEffect, useState } from 'react'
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

// The 3D world is a separate chunk: recruiter mode and the phone page never download it.
const Game = lazy(loadWorld)

export default function App({ env }: { env?: DeviceEnv }) {
  const [device] = useState(() => env ?? readDeviceEnv(window))
  const fallback = needsFallback(device)
  const phase = useGameStore((s) => s.phase)
  const overlay = useGameStore((s) => s.overlay)
  const worldLoaded = useGameStore((s) => s.worldLoaded)
  const ready = useLoading(worldReady)

  useGlobalKeys(!fallback)
  useMusic(!fallback)

  useEffect(() => {
    if (wantsRecruiterMode(device.search)) useGameStore.getState().openRecruiter()
  }, [device.search])

  if (fallback) return <MobileFallback />

  return (
    <>
      {worldLoaded && (
        <Suspense fallback={null}>
          <Game />
        </Suspense>
      )}
      {worldLoaded && !ready && phase !== 'recruiter' && <LoadingScreen />}
      {phase === 'intro' && <Intro />}
      {phase === 'explore' && ready && <Hud />}
      {phase === 'minigame' && <ShotsHud />}
      {phase === 'paused' && <PauseMenu />}
      {phase === 'overlay' && overlay && <SectionOverlay id={overlay} />}
      {phase === 'recruiter' && <RecruiterView />}
    </>
  )
}
