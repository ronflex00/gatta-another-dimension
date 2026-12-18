import {
  contact, education, experiences, hobbies, identity, journey, projects, skills, skillsStatus,
  type SectionId,
} from '../../data/portfolio'
import { Draft } from '../Draft'
import './sections.css'

const CONTEXT: Record<string, string> = { personnel: 'Projet perso', scolaire: 'Projet scolaire', professionnel: 'Projet pro' }
const num = (i: number) => String(i + 1).padStart(2, '0')

function Chips({ items, label }: { items: readonly string[]; label: string }) {
  if (items.length === 0) return null
  return (
    <ul className="sc-chips" aria-label={label}>
      {items.map((s) => <li key={s}>{s}</li>)}
    </ul>
  )
}

/**
 * The content of a section, in the recruiter menu's grammar (cream cards cut at the corners, a hard
 * offset shadow, ink type). The same markup fills the recruiter screens and the game's overlays.
 */
export function SectionContent({ id }: { id: SectionId }) {
  switch (id) {
    case 'about':
      return (
        <div className="sc-about">
          <ul className="sc-card sc-sheet" aria-label="Fiche">
            <li><span className="sc-sheet__k">Nom</span><span className="sc-sheet__v sc-sheet__v--name">{identity.name}</span></li>
            <li><span className="sc-sheet__k">Rôle</span><span className="sc-sheet__v">{identity.role}</span></li>
            <li><span className="sc-sheet__k">Lieu</span><span className="sc-sheet__v">{identity.location}</span></li>
            <li>
              <span className="sc-sheet__k">Alternance</span>
              <span className="sc-sheet__v">
                {identity.alternance ?? 'Détails à venir'}
                {identity.alternance === null && <Draft status="draft" />}
              </span>
            </li>
          </ul>
          <blockquote className="sc-pitch">
            <p>{identity.pitch}</p>
            <Draft status={identity.pitchStatus} />
          </blockquote>
        </div>
      )
    case 'journey':
      return (
        <ol className="sc-steps" aria-label="Étapes du parcours">
          {journey.map((step, i) => (
            <li key={step.title} className="sc-card sc-step">
              <span className="sc-num" aria-hidden="true">{num(i)}</span>
              <h3 className="sc-h">{step.title}</h3>
              <Draft status={step.status} />
              <p className="sc-text">{step.text}</p>
            </li>
          ))}
        </ol>
      )
    case 'projects':
      return (
        <ul className="sc-grid" aria-label="Projets">
          {projects.map((p, i) => (
            <li key={p.id} className="sc-card">
              <span className="sc-num" aria-hidden="true">{num(i)}</span>
              <p className="sc-tag">{CONTEXT[p.context] ?? p.context}</p>
              <h3 className="sc-h sc-h--pad">{p.title}</h3>
              <Draft status={p.status} />
              <p className="sc-text">{p.summary}</p>
              <Chips items={p.stack} label="Technologies" />
              {p.todo && <p className="sc-todo">À fournir : {p.todo}</p>}
              {p.links.length > 0 && (
                <p className="sc-links">
                  {p.links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label} <span aria-hidden="true">↗</span></a>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      )
    case 'experience':
      return (
        <ul className="sc-grid" aria-label="Expériences">
          {experiences.map((x) => (
            <li key={x.company} className="sc-card">
              <p className="sc-tag">{x.period} · {x.place}</p>
              <h3 className="sc-h">{x.company}</h3>
              <p className="sc-role">{x.role}<Draft status={x.status} /></p>
              <ul className="sc-missions">{x.missions.map((m) => <li key={m}>{m}</li>)}</ul>
              <Chips items={x.stack} label="Technologies" />
              {x.confidential && <p className="sc-todo">Projet professionnel : visuels non publiés.</p>}
            </li>
          ))}
        </ul>
      )
    case 'education':
      return (
        <ul className="sc-grid" aria-label="Formation">
          {education.map((e) => (
            <li key={e.school} className="sc-card">
              <p className="sc-tag">{e.period} · {e.place}</p>
              <h3 className="sc-h">{e.school}</h3>
              <p className="sc-role">{e.diploma}<Draft status={e.status} /></p>
              {e.note && <p className="sc-todo">{e.note}</p>}
            </li>
          ))}
        </ul>
      )
    case 'skills':
      return (
        <div className="sc-skills">
          <Draft status={skillsStatus} />
          <div className="sc-grid sc-grid--tight">
            {skills.map((g) => (
              <section key={g.label} className="sc-card sc-group">
                <h3 className="sc-group__label">{g.label}</h3>
                <Chips items={g.items} label={g.label} />
              </section>
            ))}
          </div>
        </div>
      )
    case 'hobbies':
      return (
        <ul className="sc-stickers" aria-label="Loisirs">
          {hobbies.map((h, i) => (
            <li key={h.label} className={`sc-sticker sc-sticker--${i % 3}`}>
              {h.label}
              <Draft status={h.status} />
            </li>
          ))}
        </ul>
      )
    case 'contact':
      return (
        <div className="sc-contact">
          <ul className="sc-actions" aria-label="Me contacter">
            <li>
              <a className="sc-action sc-action--red" href={`mailto:${contact.email}`}>
                <span className="sc-action__k">E-mail</span><span className="sc-action__v">{contact.email}</span>
              </a>
            </li>
            <li>
              <a className="sc-action" href={contact.github} target="_blank" rel="noreferrer">
                <span className="sc-action__k">GitHub</span><span className="sc-action__v" aria-hidden="true">↗</span>
              </a>
            </li>
            <li>
              <a className="sc-action" href={contact.linkedin} target="_blank" rel="noreferrer">
                <span className="sc-action__k">LinkedIn</span><span className="sc-action__v" aria-hidden="true">↗</span>
              </a>
              <Draft status={contact.linkedinStatus} />
            </li>
          </ul>
          {contact.cvPdf ? (
            <a className="sc-action sc-action--yellow" href={contact.cvPdf} download>
              <span className="sc-action__k">Télécharger mon CV</span>
            </a>
          ) : (
            <p className="sc-soon">CV PDF bientôt disponible.</p>
          )}
        </div>
      )
  }
}
