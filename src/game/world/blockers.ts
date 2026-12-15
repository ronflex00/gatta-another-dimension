import { courtLotBlockers } from './courtLot'
import { buildingBlockers } from './district'
import { propBlockers } from './props'
import type { Rect } from './rect'

/** Every footprint the player collides with: buildings, street props and the court lot. */
export function allBlockers(): Rect[] {
  return [...buildingBlockers(), ...propBlockers(), ...courtLotBlockers()]
}
