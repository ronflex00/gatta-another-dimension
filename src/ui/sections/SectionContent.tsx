import {
  contact, education, experiences, hobbies, identity, journey, projects, skills, skillsStatus,
  type SectionId,
} from '../../data/portfolio'
import { Draft } from '../Draft'

const chip = 'inline-block border border-cream/25 px-2 py-0.5 font-mono text-xs text-cream/90'
const card = 'relative border-l-4 border-red bg-cream/[0.04] p-4'

export function SectionContent({ id }: { id: SectionId }) {
  switch (id) {
    case 'about':
      return (
        <div className="space-y-4">
          <p className="font-display text-3xl font-bold uppercase leading-none text-cream">
            {identity.name}
          </p>
          <p className="font-mono text-sm text-cyan">{identity.role} · {identity.location}</p>
          <p className="max-w-prose text-lg leading-relaxed">
            {identity.pitch}
            <Draft status={identity.pitchStatus} />
          </p>
          <p className="text-sm text-cream/70">
            Recherche d'alternance : {identity.alternance ?? 'détails à venir'}
            {identity.alternance === null && <Draft status="draft" />}
          </p>
        </div>
      )
    case 'journey':
      return (
        <ol className="space-y-3">
          {journey.map((step, i) => (
            <li key={step.title} className={card}>
              <span className="font-mono text-xs text-red">0{i + 1}</span>
              <h3 className="font-display text-xl font-bold uppercase">{step.title}<Draft status={step.status} /></h3>
              <p className="text-cream/80">{step.text}</p>
            </li>
          ))}
        </ol>
      )
    case 'projects':
      return (
        <ul className="grid gap-3 md:grid-cols-2">
          {projects.map((p) => (
            <li key={p.id} className={card}>
              <span className="font-mono text-[11px] uppercase tracking-wider text-cyan">{p.context}</span>
              <h3 className="font-display text-2xl font-bold uppercase leading-tight">{p.title}</h3>
              <Draft status={p.status} />
              <p className="mt-1 text-cream/85">{p.summary}</p>
              {p.stack.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">{p.stack.map((s) => <li key={s} className={chip}>{s}</li>)}</ul>
              )}
              {p.todo && <p className="mt-2 font-mono text-xs text-yellow/90">À fournir : {p.todo}</p>}
              {p.links.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="mt-2 inline-block font-mono text-sm text-cyan underline">
                  {l.label} ↗
                </a>
              ))}
            </li>
          ))}
        </ul>
      )
    case 'experience':
      return (
        <ul className="space-y-3">
          {experiences.map((x) => (
            <li key={x.company} className={card}>
              <span className="font-mono text-xs text-cyan">{x.period} · {x.place}</span>
              <h3 className="font-display text-2xl font-bold uppercase">{x.company}</h3>
              <p className="font-medium">{x.role}<Draft status={x.status} /></p>
              <ul className="mt-1 list-inside list-disc text-cream/85">{x.missions.map((m) => <li key={m}>{m}</li>)}</ul>
              <ul className="mt-2 flex flex-wrap gap-1.5">{x.stack.map((s) => <li key={s} className={chip}>{s}</li>)}</ul>
              {x.confidential && <p className="mt-2 font-mono text-xs text-yellow/90">Projet professionnel : visuels non publiés.</p>}
            </li>
          ))}
        </ul>
      )
    case 'education':
      return (
        <ul className="space-y-3">
          {education.map((e) => (
            <li key={e.school} className={card}>
              <span className="font-mono text-xs text-cyan">{e.period} · {e.place}</span>
              <h3 className="font-display text-2xl font-bold uppercase">{e.school}</h3>
              <p>{e.diploma}<Draft status={e.status} /></p>
            </li>
          ))}
        </ul>
      )
    case 'skills':
      return (
        <div className="space-y-4">
          <Draft status={skillsStatus} />
          {skills.map((g) => (
            <div key={g.label}>
              <h3 className="font-display text-xl font-bold uppercase text-red">{g.label}</h3>
              <ul className="mt-1 flex flex-wrap gap-1.5">{g.items.map((s) => <li key={s} className={chip}>{s}</li>)}</ul>
            </div>
          ))}
        </div>
      )
    case 'hobbies':
      return (
        <ul className="flex flex-wrap gap-2">
          {hobbies.map((h) => (
            <li key={h.label} className="-skew-x-6 bg-cream px-3 py-1 font-display text-xl font-bold uppercase text-ink">
              {h.label}
            </li>
          ))}
        </ul>
      )
    case 'contact':
      return (
        <div className="space-y-3 text-lg">
          <p><a className="text-cyan underline" href={`mailto:${contact.email}`}>{contact.email}</a></p>
          <p><a className="text-cyan underline" href={contact.github} target="_blank" rel="noreferrer">GitHub ↗</a></p>
          <p>
            <a className="text-cyan underline" href={contact.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>
            <Draft status={contact.linkedinStatus} />
          </p>
          {contact.cvPdf ? (
            <a className="inline-block bg-red px-4 py-2 font-display text-xl font-bold uppercase text-cream" href={contact.cvPdf} download>
              Télécharger mon CV
            </a>
          ) : (
            <p className="font-mono text-sm text-yellow/90">CV PDF bientôt disponible.</p>
          )}
        </div>
      )
  }
}
