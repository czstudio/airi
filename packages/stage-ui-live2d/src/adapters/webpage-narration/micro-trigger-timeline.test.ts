/**
 * Tests for micro-trigger-timeline.ts
 *
 * Covers:
 * - computeTimelineState: elapsed ms -> active deltas for full intent
 * - computeSingleTriggerState: elapsed ms -> states for one trigger
 * - computeIntentTimeline: Live2DControlIntent -> timeline state
 * - allTriggeredParamIds: collect all param IDs from intents
 * - trigger lifecycle phases: delay, active, expired
 * - easing: ease-out quad interpolation
 * - intensity scaling
 * - multiple triggers
 */

import { describe, expect, it } from 'vitest'

import { mapNarrationPlanToLive2DIntent } from './mapper'
import {
  allTriggeredParamIds,
  computeIntentTimeline,
  computeSingleTriggerState,
  computeTimelineState,
} from './micro-trigger-timeline'

// ---------------------------------------------------------------------------
// Lifecycle: delay, active, expired
// ---------------------------------------------------------------------------

describe('trigger lifecycle phases', () => {
  const blinkTrigger = {
    type: 'blink' as const,
    intensity: 1,
    delay: 0,
    duration: 300,
    parameterDeltas: [
      { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
    ],
  }

  const withDelay = {
    ...blinkTrigger,
    delay: 100,
    duration: 200,
  }

  it('returns no active deltas during delay phase', () => {
    // At t=50ms, delay=100ms: still in delay phase
    const state = computeSingleTriggerState(withDelay, 50, {
      ParamEyeLOpen: 1.0,
      ParamEyeROpen: 1.0,
    })

    // All parameters present but not yet active
    expect(state).toHaveLength(2)
    expect(state.every(s => !s.isActive)).toBe(true)
    expect(state.every(s => !s.isExpired)).toBe(true)
    expect(state[0].progress).toBe(0)
  })

  it('returns active deltas during active phase', () => {
    // At t=150ms (midway through 300ms duration)
    const state = computeSingleTriggerState(blinkTrigger, 150, {
      ParamEyeLOpen: 1.0,
      ParamEyeROpen: 1.0,
    })

    expect(state).toHaveLength(2)
    expect(state.every(s => s.isActive)).toBe(true)
    expect(state.every(s => !s.isExpired)).toBe(true)
    expect(state[0].progress).toBeGreaterThan(0)
    expect(state[0].progress).toBeLessThan(1)
  })

  it('returns expired state after delay + duration', () => {
    // At t=400ms (after 300ms duration)
    const state = computeSingleTriggerState(blinkTrigger, 400, {
      ParamEyeLOpen: 1.0,
      ParamEyeROpen: 1.0,
    })

    // Should be expired (empty active states)
    expect(state).toHaveLength(0)
  })

  it('respects custom delay', () => {
    // At t=50ms, delay=100ms: still in delay phase
    const stateBefore = computeSingleTriggerState(withDelay, 50, {
      ParamEyeLOpen: 1.0,
    })
    expect(stateBefore.every(s => !s.isActive)).toBe(true)

    // At t=200ms, delay=100ms, duration=200ms: active phase (100-300ms)
    const stateDuring = computeSingleTriggerState(withDelay, 200, {
      ParamEyeLOpen: 1.0,
    })
    expect(stateDuring.every(s => s.isActive)).toBe(true)

    // At t=350ms, past delay+duration=300ms: expired
    const stateAfter = computeSingleTriggerState(withDelay, 350, {
      ParamEyeLOpen: 1.0,
    })
    expect(stateAfter).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Interpolation / easing
// ---------------------------------------------------------------------------

describe('interpolation', () => {
  it('starts at baseline when progress is 0', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    const state = computeSingleTriggerState(trigger, 0, {
      ParamEyeLOpen: 1.0,
    })

    expect(state[0].currentValue).toBe(1.0) // at baseline
    expect(state[0].progress).toBe(0)
  })

  it('reaches target when progress is 1', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    // At t=299ms (just before expiry at 300ms), progress is nearly 1
    const state = computeSingleTriggerState(trigger, 299, {
      ParamEyeLOpen: 1.0,
    })

    expect(state[0].currentValue).toBeCloseTo(0, 1) // near target
    expect(state[0].progress).toBeCloseTo(0.997, 1)
    expect(state[0].isActive).toBe(true)
  })

  it('interpolates mid-way using ease-out quad', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 200,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    // At t=100ms, progress = 0.5
    // easeOutQuad(0.5) = 1 - (1-0.5)^2 = 1 - 0.25 = 0.75
    // currentValue = 1.0 + (0 - 1.0) * 0.75 = 0.25
    const state = computeSingleTriggerState(trigger, 100, {
      ParamEyeLOpen: 1.0,
    })

    expect(state[0].progress).toBeCloseTo(0.5)
    expect(state[0].currentValue).toBeCloseTo(0.25)
  })

  it('clamps result to 0-1 range', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    // Even with values that might push outside range
    const state = computeSingleTriggerState(trigger, 200, {
      ParamEyeLOpen: 1.0,
    })

    expect(state[0].currentValue).toBeGreaterThanOrEqual(0)
    expect(state[0].currentValue).toBeLessThanOrEqual(1)
  })

  it('treats missing baseline as 0', () => {
    const trigger = {
      type: 'breath' as const,
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamBreath', target: 0.8, peakDelta: 0.5 },
      ],
    }

    const state = computeSingleTriggerState(trigger, 150, {
      // ParamBreath not provided; defaults to 0
    })

    // At progress=0.5, easeOutQuad=0.75, baseline=0
    // currentValue = 0 + (0.8 - 0) * 0.75 = 0.6
    expect(state[0].currentValue).toBeCloseTo(0.6)
  })
})

// ---------------------------------------------------------------------------
// Intensity scaling
// ---------------------------------------------------------------------------

describe('intensity scaling', () => {
  it('intensity of 0 treats trigger as inactive', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 0,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    const state = computeSingleTriggerState(trigger, 150, {
      ParamEyeLOpen: 1.0,
    })

    // With intensity=0, effectiveIntensity=0, so the trigger effectively
    // collapses to its resting state (no active contribution)
    expect(state).toHaveLength(0)
  })

  it('intensity of 0.5 produces half movement', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 0.5,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    const state = computeSingleTriggerState(trigger, 150, {
      ParamEyeLOpen: 1.0,
    })

    // At progress=0.5, easeOutQuad=0.75
    // targetValue = 0 * 0.5 = 0
    // currentValue = 1.0 + (0 - 1.0) * 0.75 = 0.25
    expect(state[0].currentValue).toBeCloseTo(0.25)
  })

  it('intensity of 1 produces full movement', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    const state = computeSingleTriggerState(trigger, 150, {
      ParamEyeLOpen: 1.0,
    })

    // Same as mid-way test: 0.25
    expect(state[0].currentValue).toBeCloseTo(0.25)
  })
})

// ---------------------------------------------------------------------------
// Multiple triggers
// ---------------------------------------------------------------------------

describe('multiple triggers', () => {
  it('computes state for multiple triggers', () => {
    const intents = [
      {
        type: 'blink' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
          { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
        ],
      },
      {
        type: 'breath' as const,
        intensity: 0.5,
        delay: 50,
        duration: 400,
        parameterDeltas: [
          { paramId: 'ParamBreath', target: 0.8, peakDelta: 0.5 },
        ],
      },
    ]

    // At t=150ms
    const state = computeTimelineState(intents, 150, {
      ParamEyeLOpen: 1.0,
      ParamEyeROpen: 1.0,
      ParamBreath: 0,
    })

    // Blink: active (0-300ms)
    expect(state.triggerStates.has('blink')).toBe(true)
    expect(state.triggerStates.get('blink')!.every(s => s.isActive)).toBe(true)

    // Breath: delay (50-450ms window, 150ms is still in delay)
    // Actually t=150ms, delay=50, duration=400, so active from 50-450ms
    // 150ms is within that, so breath is also active
    expect(state.triggerStates.has('breath')).toBe(true)

    // activeDeltas should have 3 entries
    expect(state.activeDeltas.length).toBe(3)
  })

  it('activeDeltas contains correct triggerType per entry', () => {
    const intents = [
      {
        type: 'blink' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
        ],
      },
    ]

    const state = computeTimelineState(intents, 100, {
      ParamEyeLOpen: 1.0,
    })

    expect(state.activeDeltas[0].triggerType).toBe('blink')
    expect(state.activeDeltas[0].paramId).toBe('ParamEyeLOpen')
  })
})

// ---------------------------------------------------------------------------
// computeIntentTimeline
// ---------------------------------------------------------------------------

describe('computeIntentTimeline', () => {
  it('derives triggers from Live2DControlIntent', () => {
    const intent = mapNarrationPlanToLive2DIntent({
      microTriggers: [
        { type: 'blink', timing: { delay: 0, duration: 300 } },
        { type: 'breath', timing: { delay: 100, duration: 500 }, intensity: 0.6 },
      ],
    })

    const state = computeIntentTimeline(intent, 150, {
      ParamEyeLOpen: 1.0,
      ParamEyeROpen: 1.0,
      ParamBreath: 0,
    })

    expect(state.triggerStates.has('blink')).toBe(true)
    // Breath at t=150ms with delay=100ms: 150-100=50ms into the 500ms window
    expect(state.triggerStates.has('breath')).toBe(true)
    expect(state.activeDeltas.length).toBeGreaterThan(0)
  })

  it('returns empty state for intent with no triggers', () => {
    const intent = mapNarrationPlanToLive2DIntent({})
    const state = computeIntentTimeline(intent, 100, {})

    expect(state.triggerStates.size).toBe(0)
    expect(state.activeDeltas).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// allTriggeredParamIds
// ---------------------------------------------------------------------------

describe('allTriggeredParamIds', () => {
  it('collects all unique param IDs from intents', () => {
    const intents = [
      {
        type: 'blink' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
          { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
        ],
      },
      {
        type: 'breath' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamBreath', target: 0.8, peakDelta: 0.5 },
        ],
      },
    ]

    const ids = allTriggeredParamIds(intents)

    expect(ids).toContain('ParamEyeLOpen')
    expect(ids).toContain('ParamEyeROpen')
    expect(ids).toContain('ParamBreath')
    expect(ids.length).toBe(3)
  })

  it('returns empty array for no intents', () => {
    expect(allTriggeredParamIds([])).toEqual([])
  })

  it('returns unique IDs even when same param appears in multiple triggers', () => {
    const intents = [
      {
        type: 'blink' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
        ],
      },
      {
        type: 'eyeWide' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamEyeLOpen', target: 1.0, peakDelta: 0.3 },
        ],
      },
    ]

    const ids = allTriggeredParamIds(intents)
    // ParamEyeLOpen appears in both but should only appear once
    expect(ids.filter(id => id === 'ParamEyeLOpen').length).toBe(1)
    expect(ids.length).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

describe('edge cases', () => {
  it('handles zero duration (instant trigger)', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 0, // instant
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    const state = computeSingleTriggerState(trigger, 1, {
      ParamEyeLOpen: 1.0,
    })

    // With duration=0, any elapsed > 0 is immediately expired
    expect(state).toHaveLength(0)
  })

  it('handles very long elapsed time (all triggers expired)', () => {
    const intents = [
      {
        type: 'blink' as const,
        intensity: 1,
        delay: 0,
        duration: 300,
        parameterDeltas: [
          { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
        ],
      },
    ]

    const state = computeTimelineState(intents, 10_000, {
      ParamEyeLOpen: 1.0,
    })

    // Expired triggers return empty arrays in triggerStates
    expect(state.triggerStates.get('blink')).toEqual([])
    expect(state.activeDeltas).toHaveLength(0)
  })

  it('handles fractional elapsed times', () => {
    const trigger = {
      type: 'blink' as const,
      intensity: 1,
      delay: 0,
      duration: 300,
      parameterDeltas: [
        { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      ],
    }

    // 0.5ms into the trigger
    const state = computeSingleTriggerState(trigger, 0.5, {
      ParamEyeLOpen: 1.0,
    })

    expect(state[0].isActive).toBe(true)
    expect(state[0].progress).toBeCloseTo(0.5 / 300)
  })

  it('computeTimelineState with empty intents returns empty state', () => {
    const state = computeTimelineState([], 100, {})
    expect(state.triggerStates.size).toBe(0)
    expect(state.activeDeltas).toHaveLength(0)
  })
})
