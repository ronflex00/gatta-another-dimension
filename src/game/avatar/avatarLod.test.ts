import { describe, expect, it } from 'vitest'
import { LOD, lodManaged, lodVisible, selectLod } from './avatarLod'

describe('avatar LOD', () => {
  it('switches to the light version far away, back up close, with a dead band', () => {
    expect(selectLod(5, 'near')).toBe('near')
    expect(selectLod(LOD.far + 1, 'near')).toBe('far')
    const between = (LOD.far + LOD.near) / 2
    expect(selectLod(between, 'far')).toBe('far') // no flicker on the boundary
    expect(selectLod(between, 'near')).toBe('near')
    expect(selectLod(LOD.near - 1, 'far')).toBe('near')
  })

  it('shows exactly one of the two lock primitives', () => {
    expect(lodVisible('toon_locks', 'near')).toBe(true)
    expect(lodVisible('toon_locks_far', 'near')).toBe(false)
    expect(lodVisible('toon_locks', 'far')).toBe(false)
    expect(lodVisible('toon_locks_far', 'far')).toBe(true)
  })

  it('drops the small details far away and keeps the body', () => {
    expect(lodVisible('toon_bottom_jogger_fold', 'far')).toBe(false)
    expect(lodVisible('toon_shoe_lace', 'far')).toBe(false)
    expect(lodVisible('toon_top_ink', 'far')).toBe(true)
    expect(lodVisible('toon_skin', 'far')).toBe(true)
    expect(lodVisible('toon_bottom_jogger_fold', 'near')).toBe(true)
  })

  it('drops the drawn folds, snaps and laces of the MPFB-based avatar far away', () => {
    for (const name of ['toon_top_sleeve_fold', 'toon_top_wool_fold', 'toon_bottom_cargo_fold', 'toon_acc_snap', 'toon_shoe_lace']) {
      expect(lodVisible(name, 'far'), name).toBe(false)
      expect(lodVisible(name, 'near'), name).toBe(true)
    }
    expect(lodVisible('toon_varsity_wool', 'far')).toBe(true)
    expect(lodVisible('toon_skin_warm', 'far')).toBe(true)
  })

  it('leaves the parts it does not manage alone (glasses lenses, face)', () => {
    expect(lodManaged('toon_face_lens_sun')).toBe(false)
    expect(lodManaged('toon_face_lens_clear')).toBe(false)
    expect(lodManaged('toon_skin')).toBe(false)
    expect(lodManaged('toon_locks')).toBe(true)
    expect(lodManaged('toon_locks_far')).toBe(true)
    expect(lodManaged('toon_shoe_lace')).toBe(true)
  })
})
