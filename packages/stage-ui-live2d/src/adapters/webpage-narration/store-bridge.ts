/**
 * Store Bridge: Live2DControlIntent -> live2d Store Shapes
 *
 * ## Purpose
 *
 * This module is a **pure, dormant bridge** that converts a fully-resolved
 * `Live2DControlIntent` into the exact shapes expected by the `live2d` store
 * fields (`currentMotion`, `modelParameters`) and the lipsync override path.
 *
 * It is **not wired into any runtime path** in this milestone. It exists so
 * that a future guarded integration PR can call these helpers with minimal
 * glue code.
 *
 * ## Store Field Boundaries
 *
 * The `live2d` store (`packages/stage-ui-live2d/src/stores/live2d.ts`) exposes:
 *
 * | Store field         | Type                                           | Notes                                      |
 * |---------------------|------------------------------------------------|--------------------------------------------|
 * | `currentMotion`     | `{ group: string, index?: number }`            | Persisted; maps to `setMotion()` call      |
 * | `modelParameters`   | `Record<string, number>` (friendly keys)       | Friendly names; NOT raw Cubism IDs         |
 *
 * **Important**: `modelParameters` stores **friendly names** (`leftEyeOpen`,
 * `angleX`, `mouthOpen`) — NOT raw Cubism IDs (`ParamEyeLOpen`, `ParamAngleX`,
 * `ParamMouthOpenY`). Translation via `parameter-id.ts` is required before
 * calling `model.setParameterValueById()`.
 *
 * ## Parameter Name Key
 *
 * Friendly names in `modelParameters` / `ParameterPatches`:
 *   - `angleX` / `angleY` / `angleZ` — head rotation (-1 to 1 normalized)
 *   - `leftEyeOpen` / `rightEyeOpen` — eye openness (0-1)
 *   - `leftEyeSmile` / `rightEyeSmile` — eye smile (0-1)
 *   - `leftEyebrowLR` / `rightEyebrowLR` — eyebrow horizontal (0-1)
 *   - `leftEyebrowY` / `rightEyebrowY` — eyebrow vertical (0-1)
 *   - `leftEyebrowAngle` / `rightEyebrowAngle` — eyebrow angle (0-1)
 *   - `leftEyebrowForm` / `rightEyebrowForm` — eyebrow form (0-1)
 *   - `mouthOpen` — mouth opening (0-1); **also driven by lipsync**
 *   - `mouthForm` — mouth shape (0-1)
 *   - `cheek` — cheek puff/blush (0-1)
 *   - `bodyAngleX` / `bodyAngleY` / `bodyAngleZ` — body rotation
 *   - `breath` — breathing amount (0-1)
 *
 * Raw Cubism IDs used in `setParameterValueById`:
 *   - `ParamAngleX`, `ParamAngleY`, `ParamAngleZ`
 *   - `ParamEyeLOpen`, `ParamEyeROpen`, `ParamEyeLSmile`, `ParamEyeRSmile`
 *   - `ParamBrowLX`, `ParamBrowRX`, `ParamBrowLY`, `ParamBrowRY`
 *   - `ParamBrowLAngle`, `ParamBrowRAngle`, `ParamBrowLForm`, `ParamBrowRForm`
 *   - `ParamMouthOpenY`, `ParamMouthForm`, `ParamCheek`
 *   - `ParamBodyAngleX`, `ParamBodyAngleY`, `ParamBodyAngleZ`
 *   - `ParamBreath`
 *
 * See `parameter-id.ts` for the full bidirectional mapping table.
 *
 * ## Runtime Application Sequence (Future Hookup)
 *
 * When integrating, apply in this order:
 *
 * 1. **Motion**: `currentMotion.value = toStoreMotionPatch(intent)`
 *    → triggers `setMotion()` in Model.vue
 *
 * 2. **Parameters (store)**: `Object.assign(modelParameters, toStoreParameterPatch(intent))`
 *    → persists friendly-name values; used as base for `setParameterValueById`
 *
 * 3. **Parameters (runtime)**: for each entry in `toCubismParameterPatch(intent)`:
 *    `model.setParameterValueById(cubismKey, value)`
 *    → applies to the Live2D model immediately
 *
 * 4. **Lipsync override**: if `toMouthOverride(intent)` is non-null:
 *    `mouthOpenSize.value = override.value`
 *    → overrides the lipsync loop while `override.active` is true
 *    → set `override.active = false` on `intent.timing.duration` expiry
 */

import type { Live2DControlIntent } from './live2d-control-intent'

import { toCubismParameterPatch as _toCubismParamPatch } from './parameter-id'

// ---------------------------------------------------------------------------
// Store shape types (structural, not imported from the store module)
// ---------------------------------------------------------------------------

/**
 * Shape of the live2d store's `currentMotion` field.
 * Corresponds to `useLocalStorageManualReset<{ group: string, index?: number }>`.
 */
export interface StoreMotionState {
  group: string
  index?: number
}

/**
 * Shape of the live2d store's `modelParameters` field.
 * Keys are **friendly names** (e.g., `leftEyeOpen`), NOT raw Cubism IDs.
 * Corresponds to `useLocalStorageManualReset<Record<string, number>>`.
 */
export interface StoreModelParameters {
  [paramName: string]: number
}

/**
 * Optional mouth-override metadata produced by `toMouthOverride()`.
 * Carry this alongside the store to gate the lipsync loop.
 *
 * Usage in a future guarded integration:
 * ```ts
 * const override = toMouthOverride(intent)
 * if (override) {
 *   mouthOpenSize.value = override.value
 *   // Schedule removal:
 *   if (isFinite(intent.timing.duration)) {
 *     setTimeout(() => { override.active = false }, intent.timing.duration)
 *   }
 * }
 * ```
 */
export interface MouthOverrideMetadata {
  /** The resolved mouth-open value (0-1) to drive lipsync override. */
  value: number
  /**
   * Flag that the lipsync loop should check.
   * Set to `false` when the intent's duration expires.
   */
  active: { value: boolean }
}

// ---------------------------------------------------------------------------
// Bridge functions
// ---------------------------------------------------------------------------

/**
 * Converts a Live2DControlIntent into the store's `currentMotion` shape.
 *
 * Returns `null` if the intent has no motion target (no-op for motion).
 *
 * @param intent - The resolved Live2D control intent
 * @returns Store-compatible motion state, or null
 *
 * ## How it maps
 * - `intent.motionTarget.group` → `store.group`
 * - `intent.motionTarget.index` → `store.index` (optional)
 * - `intent.motionTarget.priority` is NOT stored; it is an intent-only hint
 *   for future priority-based motion queuing and is ignored here.
 */
export function toStoreMotionPatch(intent: Live2DControlIntent): StoreMotionState | null {
  if (!intent.motionTarget)
    return null

  return {
    group: intent.motionTarget.group,
    index: intent.motionTarget.index,
  }
}

/**
 * Converts a Live2DControlIntent into the store's `modelParameters` shape.
 *
 * The returned patch uses **friendly parameter names** (e.g., `leftEyeOpen`,
 * `angleX`) matching the keys in `live2d.store.modelParameters`.
 *
 * This patch is suitable for `Object.assign(modelParameters, patch)` to
 * persist the intent's parameter targets into the store.
 *
 * @param intent - The resolved Live2D control intent
 * @returns Store-compatible parameter patch (friendly names)
 *
 * ## What it includes
 * - All `intent.parameterPatches` entries (friendly names, as produced by the
 *   mapper from facialPreset presets and explicit parameterPatches)
 * - Any direct `mouthOpen` override from `intent.mouthOpen` (number) is
 *   NOT included here; use `toMouthOverride()` for lipsync override
 *
 * ## What it does NOT include
 * - `intent.mouthOpen` (use `toMouthOverride()` instead)
 * - Micro-trigger parameter deltas (those are one-shot animations handled by
 *   the micro-trigger-timeline module, not the store)
 */
export function toStoreParameterPatch(intent: Live2DControlIntent): StoreModelParameters {
  const patch: StoreModelParameters = {}

  for (const [key, value] of Object.entries(intent.parameterPatches)) {
    if (value === undefined)
      continue
    patch[key] = value
  }

  return patch
}

/**
 * Converts a Live2DControlIntent into a Cubism-ID-keyed patch for direct
 * runtime application via `model.setParameterValueById()`.
 *
 * Unlike `toStoreParameterPatch()` which uses friendly names (for store
 * persistence), this returns raw Cubism parameter IDs (e.g., `ParamAngleX`,
 * `ParamEyeLOpen`) suitable for immediate model mutation.
 *
 * @param intent - The resolved Live2D control intent
 * @returns Record mapping Cubism IDs to values, ready for `setParameterValueById`
 *
 * @example
 * ```ts
 * const cubismPatch = toCubismParameterPatch(intent)
 * for (const [paramId, value] of Object.entries(cubismPatch)) {
 *   model.setParameterValueById(paramId, value)
 * }
 * ```
 */
export function toCubismParameterPatch(intent: Live2DControlIntent): Record<string, number> {
  return _toCubismParamPatch(intent.parameterPatches)
}

/**
 * Overload that accepts a raw ParameterPatches object (friendly names).
 * Used internally by the intent-level function above.
 */
export function toCubismParameterPatchFromPatches(
  patches: Live2DControlIntent['parameterPatches'],
): Record<string, number> {
  return _toCubismParamPatch(patches)
}

/**
 * Extracts mouth-override metadata from a Live2DControlIntent.
 *
 * When `intent.mouthOpen` is a concrete number (not null), it means the
 * narration plan is requesting a specific mouth opening that should override
 * the lipsync loop. This function packages that value into a `MouthOverrideMetadata`
 * object that carries both the value and an active flag.
 *
 * Returns `null` when `intent.mouthOpen` is `null` (no override; lipsync
 * should run normally).
 *
 * @param intent - The resolved Live2D control intent
 * @returns Mouth override metadata, or null if no override is specified
 *
 * ## Usage
 * ```ts
 * const override = toMouthOverride(intent)
 * if (override) {
 *   mouthOpenSize.value = override.value  // override lipsync
 *   override.active.value = false         // restore lipsync when done
 * }
 * ```
 */
export function toMouthOverride(intent: Live2DControlIntent): MouthOverrideMetadata | null {
  if (intent.mouthOpen === null)
    return null

  return {
    value: intent.mouthOpen,
    active: { value: true },
  }
}

/**
 * Returns a summary of what the bridge would produce for a given intent.
 * Useful for debugging and logging future hookup points.
 */
export function summarizeStoreBridge(intent: Live2DControlIntent): string {
  const parts: string[] = []

  const motion = toStoreMotionPatch(intent)
  if (motion)
    parts.push(`motion={ group: "${motion.group}", index: ${motion.index} }`)

  const params = toStoreParameterPatch(intent)
  const paramKeys = Object.keys(params)
  if (paramKeys.length > 0)
    parts.push(`params=[${paramKeys.slice(0, 3).join(', ')}${paramKeys.length > 3 ? ', ...' : ''}]`)

  const override = toMouthOverride(intent)
  if (override)
    parts.push(`mouthOverride=${override.value.toFixed(2)}`)

  return parts.length > 0 ? parts.join(', ') : 'noop'
}
