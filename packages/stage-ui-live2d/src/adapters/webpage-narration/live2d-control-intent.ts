/**
 * Output types for Webpage Narration Adapter
 *
 * This module defines the normalized Live2D control intents produced by
 * the adapter when processing a WebpageNarrationPlan.
 *
 * These intents are designed to be consumed by:
 * - Model.vue parameter watchers (parameterPatches)
 * - Model.vue setMotion() calls (motionTarget)
 * - The motion-manager plugin system (microTriggerIntents)
 * - Lip-sync loops (mouthOpen)
 *
 * Future hook points:
 * - Stage.vue: special-token / speech runtime boundaries
 * - Model.vue: currentMotion application and modelParameters patches
 * - motion-manager.ts: pre/post plugin registration for micro-triggers
 */

import type { MouthOpenMapping } from './types'

// ---------------------------------------------------------------------------
// Output: Live2D Control Intent
// ---------------------------------------------------------------------------

/**
 * A normalized, fully-resolved control intent ready for Live2D application.
 * This is the output of the webpage-narration adapter.
 */
export interface Live2DControlIntent {
  /**
   * Resolved motion target for the Live2D motion system.
   * null if no motion change is needed.
   */
  motionTarget: MotionTarget | null

  /**
   * Parameter patches to apply to the Live2D model.
   * Keys are parameter IDs (e.g., "ParamAngleX"), values are 0-1 normalized.
   */
  parameterPatches: ParameterPatches

  /**
   * Resolved mouth open value (0-1) for ParamMouthOpenY.
   * null if not specified (use default lipsync behavior).
   */
  mouthOpen: number | null

  /**
   * Micro-trigger intents to be processed by the motion manager.
   */
  microTriggerIntents: MicroTriggerIntent[]

  /**
   * Timing metadata for transitions.
   */
  timing: ResolvedTiming

  /**
   * Original facial preset if one was specified.
   */
  originalFacialPreset?: string

  /**
   * Original motion preset if one was specified.
   */
  originalMotionPreset?: string
}

/**
 * Motion target for the Live2D motion system.
 */
export interface MotionTarget {
  /**
   * Motion group name (e.g., "Idle", "Happy", "Think").
   */
  group: string

  /**
   * Optional motion index within the group.
   */
  index?: number

  /**
   * Priority override (higher = more important).
   * @default 0
   */
  priority?: number
}

/**
 * Parameter patches for Live2D model parameters.
 * All values should be in the 0-1 normalized range unless noted.
 */
export interface ParameterPatches {
  /** ParamAngleX: head rotation around Y axis (-1 to 1 normalized) */
  angleX?: number
  /** ParamAngleY: head rotation around X axis (-1 to 1 normalized) */
  angleY?: number
  /** ParamAngleZ: head rotation around Z axis (tilt) (-1 to 1 normalized) */
  angleZ?: number
  /** ParamEyeLOpen: left eye openness (0-1) */
  leftEyeOpen?: number
  /** ParamEyeROpen: right eye openness (0-1) */
  rightEyeOpen?: number
  /** ParamEyeLSmile: left eye smile (0-1) */
  leftEyeSmile?: number
  /** ParamEyeRSmile: right eye smile (0-1) */
  rightEyeSmile?: number
  /** ParamBrowLX: left eyebrow horizontal (0-1) */
  leftEyebrowLR?: number
  /** ParamBrowRX: right eyebrow horizontal (0-1) */
  rightEyebrowLR?: number
  /** ParamBrowLY: left eyebrow vertical (0-1) */
  leftEyebrowY?: number
  /** ParamBrowRY: right eyebrow vertical (0-1) */
  rightEyebrowY?: number
  /** ParamBrowLAngle: left eyebrow angle (0-1) */
  leftEyebrowAngle?: number
  /** ParamBrowRAngle: right eyebrow angle (0-1) */
  rightEyebrowAngle?: number
  /** ParamBrowLForm: left eyebrow form (0-1) */
  leftEyebrowForm?: number
  /** ParamBrowRForm: right eyebrow form (0-1) */
  rightEyebrowForm?: number
  /** ParamMouthOpenY: mouth open amount (0-1) */
  mouthOpen?: number
  /** ParamMouthForm: mouth form/shape (0-1) */
  mouthForm?: number
  /** ParamCheek: cheek puff/blush (0-1) */
  cheek?: number
  /** ParamBodyAngleX: body rotation X (-1 to 1 normalized) */
  bodyAngleX?: number
  /** ParamBodyAngleY: body rotation Y (-1 to 1 normalized) */
  bodyAngleY?: number
  /** ParamBodyAngleZ: body rotation Z (-1 to 1 normalized) */
  bodyAngleZ?: number
  /** ParamBreath: breathing amount (0-1) */
  breath?: number
  /** Additional arbitrary parameters */
  [paramId: string]: number | undefined
}

/**
 * Parameter delta produced by a micro-trigger.
 * Describes which Live2D parameter to modify, by how much (delta from current),
 * and the target value to animate toward.
 */
export interface MicroTriggerParameterDelta {
  /**
   * Live2D parameter ID (e.g., "ParamEyeLOpen", "ParamMouthOpenY").
   */
  paramId: string

  /**
   * Target value to animate toward (0-1 normalized).
   */
  target: number

  /**
   * Peak delta magnitude reached during the trigger (0-1).
   * For one-shot triggers this is the peak; for continuous triggers it's the amplitude.
   */
  peakDelta: number
}

/**
 * A resolved micro-trigger intent for immediate execution.
 */
export interface MicroTriggerIntent {
  /**
   * The type of micro-trigger.
   */
  type: MicroTriggerIntentType

  /**
   * Intensity (0-1) for the trigger.
   */
  intensity: number

  /**
   * When to execute relative to plan activation (ms).
   */
  delay: number

  /**
   * How long the trigger effect lasts (ms).
   */
  duration: number

  /**
   * Concrete parameter deltas to apply during this trigger.
   * Each entry describes a target value and peak delta for a specific parameter.
   */
  parameterDeltas: MicroTriggerParameterDelta[]
}

/**
 * Available micro-trigger intent types.
 * These are normalized from the input MicroTriggerType.
 */
export type MicroTriggerIntentType
  = 'blink'
    | 'eyeWide'
    | 'headNod'
    | 'headShake'
    | 'breath'
    | 'cheekPuff'
    | 'browRaise'
    | 'mouthSmile'

/**
 * Resolved timing information.
 */
export interface ResolvedTiming {
  /**
   * Duration to hold this intent (ms).
   * Infinity means hold until overridden.
   */
  duration: number

  /**
   * Transition-in duration (ms).
   */
  transitionIn: number

  /**
   * Transition-out duration (ms).
   */
  transitionOut: number
}

// ---------------------------------------------------------------------------
// Default / Fallback values
// ---------------------------------------------------------------------------

/**
 * Clamping bounds for parameter values.
 */
export const PARAM_CLAMP = {
  /** Default min value for most parameters */
  MIN: 0,
  /** Default max value for most parameters */
  MAX: 1,
  /** Range for angle parameters (can be negative) */
  ANGLE_MIN: -1,
  ANGLE_MAX: 1,
} as const

/**
 * Default timing values when not specified in the plan.
 */
export const DEFAULT_TIMING: ResolvedTiming = {
  duration: Infinity,
  transitionIn: 0,
  transitionOut: 0,
} as const

/**
 * Default mouth open mapping values.
 */
export const DEFAULT_MOUTH_OPEN: Required<MouthOpenMapping> = {
  baseline: 0,
  amplitude: 0.3,
  frequency: 1.0,
} as const

// ---------------------------------------------------------------------------
// Facial Preset -> Parameter Patch Presets
// ---------------------------------------------------------------------------

/**
 * Maps each facial preset to a conservative set of Live2D parameter patches.
 *
 * Each entry describes eyebrow shape, eye openness, mouth form, cheek, and
 * body angle that together produce a recognizable expression.
 *
 * Parameter value ranges:
 *   - eyebrowAngle (0-1, 0 = neutral, 1 = raised/high)
 *   - eyebrowForm  (0-1, 0 = flat, 1 = arched)
 *   - eyeOpen       (0-1, 0 = closed, 1 = fully open)
 *   - eyeSmile      (0-1, 0 = neutral, 1 = smiling)
 *   - mouthForm     (0-1, 0 = open/neutral, 1 = smile)
 *   - cheek         (0-1, 0 = none, 1 = full blush)
 *   - bodyAngleX/Y  (-1 to 1, negative = left/tilt-left, positive = right/tilt-right)
 *   - bodyAngleZ    (-1 to 1, negative = counter-clockwise tilt, positive = clockwise)
 *
 * Design principles:
 *   - Conservative values that read clearly without looking exaggerated
 *   - Symmetric left/right unless the expression is inherently asymmetric
 *   - Body lean in the same direction as head tilt for natural posture
 *   - Each preset is independent; there is no interpolation or blending here
 *
 * Note: explicit `parameterPatches` in WebpageNarrationPlan always override
 * these preset-derived values. Explicit `mouthOpen` (number) always overrides
 * the mouth-related fields in these presets.
 */
export const FACIAL_PRESET_PATCHES: ReadonlyMap<string, ParameterPatches> = new Map([
  [
    'happy',
    {
      // Raised, arched outer brows; wide open happy eyes; full smile
      leftEyebrowAngle: 0.75,
      rightEyebrowAngle: 0.75,
      leftEyebrowForm: 0.65,
      rightEyebrowForm: 0.65,
      leftEyebrowY: 0.55,
      rightEyebrowY: 0.55,
      leftEyeOpen: 0.85,
      rightEyeOpen: 0.85,
      leftEyeSmile: 0.9,
      rightEyeSmile: 0.9,
      mouthForm: 0.85,
      mouthOpen: 0.15,
      cheek: 0.35,
      bodyAngleX: 0,
      bodyAngleY: 0,
      bodyAngleZ: 0.05,
    },
  ],
  [
    'sad',
    {
      // Drooped outer brows; half-lidded tired eyes; downward mouth
      leftEyebrowAngle: 0.25,
      rightEyebrowAngle: 0.25,
      leftEyebrowForm: 0.4,
      rightEyebrowForm: 0.4,
      leftEyebrowY: 0.25,
      rightEyebrowY: 0.25,
      leftEyeOpen: 0.45,
      rightEyeOpen: 0.45,
      leftEyeSmile: 0,
      rightEyeSmile: 0,
      mouthForm: 0.2,
      mouthOpen: 0.1,
      cheek: 0,
      bodyAngleX: 0,
      bodyAngleY: 0,
      bodyAngleZ: -0.05,
    },
  ],
  [
    'angry',
    {
      // Furrowed inner brows; narrowed eyes; tight mouth
      leftEyebrowAngle: 0.3,
      rightEyebrowAngle: 0.3,
      leftEyebrowForm: 0.7,
      rightEyebrowForm: 0.7,
      leftEyebrowY: 0.35,
      rightEyebrowY: 0.35,
      leftEyebrowLR: 0.6,
      rightEyebrowLR: 0.6,
      leftEyeOpen: 0.55,
      rightEyeOpen: 0.55,
      leftEyeSmile: 0,
      rightEyeSmile: 0,
      mouthForm: 0.15,
      mouthOpen: 0.05,
      cheek: 0,
      bodyAngleX: 0,
      bodyAngleY: 0,
      bodyAngleZ: -0.1,
    },
  ],
  [
    'think',
    {
      // Slightly raised outer brow; relaxed half-lidded eyes; slight smile
      leftEyebrowAngle: 0.55,
      rightEyebrowAngle: 0.45,
      leftEyebrowForm: 0.45,
      rightEyebrowForm: 0.45,
      leftEyebrowY: 0.5,
      rightEyebrowY: 0.45,
      leftEyeOpen: 0.5,
      rightEyeOpen: 0.5,
      leftEyeSmile: 0.3,
      rightEyeSmile: 0.3,
      mouthForm: 0.4,
      mouthOpen: 0.1,
      cheek: 0.05,
      bodyAngleX: 0,
      bodyAngleY: 0.1,
      bodyAngleZ: 0.05,
    },
  ],
  [
    'surprised',
    {
      // Fully raised brows; wide open eyes; rounded open mouth
      leftEyebrowAngle: 0.9,
      rightEyebrowAngle: 0.9,
      leftEyebrowForm: 0.8,
      rightEyebrowForm: 0.8,
      leftEyebrowY: 0.8,
      rightEyebrowY: 0.8,
      leftEyeOpen: 1.0,
      rightEyeOpen: 1.0,
      leftEyeSmile: 0,
      rightEyeSmile: 0,
      mouthForm: 0.5,
      mouthOpen: 0.6,
      cheek: 0,
      bodyAngleX: 0,
      bodyAngleY: 0,
      bodyAngleZ: 0,
    },
  ],
  [
    'curious',
    {
      // One brow raised; slightly tilted head; interested eyes
      leftEyebrowAngle: 0.7,
      rightEyebrowAngle: 0.4,
      leftEyebrowForm: 0.55,
      rightEyebrowForm: 0.45,
      leftEyebrowY: 0.6,
      rightEyebrowY: 0.4,
      leftEyeOpen: 0.75,
      rightEyeOpen: 0.75,
      leftEyeSmile: 0.1,
      rightEyeSmile: 0.1,
      mouthForm: 0.35,
      mouthOpen: 0.15,
      cheek: 0.1,
      bodyAngleX: 0,
      bodyAngleY: 0.15,
      bodyAngleZ: 0.08,
    },
  ],
  [
    'question',
    {
      // One brow raised, slightly tilted head; half-lidded skeptical eyes
      leftEyebrowAngle: 0.65,
      rightEyebrowAngle: 0.35,
      leftEyebrowForm: 0.5,
      rightEyebrowForm: 0.4,
      leftEyebrowY: 0.55,
      rightEyebrowY: 0.35,
      leftEyeOpen: 0.5,
      rightEyeOpen: 0.5,
      leftEyeSmile: 0,
      rightEyeSmile: 0,
      mouthForm: 0.3,
      mouthOpen: 0.1,
      cheek: 0,
      bodyAngleX: 0,
      bodyAngleY: 0.12,
      bodyAngleZ: 0.06,
    },
  ],
  [
    'neutral',
    {
      // Default relaxed face; no strong expression
      leftEyebrowAngle: 0.5,
      rightEyebrowAngle: 0.5,
      leftEyebrowForm: 0.5,
      rightEyebrowForm: 0.5,
      leftEyebrowY: 0.5,
      rightEyebrowY: 0.5,
      leftEyebrowLR: 0.5,
      rightEyebrowLR: 0.5,
      leftEyeOpen: 0.7,
      rightEyeOpen: 0.7,
      leftEyeSmile: 0.1,
      rightEyeSmile: 0.1,
      mouthForm: 0.5,
      mouthOpen: 0.1,
      cheek: 0.05,
      bodyAngleX: 0,
      bodyAngleY: 0,
      bodyAngleZ: 0,
    },
  ],
  [
    'awkward',
    {
      // Slightly raised inner brows; faint uneasy smile; small blush; slight tilt
      leftEyebrowAngle: 0.55,
      rightEyebrowAngle: 0.55,
      leftEyebrowForm: 0.5,
      rightEyebrowForm: 0.5,
      leftEyebrowY: 0.55,
      rightEyebrowY: 0.55,
      leftEyeOpen: 0.6,
      rightEyeOpen: 0.6,
      leftEyeSmile: 0.2,
      rightEyeSmile: 0.2,
      mouthForm: 0.55,
      mouthOpen: 0.1,
      cheek: 0.4,
      bodyAngleX: 0,
      bodyAngleY: 0.08,
      bodyAngleZ: 0.1,
    },
  ],
])

// ---------------------------------------------------------------------------
// Micro-Trigger -> Parameter Delta Presets
// ---------------------------------------------------------------------------

/**
 * Maps each micro-trigger type to a list of concrete parameter deltas.
 *
 * Each delta describes:
 *   - paramId:   Live2D parameter to animate
 *   - target:    Peak value to reach during the trigger
 *   - peakDelta: Magnitude of the change (for layering or reversal)
 *
 * Timing (delay / duration) is carried through MicroTriggerIntent and is NOT
 * encoded here. Intensity scales the target and peakDelta at resolution time.
 *
 * Design notes:
 *   - blink:      Fully closes both eyes briefly (eyeOpen -> 0 then back)
 *   - eyeWide:    Opens eyes wider than neutral (eyeOpen -> 1)
 *   - headNod:    Small forward head tilt (bodyAngleX forward)
 *   - headShake:  Horizontal head shake (bodyAngleY oscillation)
 *   - breath:      Subtle chest/breath expansion (breath param)
 *   - cheekPuff:  Cheek puff (cheek -> 1, symmetric)
 *   - browRaise:  Raise both eyebrows (eyebrowY -> 1)
 *   - mouthSmile: Full smile (eyeSmile + mouthForm)
 */
export const MICRO_TRIGGER_DELTAS: ReadonlyMap<
  MicroTriggerIntentType,
  MicroTriggerParameterDelta[]
> = new Map([
  [
    'blink',
    [
      { paramId: 'ParamEyeLOpen', target: 0, peakDelta: 0.7 },
      { paramId: 'ParamEyeROpen', target: 0, peakDelta: 0.7 },
    ],
  ],
  [
    'eyeWide',
    [
      { paramId: 'ParamEyeLOpen', target: 1.0, peakDelta: 0.3 },
      { paramId: 'ParamEyeROpen', target: 1.0, peakDelta: 0.3 },
      { paramId: 'ParamBrowLY', target: 0.85, peakDelta: 0.35 },
      { paramId: 'ParamBrowRY', target: 0.85, peakDelta: 0.35 },
    ],
  ],
  [
    'headNod',
    [
      { paramId: 'ParamBodyAngleX', target: 0.3, peakDelta: 0.3 },
    ],
  ],
  [
    'headShake',
    [
      { paramId: 'ParamBodyAngleY', target: 0.25, peakDelta: 0.5 },
    ],
  ],
  [
    'breath',
    [
      { paramId: 'ParamBreath', target: 0.8, peakDelta: 0.5 },
    ],
  ],
  [
    'cheekPuff',
    [
      { paramId: 'ParamCheek', target: 1.0, peakDelta: 0.7 },
    ],
  ],
  [
    'browRaise',
    [
      { paramId: 'ParamBrowLY', target: 0.9, peakDelta: 0.4 },
      { paramId: 'ParamBrowRY', target: 0.9, peakDelta: 0.4 },
    ],
  ],
  [
    'mouthSmile',
    [
      { paramId: 'ParamEyeLSmile', target: 0.9, peakDelta: 0.5 },
      { paramId: 'ParamEyeRSmile', target: 0.9, peakDelta: 0.5 },
      { paramId: 'ParamMouthForm', target: 0.9, peakDelta: 0.4 },
    ],
  ],
])
