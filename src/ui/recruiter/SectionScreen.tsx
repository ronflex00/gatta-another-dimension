import type { SectionId } from '../../data/portfolio'
import type { TransitionManager } from '../menu/transitions'
import { SectionContent } from '../sections/SectionContent'
import { ScreenFrame } from './ScreenFrame'

interface Props {
  id: SectionId
  manager: TransitionManager
  onBack: () => void
}

/** A section screen: the shared frame, then the section's cards (the same ones as in the game's overlays). */
export function SectionScreen({ id, manager, onBack }: Props) {
  return (
    <ScreenFrame id={id} manager={manager} onBack={onBack}>
      <div className="rscreen__body" data-piece>
        <SectionContent id={id} />
      </div>
    </ScreenFrame>
  )
}
