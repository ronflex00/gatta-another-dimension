import { useEffect, useState, type ReactNode } from 'react'

interface Props<T> {
  load: () => Promise<T>
  fallback: ReactNode
  children: (asset: T) => ReactNode
}

/**
 * Loads an avatar asset outside Suspense: the fallback shows while it streams and stays if it
 * fails. (Inside the R3F canvas, even errors caught by a boundary are re-reported as global errors.)
 */
export function AvatarSlot<T>({ load, fallback, children }: Props<T>) {
  const [asset, setAsset] = useState<{ value: T } | null>(null)
  useEffect(() => {
    let live = true
    load().then(
      (value) => { if (live) setAsset({ value }) },
      (error: unknown) => console.warn('[avatar] GLB avatar unavailable, keeping the fallback avatar.', error),
    )
    return () => { live = false }
  }, [load])
  return <>{asset ? children(asset.value) : fallback}</>
}
