import { useRef, useState } from 'react'
import { contact, identity, sections, type SectionId } from '../data/portfolio'
import { useGameStore } from '../store/useGameStore'
import { SectionContent } from './sections/SectionContent'

interface Props {
  /** Phone fallback: no 3D entry, no back button. */
  fallback?: boolean
}

/** Fast 2D access to every section. Never imports the 3D code. */
export function RecruiterView({ fallback = false }: Props) {
  const [active, setActive] = useState<SectionId>('about')
  const store = useGameStore()
  const panel = useRef<HTMLElement>(null)
  const meta = sections.find((s) => s.id === active)

  const explore = () => (store.worldLoaded ? store.exitRecruiter() : store.start())

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-ink text-cream md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 bg-red p-6 md:w-80 md:p-8">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-ink">Mode recruteur</p>
          <h1 className="font-display text-5xl font-extrabold uppercase italic leading-[0.85]">{identity.name}</h1>
          <p className="mt-2 font-mono text-sm text-ink">{identity.role}</p>
        </div>
        <nav aria-label="Sections" className="flex flex-wrap gap-1.5 md:flex-col">
          {sections.map((s) => (
            <button
              key={s.id}
              aria-current={active === s.id ? 'page' : undefined}
              onClick={() => {
                setActive(s.id)
                panel.current?.scrollTo?.({ top: 0 })
              }}
              className={`-skew-x-6 px-3 py-1.5 text-left font-display text-xl font-bold uppercase transition-colors ${
                active === s.id ? 'bg-ink text-cream' : 'bg-cream/0 text-ink hover:bg-cream'
              } ${s.recruiter ? '' : 'md:text-base md:opacity-80'}`}
            >
              {s.title}
            </button>
          ))}
        </nav>
        <div className="mt-auto flex flex-wrap gap-2">
          {!fallback && (
            <>
              <button onClick={explore} className="bg-ink px-4 py-2 font-display text-lg font-bold uppercase text-cream hover:text-yellow">
                Explorer en 3D
              </button>
              <button onClick={store.exitRecruiter} className="border-2 border-ink px-4 py-2 font-display text-lg font-bold uppercase text-ink hover:bg-ink hover:text-cream">
                Retour
              </button>
            </>
          )}
          <a href={`mailto:${contact.email}`} className="border-2 border-ink px-4 py-2 font-display text-lg font-bold uppercase text-ink hover:bg-ink hover:text-cream">
            Me contacter
          </a>
        </div>
      </aside>
      <main ref={panel} className="flex-1 overflow-y-auto p-6 md:p-12">
        {meta && (
          <>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-red">{meta.kicker}</p>
            <h2 className="mb-8 font-display text-6xl font-extrabold uppercase italic leading-none">{meta.title}</h2>
          </>
        )}
        <SectionContent id={active} />
      </main>
    </div>
  )
}
