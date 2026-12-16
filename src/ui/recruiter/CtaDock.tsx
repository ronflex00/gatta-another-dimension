import { contact } from '../../data/portfolio'

/** CV and contact, on every recruiter screen. */
export function CtaDock() {
  return (
    <aside className="rdock" aria-label="CV et contact">
      {contact.cvPdf ? (
        <a className="rdock__cv" href={contact.cvPdf} download>Télécharger le CV</a>
      ) : (
        <button type="button" className="rdock__cv" aria-disabled="true" aria-describedby="rdock-cv-soon">
          Télécharger le CV <span id="rdock-cv-soon" className="rdock__soon">bientôt</span>
        </button>
      )}
      <ul className="rdock__links">
        <li>
          <a href={`mailto:${contact.email}`}>E-mail <span className="rdock__addr">{contact.email}</span></a>
        </li>
        <li><a href={contact.linkedin} target="_blank" rel="noreferrer">LinkedIn</a></li>
        <li><a href={contact.github} target="_blank" rel="noreferrer">GitHub</a></li>
      </ul>
      <p className="rdock__keys" aria-hidden="true">
        <kbd>↑</kbd><kbd>↓</kbd> choisir <kbd>Entrée</kbd> ouvrir <kbd>Échap</kbd> retour <kbd>1–8</kbd> accès direct
      </p>
    </aside>
  )
}
