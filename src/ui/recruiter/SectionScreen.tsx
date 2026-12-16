import type { SectionId } from '../../data/portfolio'
import type { TransitionManager } from '../menu/transitions'
import { SectionContent } from '../sections/SectionContent'
import { ScreenFrame } from './ScreenFrame'

interface Props {
  id: SectionId
  manager: TransitionManager
  onBack: () => void
}

/** Provisional screen for the sections not yet restyled (checkpoint: Projets comes first). */
export function SectionScreen({ id, manager, onBack }: Props) {
  return (
    <ScreenFrame id={id} manager={manager} onBack={onBack}>
      <div className="rscreen__body" data-piece>
        <SectionContent id={id} />
      </div>
    </ScreenFrame>
  )
}
