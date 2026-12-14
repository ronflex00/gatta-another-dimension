/**
 * Portfolio content: the only place where professional data lives.
 * Source: docs/content-source.md (Gatta, 2026-12-14).
 * status "draft" = not yet validated by Gatta. The UI shows a "À confirmer" badge on drafts.
 * Never invent metrics, clients, dates or diploma levels here.
 */

export type Status = 'draft' | 'confirmed'

export type SectionId =
  | 'about'
  | 'journey'
  | 'projects'
  | 'experience'
  | 'education'
  | 'skills'
  | 'hobbies'
  | 'contact'

export interface SectionMeta {
  id: SectionId
  /** Short title shown in the HUD, overlays and recruiter nav. */
  title: string
  kicker: string
  /** Shown in recruiter mode's primary nav. */
  recruiter: boolean
}

export const sections: readonly SectionMeta[] = [
  { id: 'about', title: 'Présentation', kicker: 'Qui je suis', recruiter: true },
  { id: 'projects', title: 'Projets', kicker: 'Ce que je construis', recruiter: true },
  { id: 'experience', title: 'Expériences', kicker: 'En entreprise', recruiter: true },
  { id: 'skills', title: 'Compétences', kicker: 'Ma boîte à outils', recruiter: true },
  { id: 'education', title: 'Formation', kicker: 'Mes études', recruiter: true },
  { id: 'journey', title: 'Parcours', kicker: 'Sénégal → France', recruiter: false },
  { id: 'hobbies', title: 'Loisirs', kicker: 'Hors du code', recruiter: false },
  { id: 'contact', title: 'CV & Contact', kicker: 'On en parle ?', recruiter: true },
] as const

export function sectionById(id: SectionId): SectionMeta {
  const found = sections.find((s) => s.id === id)
  if (!found) throw new Error(`Unknown section ${id}`)
  return found
}

export const identity = {
  name: 'Mouhamadou Gatta Ba',
  shortName: 'Gatta',
  location: 'Bordeaux, France',
  role: 'Développeur web · front-end · full-stack',
  pitch:
    "Développeur passionné par la création d'expériences web interactives, je transforme des idées en interfaces utiles, fluides et mémorables.",
  pitchStatus: 'draft' as Status,
  /** TODO(Gatta): diplôme visé, durée, rythme et date de disponibilité. */
  alternance: null as string | null,
  photo: null as string | null,
}

export interface JourneyStep {
  title: string
  text: string
  status: Status
}

export const journey: readonly JourneyStep[] = [
  { title: 'Les langues, au Sénégal', text: "Des études tournées vers les langues, notamment l'anglais.", status: 'draft' },
  { title: "Cap sur l'informatique", text: "Une réorientation progressive vers l'informatique, puis la poursuite d'études en France.", status: 'draft' },
  { title: 'EPSI Bordeaux', text: 'Développement web et logiciel, travail en mode projet.', status: 'draft' },
  { title: 'Terrain & projets perso', text: "Des expériences en entreprise et des projets personnels autour des expériences interactives.", status: 'draft' },
]

export interface Education {
  school: string
  place: string
  period: string
  diploma: string
  status: Status
  note?: string
}

export const education: readonly Education[] = [
  {
    school: 'EPSI Bordeaux',
    place: 'Bordeaux',
    period: '2023 – 2026',
    diploma: 'Études en informatique (intitulé exact à confirmer)',
    status: 'draft',
    note: 'Intitulé, niveau et année en cours à confirmer.',
  },
  {
    school: "Lycée d'Excellence Privé Aimé Césaire",
    place: 'Sénégal',
    period: '2022 – 2023',
    diploma: 'Baccalauréat L2',
    status: 'draft',
  },
]

export interface Experience {
  company: string
  role: string
  place: string
  period: string
  missions: string[]
  stack: string[]
  status: Status
  /** Professional work that may be confidential: no screenshots until cleared. */
  confidential?: boolean
}

export const experiences: readonly Experience[] = [
  {
    company: 'FOSELEV AGINTIS',
    role: 'Analyste développeur',
    place: 'Lyon',
    period: 'Janv. – févr. 2025',
    missions: ['Outils autour de Business Central', 'Automatisations avec Excel VBA'],
    stack: ['Business Central', 'Excel VBA'],
    status: 'draft',
  },
  {
    company: 'SENCYB',
    role: 'Développeur web',
    place: 'Bordeaux',
    period: 'Mai – juin 2024',
    missions: ['Création, refonte et maintenance de sites web'],
    stack: ['WordPress', 'HTML/CSS', 'PHP', 'JavaScript', 'Vue.js'],
    status: 'draft',
  },
  {
    company: 'Chromafilms',
    role: 'Développement web (intitulé à confirmer)',
    place: '—',
    period: 'À confirmer',
    missions: ['Application web pour la photographie scolaire : écoles, commandes, galeries'],
    stack: ['Laravel', 'MySQL'],
    status: 'draft',
    confidential: true,
  },
]

export type ProjectContext = 'personnel' | 'scolaire' | 'professionnel'

export interface Project {
  id: string
  title: string
  summary: string
  context: ProjectContext
  stack: string[]
  links: { label: string; href: string }[]
  status: Status
  /** Points Gatta must confirm before publishing. */
  todo?: string
}

export const projects: readonly Project[] = [
  {
    id: 'another-dimension',
    title: 'GATTA — Another Dimension',
    summary: 'Ce portfolio : un quartier 3D jouable, avec avatar et interfaces anime.',
    context: 'personnel',
    stack: ['React', 'TypeScript', 'Three.js', 'R3F', 'GSAP'],
    links: [{ label: 'GitHub', href: 'https://github.com/ronflex00/gatta-another-dimension' }],
    status: 'draft',
  },
  {
    id: 'portfolio-2d',
    title: 'Portfolio 2D interactif',
    summary: 'Une île narrative explorable qui raconte mon parcours.',
    context: 'personnel',
    stack: ['React', 'TypeScript', 'Phaser', 'Tailwind', 'GSAP'],
    links: [],
    status: 'draft',
    todo: 'URL et visuels',
  },
  {
    id: 'magical-moments',
    title: 'Magical Moments',
    summary: "Des sites d'événements immersifs et interactifs.",
    context: 'personnel',
    stack: ['Astro', 'React', 'TypeScript'],
    links: [],
    status: 'draft',
    todo: 'Démo publique et fonctionnalités livrées',
  },
  {
    id: 'healthai-coach',
    title: 'HealthAI Coach',
    summary: 'Suivi santé, activité et nutrition (projet scolaire).',
    context: 'scolaire',
    stack: ['Next.js', 'TypeScript', 'FastAPI'],
    links: [],
    status: 'draft',
    todo: 'Rôle personnel, fonctionnalités, captures',
  },
  {
    id: 'ronflex',
    title: 'RONFLEX',
    summary: "Assistant vocal IA local pour automatiser le bureau.",
    context: 'personnel',
    stack: ['FastAPI', 'SQLite', 'React', 'Ollama', 'Tauri'],
    links: [],
    status: 'draft',
    todo: 'Fonctionnalités démontrables et capture',
  },
  {
    id: 'sentinel-x',
    title: 'Sentinel-X',
    summary: 'Prototype IoT de surveillance avec tableau de bord.',
    context: 'personnel',
    stack: ['Raspberry Pi', 'MQTT', 'FastAPI', 'React'],
    links: [],
    status: 'draft',
    todo: "Rôle et degré d'achèvement",
  },
  {
    id: 'echoes-studio',
    title: 'Echoes Studio',
    summary: 'Collaboration pour créateurs audio.',
    context: 'personnel',
    stack: [],
    links: [],
    status: 'draft',
    todo: 'Technologies, démo et statut',
  },
]

export interface SkillGroup {
  label: string
  items: string[]
}

/** Categories, no percentage gauges. */
export const skills: readonly SkillGroup[] = [
  { label: 'Front-end', items: ['React', 'TypeScript', 'JavaScript', 'HTML/CSS', 'Vue.js', 'Angular', 'Tailwind', 'Bootstrap'] },
  { label: 'Back-end', items: ['PHP', 'Laravel', 'Symfony', 'Node.js', 'Python', 'FastAPI'] },
  { label: 'Mobile', items: ['React Native', 'Kotlin', 'Android'] },
  { label: 'Données & outils', items: ['MySQL', 'SQLite', 'Git', 'WordPress'] },
  { label: 'Web & design', items: ['Figma', 'SEO', 'Google Analytics', 'Three.js', 'GSAP'] },
  { label: 'Autres', items: ['C#'] },
]
export const skillsStatus: Status = 'draft'

export const hobbies: readonly { label: string; status: Status }[] = [
  { label: 'Basketball', status: 'draft' },
  { label: 'NFL', status: 'draft' },
  { label: 'Jeux vidéo', status: 'draft' },
  { label: 'Design & art', status: 'draft' },
  { label: 'Création musicale', status: 'draft' },
]

export const contact = {
  email: 'gattaba4@gmail.com',
  github: 'https://github.com/ronflex00',
  /** TODO(Gatta): vérifier l'URL exacte. */
  linkedin: 'https://www.linkedin.com/in/mouhamadou-gatta-ba-dev',
  linkedinStatus: 'draft' as Status,
  /** TODO(Gatta): déposer le CV PDF dans public/cv/ puis renseigner le chemin. */
  cvPdf: null as string | null,
}
