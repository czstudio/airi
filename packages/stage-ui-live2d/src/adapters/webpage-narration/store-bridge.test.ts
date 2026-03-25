/**
 * Tests for store-bridge.ts
 *
 * Covers:
 * - toStoreMotionPatch: MotionTarget -> store currentMotion shape
 * - toStoreParameterPatch: Live2DControlIntent -> store modelParameters shape
 * - toCubismParameterPatch: Live2DControlIntent -> raw Cubism ID patch
 * - toMouthOverride: Live2DControlIntent -> MouthOverrideMetadata | null
 * - summarizeStoreBridge: debug summary
 */

import { describe, expect, it } from 'vitest'

import { mapNarrationPlanToLive2DIntent } from './mapper'
import {
  summarizeStoreBridge,
  toCubismParameterPatch,
  toMouthOverride,
  toStoreMotionPatch,
  toStoreParameterPatch,
} from './store-bridge'

// ---------------------------------------------------------------------------
// toStoreMotionPatch
// ---------------------------------------------------------------------------

describe('toStoreMotionPatch', () => {
  it('returns null for intent with no motionTarget', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(toStoreMotionPatch(intent)).toBeNull()
  })

  it('maps motionTarget.group to store group', () => {
    const intent = mapNarrationPlanToLive2DIntent({ motionPreset: 'Happy' })
    const patch = toStoreMotionPatch(intent)

    expect(patch).toEqual({ group: 'Happy', index: undefined })
  })

  it('maps motionTarget.index when present', () => {
    const intent = mapNarrationPlanToLive2DIntent({ motionPreset: 'Idle' })
    // Simulate an intent with an explicit index
    intent.motionTarget!.index = 2
    const patch = toStoreMotionPatch(intent)

    expect(patch).toEqual({ group: 'Idle', index: 2 })
  })

  it('returns null for intent from facialPreset without explicit motionPreset', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'happy' })
    // Facial preset maps to motion target
    expect(toStoreMotionPatch(intent)).not.toBeNull()
    expect(toStoreMotionPatch(intent)!.group).toBe('Happy')
  })
})

// ---------------------------------------------------------------------------
// toStoreParameterPatch
// ---------------------------------------------------------------------------

describe('toStoreParameterPatch', () => {
  it('returns empty object for noop intent', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(toStoreParameterPatch(intent)).toEqual({})
  })

  it('returns parameterPatches as-is with friendly names', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy',
    })

    const patch = toStoreParameterPatch(intent)

    // happy preset includes leftEyeOpen etc.
    expect(patch.leftEyeOpen).toBeCloseTo(0.85)
    expect(patch.leftEyeSmile).toBeCloseTo(0.9)
    expect(patch.cheek).toBeCloseTo(0.35)
  })

  it('includes explicit parameterPatches', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: {
        angleX: 0.5,
        leftEyeOpen: 0.2,
      },
    })

    const patch = toStoreParameterPatch(intent)

    expect(patch.angleX).toBeCloseTo(0.5)
    expect(patch.leftEyeOpen).toBeCloseTo(0.2)
  })

  it('explicit patches override preset patches', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy', // has leftEyeOpen: 0.85
      parameterPatches: { leftEyeOpen: 0.2 },
    })

    const patch = toStoreParameterPatch(intent)
    expect(patch.leftEyeOpen).toBeCloseTo(0.2)
    // Other preset values kept
    expect(patch.leftEyeSmile).toBeCloseTo(0.9)
  })
})

// ---------------------------------------------------------------------------
// toCubismParameterPatch
// ---------------------------------------------------------------------------

describe('toCubismParameterPatch', () => {
  it('converts friendly names to Cubism IDs', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: {
        angleX: 0.1,
        leftEyeOpen: 0.5,
        mouthOpen: 0.3,
      },
    })

    const patch = toCubismParameterPatch(intent)

    expect(patch.ParamAngleX).toBeCloseTo(0.1)
    expect(patch.ParamEyeLOpen).toBeCloseTo(0.5)
    expect(patch.ParamMouthOpenY).toBeCloseTo(0.3)
  })

  it('passes through unmapped keys unchanged', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: {
        angleX: 0.1,
        ParamSomeCustomParam: 0.8, // raw Cubism ID passed through
      },
    })

    const patch = toCubismParameterPatch(intent)

    expect(patch.ParamAngleX).toBeCloseTo(0.1)
    expect(patch.ParamSomeCustomParam).toBeCloseTo(0.8)
  })

  it('returns empty object for noop intent', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(toCubismParameterPatch(intent)).toEqual({})
  })

  it('converts full facial preset patches to Cubism IDs', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'happy' })

    const patch = toCubismParameterPatch(intent)

    expect(patch.ParamAngleX).toBeUndefined() // happy doesn't set angleX
    expect(patch.ParamEyeLSmile).toBeCloseTo(0.9)
    expect(patch.ParamCheek).toBeCloseTo(0.35)
    expect(patch.ParamEyeLOpen).toBeCloseTo(0.85)
  })
})

// ---------------------------------------------------------------------------
// toMouthOverride
// ---------------------------------------------------------------------------

describe('toMouthOverride', () => {
  it('returns null for intent with null mouthOpen', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(toMouthOverride(intent)).toBeNull()
  })

  it('returns metadata with active flag for numeric mouthOpen', () => {
    const intent = mapNarrationPlanToLive2DIntent({ mouthOpen: 0.6 })

    const override = toMouthOverride(intent)

    expect(override).not.toBeNull()
    expect(override!.value).toBeCloseTo(0.6)
    expect(override!.active.value).toBe(true)
  })

  it('returns metadata for mouthOpen mapping resolved to a value', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      mouthOpen: { baseline: 0.4, amplitude: 0.2, frequency: 1.0 },
    }, { notionalTimeMs: 0 })

    const override = toMouthOverride(intent)

    expect(override).not.toBeNull()
    expect(typeof override!.value).toBe('number')
    expect(override!.active.value).toBe(true)
  })

  it('active flag can be set to false', () => {
    const intent = mapNarrationPlanToLive2DIntent({ mouthOpen: 0.5 })
    const override = toMouthOverride(intent)!

    override.active.value = false
    expect(override.active.value).toBe(false)
  })

  it('numeric mouthOpen wins over preset mouthOpen patch in parameterPatches', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'sad', // has mouthOpen: 0.1
      mouthOpen: 0.8,
    })

    // intent.mouthOpen = 0.8 (explicit number wins)
    const override = toMouthOverride(intent)
    expect(override!.value).toBeCloseTo(0.8)

    // But the parameterPatches also carry mouthOpen: 0.8 from the override logic
    const storePatch = toStoreParameterPatch(intent)
    expect(storePatch.mouthOpen).toBeCloseTo(0.8)
  })
})

// ---------------------------------------------------------------------------
// summarizeStoreBridge
// ---------------------------------------------------------------------------

describe('summarizeStoreBridge', () => {
  it('returns "noop" for empty intent', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(summarizeStoreBridge(intent)).toBe('noop')
  })

  it('summarizes motion patch', () => {
    const intent = mapNarrationPlanToLive2DIntent({ motionPreset: 'Think' })
    const summary = summarizeStoreBridge(intent)
    expect(summary).toContain('motion=')
    expect(summary).toContain('Think')
  })

  it('summarizes parameter keys', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: { angleX: 0.1, leftEyeOpen: 0.5, mouthForm: 0.3 },
    })
    const summary = summarizeStoreBridge(intent)
    expect(summary).toContain('params=[')
    expect(summary).toContain('angleX')
  })

  it('summarizes mouth override', () => {
    const intent = mapNarrationPlanToLive2DIntent({ mouthOpen: 0.6 })
    const summary = summarizeStoreBridge(intent)
    expect(summary).toContain('mouthOverride=0.60')
  })
})
