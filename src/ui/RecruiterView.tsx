import { RecruiterMenu } from './recruiter/RecruiterMenu'

interface Props {
  /** Phone fallback: no 3D entry, no back button. */
  fallback?: boolean
}

/** Fast 2D access to every section (JRPG-style menu). Never imports the 3D code. */
export function RecruiterView({ fallback = false }: Props) {
  return <RecruiterMenu fallback={fallback} />
}
