/**
 * Types for Webpage Narration / Performance Plan Adapter
 *
 * This module defines the input types for consuming a structured webpage narration
 * or performance plan that describes desired Live2D facial expressions, motions,
 * and micro-animations.
 *
 * These types are designed to be backwards-compatible with existing emotion/motion
 * naming conventions used in @proj-airi/stage-ui-live2d while providing a clean
 * abstraction for future hookup to speech/runtime pipelines.
 */

// ---------------------------------------------------------------------------
// Input: Webpage Narration Plan
// ---------------------------------------------------------------------------

/**
 * A structured performance plan for webpage narration.
 * Represents the intended facial/motional state to apply to a Live2D model.
 */
export interface WebpageNarrationPlan {
  /**
   * Target facial expression preset name.
   * Maps to Emotion enum values: "happy" | "sad" | "angry" | "think" | "surprised" | "awkward" | "question" | "curious" | "neutral"
   */
  facialPreset?: string

  /**
   * Target motion preset name.
   * Maps to motion group names like "Idle" | "Happy" | "Sad" | "Think" | etc.
   */
  motionPreset?: string

  /**
   * Short, instantaneous gestures that should trigger immediately.
   */
  microTriggers?: MicroTrigger[]

  /**
   * Mouth open value or mapping.
   * - number: direct 0-1 value for ParamMouthOpenY
   * - MouthOpenMapping: dynamic mapping with baseline, amplitude, frequency
   */
  mouthOpen?: number | MouthOpenMapping

  /**
   * Direct parameter patches applied on top of defaults.
   * Keys should match Live2D parameter IDs (e.g., "ParamAngleX", "ParamEyeLOpen").
   */
  parameterPatches?: Record<string, number>

  /**
   * Timing hints for transitions.
   */
  timing?: NarrationTiming
}

/**
 * A brief, instantaneous gesture trigger.
 */
export interface MicroTrigger {
  /** Trigger type */
  type: MicroTriggerType

  /**
   * Intensity of the trigger (0-1).
   * @default 1.0
   */
  intensity?: number

  /**
   * Timing configuration for the trigger.
   */
  timing?: MicroTriggerTiming
}

/**
 * Available micro-trigger types.
 */
export type MicroTriggerType
  = 'blink'
    | 'eyeWide'
    | 'headNod'
    | 'headShake'
    | 'breath'
    | 'cheekPuff'
    | 'browRaise'
    | 'mouthSmile'

/**
 * Timing config for a single micro-trigger.
 */
export interface MicroTriggerTiming {
  /**
   * Delay before triggering (ms).
   * @default 0
   */
  delay?: number

  /**
   * Duration of the trigger effect (ms).
   * @default 300
   */
  duration?: number
}

/**
 * Dynamic mouth open mapping for lipsync-driven animation.
 */
export interface MouthOpenMapping {
  /**
   * Baseline mouth opening (0-1).
   * @default 0
   */
  baseline?: number

  /**
   * Variation amplitude around the baseline (0-1).
   * @default 0.3
   */
  amplitude?: number

  /**
   * Frequency multiplier for oscillation (relative units).
   * Higher = faster oscillation.
   * @default 1.0
   */
  frequency?: number
}

/**
 * Timing hints for narration state transitions.
 */
export interface NarrationTiming {
  /**
   * Total duration this plan should be active (ms).
   * @default Infinity (hold until next plan)
   */
  duration?: number

  /**
   * Transition-in duration (ms) - eases from previous state.
   * @default 0
   */
  transitionIn?: number

  /**
   * Transition-out duration (ms) - eases to next state.
   * @default 0
   */
  transitionOut?: number
}

// ---------------------------------------------------------------------------
// Convenience type for array of plans (e.g., a full narration script)
// ---------------------------------------------------------------------------

export type NarrationScript = WebpageNarrationPlan[]
