/**
 * Pure mapper: WebpageNarrationPlan -> Live2DControlIntent
 *
 * This module contains the core adapter logic that transforms a webpage
 * narration/performance plan into normalized Live2D control intents.
 *
 * The mapper is pure (no side effects, no Vue reactivity) for easy testing.
 *
 * ## Usage
 * ```ts
 * import { mapNarrationPlanToLive2DIntent } from './mapper'
 *
 * const intent = mapNarrationPlanToLive2DIntent({
 *   facialPreset: 'happy',
 *   motionPreset: 'Idle',
 *   mouthOpen: 0.5,
 * })
 * // -> Live2DControlIntent ready for application
 * ```
 *
 * ## Future Hook Points
 * - **Stage.vue**: Would intercept special tokens / speech markers and convert them to plans
 * - **Model.vue**: Would apply `intent.parameterPatches` via modelParameters store,
 *   call `setMotion(intent.motionTarget)` on currentMotion change,
 *   and pipe `intent.mouthOpen` into the lipsync loop
 * - **motion-manager.ts**: Would register a pre/post plugin to handle `intent.microTriggerIntents`
 */

import type { Emotion } from '../../constants/emotions'
import type {
  Live2DControlIntent,
  MicroTriggerIntent,
  MicroTriggerIntentType,
  MicroTriggerParameterDelta,
  MotionTarget,
  ParameterPatches,
} from './live2d-control-intent'
import type {
  NarrationScript,
  WebpageNarrationPlan,
} from './types'

import { EMOTION_EmotionMotionName_value } from '../../constants/emotions'
import {
  DEFAULT_TIMING,
  FACIAL_PRESET_PATCHES,
  MICRO_TRIGGER_DELTAS,
  PARAM_CLAMP,
} from './live2d-control-intent'

// ---------------------------------------------------------------------------
// Emotion -> Motion mapping (reuse existing constants)
// ---------------------------------------------------------------------------

/**
 * Maps an emotion name to its corresponding motion group name.
 * Falls back to 'Idle' (neutral) if not found.
 */
export function mapEmotionToMotionGroup(emotionName: string): string {
  const emotion = emotionName as Emotion
  if (emotion in EMOTION_EmotionMotionName_value) {
    return EMOTION_EmotionMotionName_value[emotion] ?? 'Idle'
  }
  // Fallback: try case-insensitive match
  const lower = emotionName.toLowerCase()
  for (const [key, value] of Object.entries(EMOTION_EmotionMotionName_value)) {
    if (key.toLowerCase() === lower)
      return value ?? 'Idle'
  }
  return 'Idle'
}

/**
 * Maps a facial preset string to a resolved motion target.
 */
function resolveMotionTarget(motionPreset?: string): MotionTarget | null {
  if (!motionPreset)
    return null

  return {
    group: motionPreset,
    index: undefined,
    priority: 0,
  }
}

// ---------------------------------------------------------------------------
// Parameter value clamping utilities
// ---------------------------------------------------------------------------

/**
 * Clamps a value to the standard 0-1 range.
 */
function clamp01(value: number): number {
  return Math.min(PARAM_CLAMP.MAX, Math.max(PARAM_CLAMP.MIN, value))
}

/**
 * Clamps a value to the angle range (-1 to 1).
 */
function clampAngle(value: number): number {
  return Math.min(PARAM_CLAMP.ANGLE_MAX, Math.max(PARAM_CLAMP.ANGLE_MIN, value))
}

/**
 * Clamps a parameter value based on its ID.
 */
function clampParameterValue(paramId: string, value: number): number {
  if (paramId.startsWith('ParamAngle') || paramId.startsWith('ParamBodyAngle')) {
    return clampAngle(value)
  }
  return clamp01(value)
}

// ---------------------------------------------------------------------------
// Mouth open resolution
// ---------------------------------------------------------------------------

/**
 * Resolves a mouthOpen value (number or mapping) to a single 0-1 value.
 *
 * When given a mapping with non-zero amplitude, this applies a simple
 * sinusoidal oscillation based on a notional time. The amplitude and baseline
 * determine the bounds; frequency scales the oscillation speed.
 *
 * Note: In a real runtime, the oscillation would be driven by actual time
 * or audio amplitude. This simplified version returns the midpoint of the
 * range for testing determinism, or the baseline if amplitude is 0.
 */
function resolveMouthOpen(
  mouthOpen: WebpageNarrationPlan['mouthOpen'],
  _notionalTimeMs = 0,
): number | null {
  if (mouthOpen === undefined || mouthOpen === null)
    return null

  if (typeof mouthOpen === 'number')
    return clamp01(mouthOpen)

  // MouthOpenMapping
  const { baseline = 0, amplitude = 0.3, frequency = 1.0 } = mouthOpen
  const effectiveBaseline = clamp01(baseline)
  const effectiveAmplitude = clamp01(amplitude)

  if (effectiveAmplitude === 0)
    return effectiveBaseline

  // Sinusoidal oscillation: baseline + amplitude * sin(2π * frequency * t)
  // Using a notional time for determinism in tests
  const t = _notionalTimeMs / 1000
  const oscillation = Math.sin(2 * Math.PI * frequency * t)
  const value = effectiveBaseline + effectiveAmplitude * oscillation

  return clamp01(value)
}

// ---------------------------------------------------------------------------
// Micro-trigger mapping
// ---------------------------------------------------------------------------

/**
 * Maps input micro-trigger types to intent types (currently 1:1).
 */
function resolveMicroTriggerType(type: string): MicroTriggerIntentType {
  const validTypes: MicroTriggerIntentType[] = [
    'blink',
    'eyeWide',
    'headNod',
    'headShake',
    'breath',
    'cheekPuff',
    'browRaise',
    'mouthSmile',
  ]

  if (validTypes.includes(type as MicroTriggerIntentType))
    return type as MicroTriggerIntentType

  // Fallback unknown types to 'blink'
  return 'blink'
}

/**
 * Looks up parameter deltas for a micro-trigger type.
 * Returns an empty array if the trigger type has no defined deltas.
 */
function getMicroTriggerDeltas(
  type: MicroTriggerIntentType,
): MicroTriggerParameterDelta[] {
  return MICRO_TRIGGER_DELTAS.get(type) ?? []
}

/**
 * Maps an array of MicroTrigger inputs to MicroTriggerIntent outputs,
 * including resolved parameter deltas.
 */
function resolveMicroTriggers(
  triggers: WebpageNarrationPlan['microTriggers'],
): MicroTriggerIntent[] {
  if (!triggers || triggers.length === 0)
    return []

  return triggers.map(trigger => ({
    type: resolveMicroTriggerType(trigger.type),
    intensity: clamp01(trigger.intensity ?? 1.0),
    delay: trigger.timing?.delay ?? 0,
    duration: trigger.timing?.duration ?? 300,
    parameterDeltas: getMicroTriggerDeltas(resolveMicroTriggerType(trigger.type)),
  }))
}

// ---------------------------------------------------------------------------
// Parameter patches resolution
// ---------------------------------------------------------------------------

/**
 * Resolves direct parameter patches, clamping values appropriately.
 */
function resolveParameterPatches(
  patches: WebpageNarrationPlan['parameterPatches'],
): ParameterPatches {
  if (!patches || Object.keys(patches).length === 0)
    return {}

  const resolved: ParameterPatches = {}
  for (const [paramId, value] of Object.entries(patches)) {
    resolved[paramId] = clampParameterValue(paramId, value)
  }
  return resolved
}

// ---------------------------------------------------------------------------
// Timing resolution
// ---------------------------------------------------------------------------

/**
 * Resolves timing options to resolved timing metadata.
 */
function resolveTiming(timing?: WebpageNarrationPlan['timing']): typeof DEFAULT_TIMING {
  if (!timing)
    return { ...DEFAULT_TIMING }

  return {
    duration: timing.duration ?? DEFAULT_TIMING.duration,
    transitionIn: timing.transitionIn ?? DEFAULT_TIMING.transitionIn,
    transitionOut: timing.transitionOut ?? DEFAULT_TIMING.transitionOut,
  }
}

// ---------------------------------------------------------------------------
// Main mapper function
// ---------------------------------------------------------------------------

/**
 * Maps a single WebpageNarrationPlan to a Live2DControlIntent.
 *
 * This is the main entry point for the adapter. It is a pure function
 * with no side effects.
 *
 * @param plan - The webpage narration plan to map
 * @param options - Optional mapping options
 * @param options.notionalTimeMs - Notional time in ms for mouth open oscillation (default: 0 for determinism)
 * @param options.mapFacialPresetToMotion - Whether to apply facialPreset->motion conversion (default: true)
 * @returns A normalized Live2DControlIntent
 */
export function mapNarrationPlanToLive2DIntent(
  plan: WebpageNarrationPlan,
  options?: {
    notionalTimeMs?: number
    mapFacialPresetToMotion?: boolean
  },
): Live2DControlIntent {
  const { notionalTimeMs = 0, mapFacialPresetToMotion = true } = options ?? {}

  // Resolve motion target: prefer explicit motionPreset, fall back to facialPreset
  let motionTarget = resolveMotionTarget(plan.motionPreset)

  if (!motionTarget && mapFacialPresetToMotion && plan.facialPreset) {
    const mappedGroup = mapEmotionToMotionGroup(plan.facialPreset)
    motionTarget = { group: mappedGroup, index: undefined, priority: 0 }
  }

  // 1. Start with facialPreset-derived parameter patches (if any).
  //    This is the base layer from the preset.
  let parameterPatches: ParameterPatches = {}
  if (plan.facialPreset) {
    const preset = FACIAL_PRESET_PATCHES.get(plan.facialPreset.toLowerCase())
    if (preset) {
      // Copy preset patches so we don't mutate the original
      parameterPatches = { ...preset }
    }
  }

  // 2. Resolve explicit parameterPatches and merge on top of the preset.
  //    Explicit values WIN over preset-derived values.
  const explicitPatches = resolveParameterPatches(plan.parameterPatches)
  parameterPatches = { ...parameterPatches, ...explicitPatches }

  // 3. Resolve mouth open.
  //    If plan.mouthOpen is an explicit number, it wins over any preset mouth patch.
  //    (resolveMouthOpen returns null when undefined, which means "use preset/default".)
  const mouthOpen = resolveMouthOpen(plan.mouthOpen, notionalTimeMs)
  // If an explicit numeric mouthOpen was given, ensure it overrides the preset's mouth patch.
  if (typeof plan.mouthOpen === 'number') {
    parameterPatches.mouthOpen = clamp01(plan.mouthOpen)
  }

  // Resolve micro-triggers (now includes parameter deltas)
  const microTriggerIntents = resolveMicroTriggers(plan.microTriggers)

  // Resolve timing
  const timing = resolveTiming(plan.timing)

  return {
    motionTarget,
    parameterPatches,
    mouthOpen,
    microTriggerIntents,
    timing,
    originalFacialPreset: plan.facialPreset,
    originalMotionPreset: plan.motionPreset,
  }
}

/**
 * Maps an entire narration script (array of plans) to an array of intents.
 * Useful for pre-processing a full script.
 */
export function mapNarrationScriptToLive2DIntents(
  script: NarrationScript,
  options?: Parameters<typeof mapNarrationPlanToLive2DIntent>[1],
): Live2DControlIntent[] {
  return script.map(plan => mapNarrationPlanToLive2DIntent(plan, options))
}

// ---------------------------------------------------------------------------
// Utility: Apply intent to model parameters store
// ---------------------------------------------------------------------------

/**
 * Merges a Live2DControlIntent's parameterPatches into an existing
 * parameters object (e.g., from the live2d store).
 *
 * This is a pure utility for applying intent patches without touching
 * the actual model, useful for testing or batching updates.
 *
 * @param existingParams - Current model parameters (from store)
 * @param intent - The intent to apply
 * @returns New parameters object with patches merged
 */
export function applyIntentToParameters<T extends Record<string, number>>(
  existingParams: T,
  intent: Live2DControlIntent,
): T {
  return {
    ...existingParams,
    ...intent.parameterPatches,
  } as T
}

/**
 * Checks if an intent specifies a motion change.
 */
export function intentHasMotionChange(intent: Live2DControlIntent): boolean {
  return intent.motionTarget !== null
}

/**
 * Checks if an intent specifies a mouth open value.
 */
export function intentHasMouthOpen(intent: Live2DControlIntent): boolean {
  return intent.mouthOpen !== null
}

/**
 * Returns a summary string for debugging/logging an intent.
 */
export function summarizeIntent(intent: Live2DControlIntent): string {
  const parts: string[] = []

  if (intent.motionTarget)
    parts.push(`motion=${intent.motionTarget.group}`)

  if (intent.mouthOpen !== null)
    parts.push(`mouth=${intent.mouthOpen.toFixed(2)}`)

  if (intent.microTriggerIntents.length > 0)
    parts.push(`triggers=${intent.microTriggerIntents.length}`)

  const patchCount = Object.keys(intent.parameterPatches).length
  if (patchCount > 0)
    parts.push(`patches=${patchCount}`)

  return parts.length > 0 ? parts.join(', ') : 'noop'
}
