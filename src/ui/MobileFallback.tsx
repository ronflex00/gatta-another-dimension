import { RecruiterView } from './RecruiterView'

export function MobileFallback() {
  return (
    <>
      <RecruiterView fallback />
      <p role="note" className="fixed bottom-0 inset-x-0 z-50 bg-yellow px-4 py-2 text-center font-mono text-xs text-ink">
        La version 3D est pensée pour ordinateur : ouvre ce lien sur un PC pour explorer le quartier.
      </p>
    </>
  )
}
