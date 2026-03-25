/**
 * Micro-Trigger Timeline Simulation
 *
 * ## Purpose
 *
 * This module provides **pure, dormant** timeline simulation for `MicroTriggerIntent`s.
 * Given an array of micro-trigger intents and an elapsed time (ms since the plan
 * was activated), it returns the active parameter deltas and their interpolated
 * values at that point in time.
 *
 * It is designed to be consumed by a future `motion-manager` plugin, but makes
 * no assumptions about the actual runtime — it is purely mathematical.
 *
 * ## Trigger Lifecycle
 *
 * Each `MicroTriggerIntent` has:
 * - `delay` (ms) — wait before the trigger begins
 * - `duration` (ms) — how long the animation lasts
 * - `intensity` (0-1) — scales the effective target value
 * - `parameterDeltas[]` — each with `paramId`, `target` (0-1 normalized), `peakDelta`
 *
 * **Timeline phases:**
 * ```
 * |----delay----|---duration---|---expired---|
 *              ^start          ^end         ^now
 * ```
 *
 * - **delay phase** (elapsed < delay): no effect
 * - **active phase** (delay <= elapsed < delay + duration): interpolate toward target
 * - **expired phase** (elapsed >= delay + duration): no effect (reversed/restored)
 *
 * ## Interpolation
 *
 * Within the active phase, we use **ease-out quad** (`1 - (1 - t)^2`) to animate
 * from the model's current value toward the trigger's `target` value.
 *
 * The actual applied value is:
 * ```
 * currentValue = baseline + (target - baseline) * easeOutQuad(progress)
 * ```
 *
 * Where:
 * - `baseline` = the value before the trigger fired (passed in at resolution time)
 * - `progress` = `(elapsed - delay) / duration` clamped to [0, 1]
 * - `target` = `delta.target + (delta.peakDelta * intensity)` capped at the 0-1 range
 *
 * ## Relationship to motion-manager Plugin System
 *
 * The `motion-manager.ts` `MotionManagerPlugin` system runs every frame via
 * `hookUpdate(model, now)`. A future micro-trigger plugin would:
 *
 * 1. Receive `MicroTriggerIntent[]` from the current `Live2DControlIntent`
 * 2. Track per-trigger elapsed time (`now - triggerStartTime`)
 * 3. Call `computeTimelineState(intents, elapsedMs, currentModelValues)` each frame
 * 4. Apply `activeDeltas` via `model.setParameterValueById(paramId, value)`
 * 5. After `delay + duration`, restore original values or let them decay
 *
 * This module is the mathematical core — it handles steps 2-3.
 * The actual `setParameterValueById` call is the runtime's responsibility.
 *
 * ## Usage
 *
 * ```ts
 * import { computeTimelineState } from './micro-trigger-timeline'
 *
 * // In a motion-manager plugin (future):
 * const state = computeTimelineState(intent.microTriggerIntents, elapsedMs, {
 *   ParamEyeLOpen: model.getParameterValueById('ParamEyeLOpen'),
 *   ParamEyeROpen: model.getParameterValueById('ParamEyeROpen'),
 * })
 *
 * for (const delta of state.activeDeltas) {
 *   model.setParameterValueById(delta.paramId, delta.currentValue)
 * }
 * ```
 */

import type {
  Live2DControlIntent,
  MicroTriggerIntent,
} from './live2d-control-intent'

// ---------------------------------------------------------------------------
// Output types
// ---------------------------------------------------------------------------

/**
 * The state of a single parameter within a single trigger at a given elapsed time.
 */
export interface TimelineParameterState {
  /** Raw Cubism parameter ID (e.g., `ParamEyeLOpen`) */
  paramId: string
  /** Current animated value (0-1 normalized) */
  currentValue: number
  /**
   * Progress through the trigger's active phase, 0-1.
   * 0 = just started, 1 = fully reached target.
   */
  progress: number
  /** Whether this trigger is in its active (interpolating) phase */
  isActive: boolean
  /** Whether this trigger has passed its active window */
  isExpired: boolean
}

/**
 * The computed state of all micro-triggers at a given elapsed time.
 */
export interface MicroTriggerTimelineState {
  /**
   * Map from trigger type to array of parameter states for that trigger.
   * Only includes triggers that have at least one active or expired parameter.
   */
  triggerStates: Map<MicroTriggerIntent['type'], TimelineParameterState[]>

  /**
   * Flat list of all currently-active parameter deltas, ready for application.
   * These are sorted by trigger priority (first trigger wins for each paramId
   * if there is a conflict; later triggers in the array override earlier ones).
   */
  activeDeltas: ActiveDelta[]
}

/**
 * A single parameter delta that is currently active and should be applied.
 */
export interface ActiveDelta {
  /** Raw Cubism parameter ID */
  paramId: string
  /** The trigger type that produced this delta */
  triggerType: MicroTriggerIntent['type']
  /** The current interpolated value (0-1) */
  currentValue: number
  /** The target value being interpolated toward */
  targetValue: number
  /** Progress 0-1 within the active phase */
  progress: number
  /** The intensity scaling factor used */
  intensity: number
}

// ---------------------------------------------------------------------------
// Easing functions
// ---------------------------------------------------------------------------

/** Ease-out quad: `1 - (1 - t)^2` */
function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t)
}

/** Clamp a value to [0, 1] */
function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

// ---------------------------------------------------------------------------
// Per-trigger state computation
// ---------------------------------------------------------------------------

/**
 * Computes the interpolated parameter value for a single trigger at a given elapsed time.
 *
 * @param trigger - The micro-trigger intent
 * @param elapsedMs - Time elapsed since the plan was activated (ms)
 * @param baselineValues - Current model parameter values (before this trigger fires)
 * @param intensity - Additional intensity scale (0-1) to apply on top of the trigger's own intensity
 */
function computeTriggerState(
  trigger: MicroTriggerIntent,
  elapsedMs: number,
  baselineValues: Record<string, number>,
  intensity?: number,
): TimelineParameterState[] {
  const { delay, duration, parameterDeltas, intensity: triggerIntensity } = trigger
  const effectiveIntensity = clamp01((intensity ?? 1) * triggerIntensity)

  // Intensity of 0 means the trigger has no effect
  if (effectiveIntensity === 0)
    return []

  const totalDuration = delay + duration
  const isExpired = elapsedMs >= totalDuration
  const isActive = elapsedMs >= delay && elapsedMs < totalDuration

  if (isExpired) {
    // Trigger has completed; no active contribution
    return []
  }

  if (!isActive) {
    // In delay phase; not yet active
    return parameterDeltas.map(delta => ({
      paramId: delta.paramId,
      currentValue: baselineValues[delta.paramId] ?? 0,
      progress: 0,
      isActive: false,
      isExpired: false,
    }))
  }

  // Active phase: interpolate toward target
  const rawProgress = (elapsedMs - delay) / duration
  const progress = clamp01(rawProgress)
  const easedProgress = easeOutQuad(progress)

  return parameterDeltas.map((delta) => {
    const baseline = baselineValues[delta.paramId] ?? 0
    // Interpolate from baseline toward target * intensity using ease-out quad
    const finalTarget = delta.target * effectiveIntensity
    const currentValue = baseline + (finalTarget - baseline) * easedProgress

    return {
      paramId: delta.paramId,
      currentValue: clamp01(currentValue),
      progress,
      isActive: true,
      isExpired: false,
    }
  })
}

// ---------------------------------------------------------------------------
// Main timeline computation
// ---------------------------------------------------------------------------

/**
 * Computes the timeline state for an array of micro-trigger intents at a given
 * elapsed time.
 *
 * This is a **pure function** — given the same inputs it always returns the
 * same output, making it easy to test and reason about.
 *
 * @param intents - Array of micro-trigger intents (from a Live2DControlIntent)
 * @param elapsedMs - Time elapsed since the parent plan was activated (ms)
 * @param baselineValues - Current model parameter values (keys are Cubism IDs)
 *   Defaults to all-zero if a parameter is not present.
 * @returns The computed timeline state
 *
 * @example
 * ```ts
 * const state = computeTimelineState(
 *   intent.microTriggerIntents,
 *   150, // 150ms elapsed since plan activated
 *   {
 *     ParamEyeLOpen: 1.0,
 *     ParamEyeROpen: 1.0,
 *     ParamBodyAngleX: 0,
 *   }
 * )
 *
 * for (const delta of state.activeDeltas) {
 *   model.setParameterValueById(delta.paramId, delta.currentValue)
 * }
 * ```
 */
export function computeTimelineState(
  intents: MicroTriggerIntent[],
  elapsedMs: number,
  baselineValues: Record<string, number> = {},
): MicroTriggerTimelineState {
  if (intents.length === 0) {
    return { triggerStates: new Map(), activeDeltas: [] }
  }

  const triggerStates = new Map<MicroTriggerIntent['type'], TimelineParameterState[]>()
  const activeDeltas: ActiveDelta[] = []

  for (const intent of intents) {
    const states = computeTriggerState(intent, elapsedMs, baselineValues)
    triggerStates.set(intent.type, states)

    for (const state of states) {
      if (state.isActive) {
        const delta = intent.parameterDeltas.find(d => d.paramId === state.paramId)
        if (delta) {
          activeDeltas.push({
            paramId: state.paramId,
            triggerType: intent.type,
            currentValue: state.currentValue,
            targetValue: delta.target * clamp01(intent.intensity),
            progress: state.progress,
            intensity: intent.intensity,
          })
        }
      }
    }
  }

  return { triggerStates, activeDeltas }
}

/**
 * A simpler version of `computeTimelineState` that returns only the active
 * deltas for a single trigger type, useful for testing or debugging one trigger.
 */
export function computeSingleTriggerState(
  trigger: MicroTriggerIntent,
  elapsedMs: number,
  baselineValues: Record<string, number> = {},
): TimelineParameterState[] {
  return computeTriggerState(trigger, elapsedMs, baselineValues)
}

// ---------------------------------------------------------------------------
// Intent-level helpers
// ---------------------------------------------------------------------------

/**
 * Computes the timeline state from a Live2DControlIntent's microTriggerIntents.
 * Convenience wrapper around `computeTimelineState`.
 */
export function computeIntentTimeline(
  intent: Live2DControlIntent,
  elapsedMs: number,
  baselineValues: Record<string, number> = {},
): MicroTriggerTimelineState {
  return computeTimelineState(intent.microTriggerIntents, elapsedMs, baselineValues)
}

/**
 * Returns all parameter IDs that are affected by any micro-trigger in the intents.
 * Useful for determining which model parameters need to be sampled before
 * calling `computeTimelineState`.
 */
export function allTriggeredParamIds(intents: MicroTriggerIntent[]): string[] {
  const seen = new Set<string>()
  for (const intent of intents) {
    for (const delta of intent.parameterDeltas) {
      seen.add(delta.paramId)
    }
  }
  return Array.from(seen)
}
