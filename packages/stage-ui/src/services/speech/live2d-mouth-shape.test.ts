import { describe, expect, it } from 'vitest'

import { resolveLive2DMouthPose } from './live2d-mouth-shape'

describe('resolveLive2DMouthPose', () => {
  it('keeps wide vowels brighter than rounded vowels', () => {
    const wide = resolveLive2DMouthPose({ E: 0.6, I: 0.8 })
    const rounded = resolveLive2DMouthPose({ O: 0.6, U: 0.8 })

    expect(wide.mouthOpen).toBeCloseTo(0.8)
    expect(wide.mouthForm).toBeGreaterThan(rounded.mouthForm)
    expect(wide.mouthForm).toBeGreaterThan(0.7)
    expect(rounded.mouthForm).toBeLessThan(0.2)
  })

  it('averages mixed vowels into a stable mouth shape', () => {
    const mixed = resolveLive2DMouthPose({ A: 0.6, O: 0.4 })

    expect(mixed.mouthOpen).toBeCloseTo(0.6)
    expect(mixed.mouthForm).toBeCloseTo(0.37, 2)
  })

  it('falls back to a neutral mouth form when silence is detected', () => {
    expect(resolveLive2DMouthPose({})).toEqual({
      mouthForm: 0.35,
      mouthOpen: 0,
    })
  })
})
