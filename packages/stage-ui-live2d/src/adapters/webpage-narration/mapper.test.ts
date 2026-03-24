/**
 * Tests for Webpage Narration Adapter (mapper.ts)
 *
 * These tests cover the mapping logic from WebpageNarrationPlan to
 * Live2DControlIntent, including:
 * - facialPreset -> motion mapping
 * - motionPreset resolution
 * - parameter clamping
 * - mouthOpen mapping (direct and sinusoidal)
 * - microTrigger conversion
 * - timing defaults
 * - override behavior
 */

import { describe, expect, it } from 'vitest'

import {
  applyIntentToParameters,
  intentHasMotionChange,
  intentHasMouthOpen,
  mapEmotionToMotionGroup,
  mapNarrationPlanToLive2DIntent,
  mapNarrationScriptToLive2DIntents,
  summarizeIntent,
} from './mapper'

// ---------------------------------------------------------------------------
// mapEmotionToMotionGroup
// ---------------------------------------------------------------------------

describe('mapEmotionToMotionGroup', () => {
  it('maps known emotions to their motion groups', () => {
    expect(mapEmotionToMotionGroup('happy')).toBe('Happy')
    expect(mapEmotionToMotionGroup('sad')).toBe('Sad')
    expect(mapEmotionToMotionGroup('angry')).toBe('Angry')
    expect(mapEmotionToMotionGroup('think')).toBe('Think')
    expect(mapEmotionToMotionGroup('surprised')).toBe('Surprise')
    expect(mapEmotionToMotionGroup('awkward')).toBe('Awkward')
    expect(mapEmotionToMotionGroup('question')).toBe('Question')
    expect(mapEmotionToMotionGroup('neutral')).toBe('Idle')
    expect(mapEmotionToMotionGroup('curious')).toBe('Curious')
  })

  it('falls back to Idle for unknown emotions', () => {
    expect(mapEmotionToMotionGroup('unknown')).toBe('Idle')
    expect(mapEmotionToMotionGroup('')).toBe('Idle')
  })

  it('is case-insensitive', () => {
    expect(mapEmotionToMotionGroup('HAPPY')).toBe('Happy')
    expect(mapEmotionToMotionGroup('Happy')).toBe('Happy')
  })
})

// ---------------------------------------------------------------------------
// mapNarrationPlanToLive2DIntent - basic mapping
// ---------------------------------------------------------------------------

describe('mapNarrationPlanToLive2DIntent', () => {
  it('returns noop intent for empty plan', () => {
    const intent = mapNarrationPlanToLive2DIntent({})

    expect(intent.motionTarget).toBeNull()
    expect(intent.parameterPatches).toEqual({})
    expect(intent.mouthOpen).toBeNull()
    expect(intent.microTriggerIntents).toEqual([])
    expect(intent.timing.duration).toBe(Infinity)
  })

  it('maps facialPreset to motionTarget when no motionPreset given', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'happy' })

    expect(intent.motionTarget).toEqual({ group: 'Happy', index: undefined, priority: 0 })
    expect(intent.originalFacialPreset).toBe('happy')
  })

  it('prefers motionPreset over facialPreset for motionTarget', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy',
      motionPreset: 'Think',
    })

    expect(intent.motionTarget).toEqual({ group: 'Think', index: undefined, priority: 0 })
    expect(intent.originalMotionPreset).toBe('Think')
    expect(intent.originalFacialPreset).toBe('happy')
  })

  it('does not map facialPreset when mapFacialPresetToMotion is false', () => {
    const intent = mapNarrationPlanToLive2DIntent(
      { facialPreset: 'happy' },
      { mapFacialPresetToMotion: false },
    )

    expect(intent.motionTarget).toBeNull()
    expect(intent.originalFacialPreset).toBe('happy')
  })
})

// ---------------------------------------------------------------------------
// parameter clamping
// ---------------------------------------------------------------------------

describe('parameter clamping', () => {
  it('clamps direct parameter patches to 0-1', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: {
        ParamEyeLOpen: 1.5, // should clamp to 1
        ParamMouthOpenY: -0.5, // should clamp to 0
        ParamAngleX: 2.0, // angle should clamp to 1
      },
    })

    expect(intent.parameterPatches.ParamEyeLOpen).toBe(1)
    expect(intent.parameterPatches.ParamMouthOpenY).toBe(0)
    expect(intent.parameterPatches.ParamAngleX).toBe(1)
  })

  it('passes through valid parameter values unchanged', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: {
        ParamEyeLOpen: 0.5,
        ParamAngleY: -0.5,
        ParamBreath: 0.8,
      },
    })

    expect(intent.parameterPatches.ParamEyeLOpen).toBe(0.5)
    expect(intent.parameterPatches.ParamAngleY).toBe(-0.5)
    expect(intent.parameterPatches.ParamBreath).toBe(0.8)
  })

  it('handles empty parameterPatches', () => {
    const intent = mapNarrationPlanToLive2DIntent({ parameterPatches: {} })
    expect(intent.parameterPatches).toEqual({})
  })
})

// ---------------------------------------------------------------------------
// mouthOpen mapping
// ---------------------------------------------------------------------------

describe('mouthOpen mapping', () => {
  it('passes through numeric mouthOpen directly', () => {
    const intent = mapNarrationPlanToLive2DIntent({ mouthOpen: 0.5 })
    expect(intent.mouthOpen).toBe(0.5)
  })

  it('clamps numeric mouthOpen to 0-1', () => {
    const over = mapNarrationPlanToLive2DIntent({ mouthOpen: 1.5 })
    expect(over.mouthOpen).toBe(1)

    const under = mapNarrationPlanToLive2DIntent({ mouthOpen: -0.2 })
    expect(under.mouthOpen).toBe(0)
  })

  it('returns baseline when amplitude is 0', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      mouthOpen: { baseline: 0.4, amplitude: 0, frequency: 2.0 },
    })

    expect(intent.mouthOpen).toBe(0.4)
  })

  it('returns baseline + amplitude * oscillation for mapping', () => {
    // At t=0, sin(0) = 0, so value = baseline
    const intent0 = mapNarrationPlanToLive2DIntent(
      { mouthOpen: { baseline: 0.5, amplitude: 0.3, frequency: 1.0 } },
      { notionalTimeMs: 0 },
    )
    expect(intent0.mouthOpen).toBe(0.5) // 0.5 + 0.3 * 0 = 0.5

    // At t=250ms, sin(π/2) = 1, so value = baseline + amplitude
    const intent250 = mapNarrationPlanToLive2DIntent(
      { mouthOpen: { baseline: 0.5, amplitude: 0.3, frequency: 1.0 } },
      { notionalTimeMs: 250 },
    )
    expect(intent250.mouthOpen).toBe(0.8) // 0.5 + 0.3 * 1 = 0.8

    // At t=500ms, sin(π) = 0, back to baseline
    const intent500 = mapNarrationPlanToLive2DIntent(
      { mouthOpen: { baseline: 0.5, amplitude: 0.3, frequency: 1.0 } },
      { notionalTimeMs: 500 },
    )
    expect(intent500.mouthOpen).toBe(0.5)
  })

  it('clamps mouthOpen result to 0-1 even with oscillation', () => {
    const intent = mapNarrationPlanToLive2DIntent(
      { mouthOpen: { baseline: 0.9, amplitude: 0.3, frequency: 1.0 } },
      { notionalTimeMs: 250 },
    )
    // 0.9 + 0.3 * 1 = 1.2, clamped to 1
    expect(intent.mouthOpen).toBe(1)
  })

  it('handles undefined mouthOpen', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(intent.mouthOpen).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// microTrigger mapping
// ---------------------------------------------------------------------------

describe('microTrigger mapping', () => {
  it('maps single microTrigger to intent', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'blink', intensity: 0.8 }],
    })

    expect(intent.microTriggerIntents).toHaveLength(1)
    expect(intent.microTriggerIntents[0]).toMatchObject({
      type: 'blink',
      intensity: 0.8,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
        { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
      ],
    })
  })

  it('applies timing defaults', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'blink' }],
    })

    expect(intent.microTriggerIntents[0]).toMatchObject({
      type: 'blink',
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
        { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
      ],
    })
  })

  it('applies custom timing', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{
        type: 'headNod',
        intensity: 0.6,
        timing: { delay: 100, duration: 500 },
      }],
    })

    expect(intent.microTriggerIntents[0]).toMatchObject({
      type: 'headNod',
      intensity: 0.6,
      delay: 100,
      duration: 500,
      parameterDeltas: [
        { paramId: 'ParamBodyAngleX', target: 0.3, peakDelta: 0.3 },
      ],
    })
  })

  it('clamps trigger intensity to 0-1', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'blink', intensity: 1.5 }],
    })

    expect(intent.microTriggerIntents[0].intensity).toBe(1)
  })

  it('handles multiple microTriggers', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [
        { type: 'blink' },
        { type: 'breath' },
        { type: 'eyeWide', intensity: 0.5 },
      ],
    })

    expect(intent.microTriggerIntents).toHaveLength(3)
    expect(intent.microTriggerIntents[0].type).toBe('blink')
    expect(intent.microTriggerIntents[1].type).toBe('breath')
    expect(intent.microTriggerIntents[2].type).toBe('eyeWide')
    expect(intent.microTriggerIntents[2].intensity).toBe(0.5)
  })

  it('handles empty microTriggers array', () => {
    const intent = mapNarrationPlanToLive2DIntent({ microTriggers: [] })
    expect(intent.microTriggerIntents).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// timing resolution
// ---------------------------------------------------------------------------

describe('timing resolution', () => {
  it('applies default timing when not specified', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    expect(intent.timing.duration).toBe(Infinity)
    expect(intent.timing.transitionIn).toBe(0)
    expect(intent.timing.transitionOut).toBe(0)
  })

  it('applies custom timing values', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      timing: { duration: 5000, transitionIn: 200, transitionOut: 300 },
    })

    expect(intent.timing.duration).toBe(5000)
    expect(intent.timing.transitionIn).toBe(200)
    expect(intent.timing.transitionOut).toBe(300)
  })

  it('partially applies timing (only some fields)', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      timing: { duration: 3000 },
    })

    expect(intent.timing.duration).toBe(3000)
    expect(intent.timing.transitionIn).toBe(0) // default
    expect(intent.timing.transitionOut).toBe(0) // default
  })
})

// ---------------------------------------------------------------------------
// applyIntentToParameters
// ---------------------------------------------------------------------------

describe('applyIntentToParameters', () => {
  it('merges parameter patches into existing params', () => {
    const existing = { angleX: 0, angleY: 0, leftEyeOpen: 1 }
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: { angleX: 0.5, rightEyeOpen: 0.8 },
    })

    const result = applyIntentToParameters(existing, intent)

    expect(result).toEqual({
      angleX: 0.5,
      angleY: 0,
      leftEyeOpen: 1,
      rightEyeOpen: 0.8,
    })
  })

  it('overrides existing params with patches', () => {
    const existing = { angleX: 0.3, leftEyeOpen: 0.5 }
    const intent = mapNarrationPlanToLive2DIntent({
      parameterPatches: { angleX: 0.7 },
    })

    const result = applyIntentToParameters(existing, intent)
    expect(result.angleX).toBe(0.7)
    expect(result.leftEyeOpen).toBe(0.5)
  })

  it('returns copy of existing when no patches', () => {
    const existing = { angleX: 0.3 }
    const intent = mapNarrationPlanToLive2DIntent({})

    const result = applyIntentToParameters(existing, intent)
    expect(result).toEqual({ angleX: 0.3 })
    expect(result).not.toBe(existing) // should be a new object
  })
})

// ---------------------------------------------------------------------------
// utility functions
// ---------------------------------------------------------------------------

describe('utility functions', () => {
  describe('intentHasMotionChange', () => {
    it('returns true when motionTarget is set', () => {
      const intent = mapNarrationPlanToLive2DIntent({ motionPreset: 'Happy' })
      expect(intentHasMotionChange(intent)).toBe(true)
    })

    it('returns false when motionTarget is null', () => {
      const intent = mapNarrationPlanToLive2DIntent({})
      expect(intentHasMotionChange(intent)).toBe(false)
    })
  })

  describe('intentHasMouthOpen', () => {
    it('returns true when mouthOpen is set', () => {
      const intent = mapNarrationPlanToLive2DIntent({ mouthOpen: 0.5 })
      expect(intentHasMouthOpen(intent)).toBe(true)
    })

    it('returns false when mouthOpen is null', () => {
      const intent = mapNarrationPlanToLive2DIntent({})
      expect(intentHasMouthOpen(intent)).toBe(false)
    })
  })

  describe('summarizeIntent', () => {
    it('returns "noop" for empty intent', () => {
      const intent = mapNarrationPlanToLive2DIntent({})
      expect(summarizeIntent(intent)).toBe('noop')
    })

    it('summarizes motion', () => {
      const intent = mapNarrationPlanToLive2DIntent({ motionPreset: 'Think' })
      expect(summarizeIntent(intent)).toContain('motion=Think')
    })

    it('summarizes mouth', () => {
      const intent = mapNarrationPlanToLive2DIntent({ mouthOpen: 0.5 })
      expect(summarizeIntent(intent)).toContain('mouth=0.50')
    })

    it('summarizes triggers count', () => {
      const intent = mapNarrationPlanToLive2DIntent({
        microTriggers: [{ type: 'blink' }, { type: 'breath' }],
      })
      expect(summarizeIntent(intent)).toContain('triggers=2')
    })

    it('summarizes patch count', () => {
      const intent = mapNarrationPlanToLive2DIntent({
        parameterPatches: { a: 1, b: 2, c: 3 },
      })
      expect(summarizeIntent(intent)).toContain('patches=3')
    })
  })
})

// ---------------------------------------------------------------------------
// mapNarrationScriptToLive2DIntents
// ---------------------------------------------------------------------------

describe('mapNarrationScriptToLive2DIntents', () => {
  it('maps array of plans to array of intents', () => {
    const script = [
      { facialPreset: 'happy' },
      { facialPreset: 'sad' },
      { motionPreset: 'Idle' },
    ]

    const intents = mapNarrationScriptToLive2DIntents(script)

    expect(intents).toHaveLength(3)
    expect(intents[0].motionTarget?.group).toBe('Happy')
    expect(intents[1].motionTarget?.group).toBe('Sad')
    expect(intents[2].motionTarget?.group).toBe('Idle')
  })

  it('passes options to each mapping', () => {
    const script = [
      { facialPreset: 'happy' },
      { facialPreset: 'surprised' },
    ]

    const intents = mapNarrationScriptToLive2DIntents(
      script,
      { mapFacialPresetToMotion: false },
    )

    // With mapFacialPresetToMotion=false, facialPreset should not drive motion
    expect(intents[0].motionTarget).toBeNull()
    expect(intents[1].motionTarget).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// full plan example
// ---------------------------------------------------------------------------

describe('full plan integration', () => {
  it('handles a complete narration plan', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy',
      motionPreset: 'Idle',
      mouthOpen: { baseline: 0.3, amplitude: 0.2, frequency: 1.5 },
      parameterPatches: {
        ParamAngleX: 0.1,
        ParamEyeLSmile: 0.8,
      },
      microTriggers: [
        { type: 'blink', timing: { delay: 100, duration: 200 } },
        { type: 'breath', intensity: 0.5 },
      ],
      timing: { duration: 10000, transitionIn: 300, transitionOut: 500 },
    })

    // Motion
    expect(intent.motionTarget).toEqual({ group: 'Idle', index: undefined, priority: 0 })

    // Parameter patches
    expect(intent.parameterPatches.ParamAngleX).toBe(0.1)
    expect(intent.parameterPatches.ParamEyeLSmile).toBe(0.8)

    // Mouth
    expect(intent.mouthOpen).not.toBeNull()
    expect(typeof intent.mouthOpen).toBe('number')

    // Triggers
    expect(intent.microTriggerIntents).toHaveLength(2)
    expect(intent.microTriggerIntents[0].type).toBe('blink')
    expect(intent.microTriggerIntents[0].delay).toBe(100)
    expect(intent.microTriggerIntents[1].type).toBe('breath')
    expect(intent.microTriggerIntents[1].intensity).toBe(0.5)

    // Timing
    expect(intent.timing.duration).toBe(10000)
    expect(intent.timing.transitionIn).toBe(300)
    expect(intent.timing.transitionOut).toBe(500)

    // Original values preserved
    expect(intent.originalFacialPreset).toBe('happy')
    expect(intent.originalMotionPreset).toBe('Idle')
  })
})

// ---------------------------------------------------------------------------
// facialPreset -> parameterPatches
// ---------------------------------------------------------------------------

describe('facialPreset parameter patches', () => {
  it('happy preset produces eyebrow, eye, mouth, and cheek patches', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'happy' })

    // Eyebrows
    expect(intent.parameterPatches.leftEyebrowAngle).toBeCloseTo(0.75)
    expect(intent.parameterPatches.rightEyebrowAngle).toBeCloseTo(0.75)
    expect(intent.parameterPatches.leftEyebrowForm).toBeCloseTo(0.65)
    expect(intent.parameterPatches.rightEyebrowForm).toBeCloseTo(0.65)
    expect(intent.parameterPatches.leftEyebrowY).toBeCloseTo(0.55)
    expect(intent.parameterPatches.rightEyebrowY).toBeCloseTo(0.55)
    // Eyes
    expect(intent.parameterPatches.leftEyeOpen).toBeCloseTo(0.85)
    expect(intent.parameterPatches.rightEyeOpen).toBeCloseTo(0.85)
    expect(intent.parameterPatches.leftEyeSmile).toBeCloseTo(0.9)
    expect(intent.parameterPatches.rightEyeSmile).toBeCloseTo(0.9)
    // Mouth & cheek
    expect(intent.parameterPatches.mouthForm).toBeCloseTo(0.85)
    expect(intent.parameterPatches.mouthOpen).toBeCloseTo(0.15)
    expect(intent.parameterPatches.cheek).toBeCloseTo(0.35)
    // Body
    expect(intent.parameterPatches.bodyAngleZ).toBeCloseTo(0.05)
  })

  it('sad preset produces drooped brows and downward mouth', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'sad' })

    expect(intent.parameterPatches.leftEyebrowAngle).toBeCloseTo(0.25)
    expect(intent.parameterPatches.rightEyebrowAngle).toBeCloseTo(0.25)
    expect(intent.parameterPatches.leftEyeOpen).toBeCloseTo(0.45)
    expect(intent.parameterPatches.rightEyeOpen).toBeCloseTo(0.45)
    expect(intent.parameterPatches.mouthForm).toBeCloseTo(0.2)
    expect(intent.parameterPatches.cheek).toBeCloseTo(0)
  })

  it('surprised preset produces wide-open eyes and rounded mouth', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'surprised' })

    expect(intent.parameterPatches.leftEyeOpen).toBe(1.0)
    expect(intent.parameterPatches.rightEyeOpen).toBe(1.0)
    expect(intent.parameterPatches.mouthOpen).toBeCloseTo(0.6)
    expect(intent.parameterPatches.leftEyebrowY).toBeCloseTo(0.8)
    expect(intent.parameterPatches.rightEyebrowY).toBeCloseTo(0.8)
  })

  it('angry preset produces furrowed brows and narrowed eyes', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'angry' })

    expect(intent.parameterPatches.leftEyebrowAngle).toBeCloseTo(0.3)
    expect(intent.parameterPatches.rightEyebrowAngle).toBeCloseTo(0.3)
    expect(intent.parameterPatches.leftEyebrowLR).toBeCloseTo(0.6)
    expect(intent.parameterPatches.rightEyebrowLR).toBeCloseTo(0.6)
    expect(intent.parameterPatches.leftEyeOpen).toBeCloseTo(0.55)
    expect(intent.parameterPatches.rightEyeOpen).toBeCloseTo(0.55)
    expect(intent.parameterPatches.mouthForm).toBeCloseTo(0.15)
  })

  it('awkward preset produces asymmetric slight tilt with blush', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'awkward' })

    expect(intent.parameterPatches.cheek).toBeCloseTo(0.4)
    expect(intent.parameterPatches.bodyAngleY).toBeCloseTo(0.08)
    expect(intent.parameterPatches.bodyAngleZ).toBeCloseTo(0.1)
    expect(intent.parameterPatches.leftEyeSmile).toBeCloseTo(0.2)
    expect(intent.parameterPatches.rightEyeSmile).toBeCloseTo(0.2)
  })

  it('is case-insensitive for facial preset names', () => {
    const intent1 = mapNarrationPlanToLive2DIntent({ facialPreset: 'HAPPY' })
    const intent2 = mapNarrationPlanToLive2DIntent({ facialPreset: 'Happy' })

    expect(intent1.parameterPatches.leftEyeSmile).toBeCloseTo(0.9)
    expect(intent2.parameterPatches.leftEyeSmile).toBeCloseTo(0.9)
  })

  it('returns empty patches for unknown facial preset', () => {
    const intent = mapNarrationPlanToLive2DIntent({ facialPreset: 'notapreset' })

    // Should have no preset patches; just motionTarget from fallback
    expect(Object.keys(intent.parameterPatches).filter(k => !k.startsWith('Param'))).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// microTrigger parameter deltas
// ---------------------------------------------------------------------------

describe('microTrigger parameter deltas', () => {
  it('blink produces eye-open deltas', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'blink' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
    ])
  })

  it('eyeWide produces eye-open and brow deltas', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'eyeWide' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamEyeLOpen', target: 1.0, peakDelta: 0.3 },
      { paramId: 'ParamEyeROpen', target: 1.0, peakDelta: 0.3 },
      { paramId: 'ParamBrowLY', target: 0.85, peakDelta: 0.35 },
      { paramId: 'ParamBrowRY', target: 0.85, peakDelta: 0.35 },
    ])
  })

  it('headNod produces bodyAngleX delta', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'headNod' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamBodyAngleX', target: 0.3, peakDelta: 0.3 },
    ])
  })

  it('headShake produces bodyAngleY delta', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'headShake' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamBodyAngleY', target: 0.25, peakDelta: 0.5 },
    ])
  })

  it('breath produces breath param delta', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'breath' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamBreath', target: 0.8, peakDelta: 0.5 },
    ])
  })

  it('cheekPuff produces cheek delta', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'cheekPuff' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamCheek', target: 1.0, peakDelta: 0.7 },
    ])
  })

  it('browRaise produces eyebrow Y deltas', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'browRaise' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamBrowLY', target: 0.9, peakDelta: 0.4 },
      { paramId: 'ParamBrowRY', target: 0.9, peakDelta: 0.4 },
    ])
  })

  it('mouthSmile produces eyeSmile and mouthForm deltas', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'mouthSmile' }],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamEyeLSmile', target: 0.9, peakDelta: 0.5 },
      { paramId: 'ParamEyeRSmile', target: 0.9, peakDelta: 0.5 },
      { paramId: 'ParamMouthForm', target: 0.9, peakDelta: 0.4 },
    ])
  })

  it('unknown microTrigger type falls back to blink deltas', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [{ type: 'unknownType' as any }],
    })

    // Falls back to blink
    expect(intent.microTriggerIntents[0].type).toBe('blink')
    expect(intent.microTriggerIntents[0].parameterDeltas).toEqual([
      { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
    ])
  })

  it('multiple triggers each have their own deltas', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [
        { type: 'blink' },
        { type: 'browRaise' },
        { type: 'breath' },
      ],
    })

    expect(intent.microTriggerIntents[0].parameterDeltas).toHaveLength(2) // blink
    expect(intent.microTriggerIntents[1].parameterDeltas).toHaveLength(2) // browRaise
    expect(intent.microTriggerIntents[2].parameterDeltas).toHaveLength(1) // breath
  })
})

// ---------------------------------------------------------------------------
// Override priority
// ---------------------------------------------------------------------------

describe('override priority', () => {
  it('explicit parameterPatches win over facialPreset-derived patches', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy',
      parameterPatches: {
        leftEyeOpen: 0.2, // override preset's 0.85
        ParamAngleX: 0.5,
      },
    })

    // Explicit patch wins
    expect(intent.parameterPatches.leftEyeOpen).toBeCloseTo(0.2)
    // Preset values kept for other keys
    expect(intent.parameterPatches.leftEyeSmile).toBeCloseTo(0.9)
    // Additional explicit patch applied
    expect(intent.parameterPatches.ParamAngleX).toBeCloseTo(0.5)
  })

  it('explicit motionPreset wins over facialPreset-derived motion', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy',
      motionPreset: 'Think',
    })

    expect(intent.motionTarget?.group).toBe('Think')
    expect(intent.originalFacialPreset).toBe('happy')
    expect(intent.originalMotionPreset).toBe('Think')
  })

  it('explicit numeric mouthOpen wins over preset mouth patch', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'sad', // sad preset has mouthForm=0.2, mouthOpen=0.1
      mouthOpen: 0.8, // explicit numeric overrides the preset mouthOpen
    })

    // explicit numeric mouthOpen wins
    expect(intent.mouthOpen).toBeCloseTo(0.8)
    // preset's mouthOpen patch should be overridden to the explicit value
    expect(intent.parameterPatches.mouthOpen).toBeCloseTo(0.8)
    // other sad preset values kept
    expect(intent.parameterPatches.leftEyebrowAngle).toBeCloseTo(0.25)
  })

  it('mouthOpen mapping (non-number) does NOT override preset mouthOpen patch', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy', // happy preset has mouthOpen=0.15
      mouthOpen: { baseline: 0.6, amplitude: 0.2, frequency: 1.0 },
    })

    // mouthOpen mapping resolved to a value, applied to mouthOpen field
    expect(intent.mouthOpen).not.toBeNull()
    // But since it's not an explicit number, the preset's mouthOpen patch is kept
    // (resolveMouthOpen handles the mapping, and since it's a mapping not a number,
    // we don't override the preset patch in parameterPatches)
    // The mouthOpen field carries the resolved value separately.
    expect(intent.parameterPatches.mouthOpen).toBeCloseTo(0.15) // preset kept
  })
})
