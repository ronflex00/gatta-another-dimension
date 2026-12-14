export function LoadingScreen() {
  return (
    <div role="status" className="fixed inset-0 z-10 flex items-center justify-center bg-ink">
      <p className="-skew-x-12 bg-red px-6 py-2 font-display text-4xl font-extrabold uppercase italic text-cream">
        Chargement du quartier…
      </p>
    </div>
  )
}
