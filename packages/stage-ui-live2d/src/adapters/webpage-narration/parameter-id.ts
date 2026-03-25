/**
 * Parameter ID Mapping: Friendly Names <-> Raw Cubism IDs
 *
 * ## The Two Naming Conventions
 *
 * This module sits at the boundary between two naming worlds:
 *
 * **Friendly names** (store field keys, ParameterPatches keys):
 *   - camelCase, no prefix
 *   - Examples: `angleX`, `leftEyeOpen`, `mouthOpen`, `cheek`
 *   - Used in: `live2d` store's `modelParameters`, `defaultModelParameters`
 *
 * **Raw Cubism IDs** (Live2D model底层 parameter IDs):
 *   - `Param`-prefixed, MixedCase
 *   - Examples: `ParamAngleX`, `ParamEyeLOpen`, `ParamMouthOpenY`, `ParamCheek`
 *   - Used in: `model.setParameterValueById('ParamEyeLOpen', value)`,
 *     `MICRO_TRIGGER_DELTAS`, `live2d-control-intent.ts` delta entries
 *
 * ## Why Both?
 *
 * Friendly names keep the adapter layer readable and writable for developers.
 * Raw Cubism IDs are required when talking to the pixi-live2d-display model.
 *
 * The store (`modelParameters`) stores values under **friendly names**, but the
 * model applies them via `setParameterValueById` using **raw Cubism IDs**.
 * A translation step is therefore required before each render frame.
 *
 * ## Store vs. Runtime Parameter Flow
 *
 * ```
 * WebpageNarrationPlan
 *        | mapNarrationPlanToLive2DIntent()
 *        v
 * Live2DControlIntent.parameterPatches  (friendly names)
 *        |
 *        +-- store-bridge.ts: toStoreParameterPatch()  -->  modelParameters (friendly names, persisted)
 *        |
 *        +-- store-bridge.ts: toCubismParameterPatch()  -->  { ParamAngleX: 0.1, ... } (raw IDs, runtime)
 *        |
 *        +-- Model.vue watcher --> setParameterValueById('ParamAngleX', 0.1)
 * ```
 *
 * ## Known Friendly <-> Cubism Mappings
 *
 * | Friendly Name    | Cubism ID          | Notes                          |
 * |------------------|--------------------|--------------------------------|
 * | angleX           | ParamAngleX        | Head rotation Y-axis           |
 * | angleY           | ParamAngleY        | Head rotation X-axis           |
 * | angleZ           | ParamAngleZ        | Head tilt Z-axis               |
 * | leftEyeOpen      | ParamEyeLOpen      | Left eye openness (0-1)         |
 * | rightEyeOpen     | ParamEyeROpen      | Right eye openness (0-1)       |
 * | leftEyeSmile     | ParamEyeLSmile     | Left eye smile (0-1)           |
 * | rightEyeSmile    | ParamEyeRSmile     | Right eye smile (0-1)          |
 * | leftEyebrowLR    | ParamBrowLX        | Left eyebrow horizontal        |
 * | rightEyebrowLR   | ParamBrowRX        | Right eyebrow horizontal       |
 * | leftEyebrowY     | ParamBrowLY        | Left eyebrow vertical          |
 * | rightEyebrowY    | ParamBrowRY        | Right eyebrow vertical         |
 * | leftEyebrowAngle | ParamBrowLAngle    | Left eyebrow angle             |
 * | rightEyebrowAngle| ParamBrowRAngle    | Right eyebrow angle            |
 * | leftEyebrowForm  | ParamBrowLForm     | Left eyebrow form              |
 * | rightEyebrowForm | ParamBrowRForm     | Right eyebrow form             |
 * | mouthOpen        | ParamMouthOpenY    | Mouth opening (0-1)           |
 * | mouthForm        | ParamMouthForm     | Mouth shape (0-1)              |
 * | cheek            | ParamCheek         | Cheek puff/blush (0-1)         |
 * | bodyAngleX       | ParamBodyAngleX    | Body rotation Y-axis           |
 * | bodyAngleY       | ParamBodyAngleY    | Body rotation X-axis           |
 * | bodyAngleZ       | ParamBodyAngleZ    | Body tilt Z-axis               |
 * | breath           | ParamBreath        | Breathing amount (0-1)         |
 *
 * ## Unmapped Cubism IDs
 *
 * Some Cubism models carry additional parameters not listed above. These are
 * passed through transparently when they appear as raw keys in `parameterPatches`
 * (e.g., a plan that directly targets `ParamArmLA` is passed through as-is).
 * Only the well-known mappings above are translated bidirectionally.
 */

import type { ParameterPatches } from './live2d-control-intent'

// ---------------------------------------------------------------------------
// Mapping tables
// ---------------------------------------------------------------------------

/** Canonical forward mapping table. */
const FRIENDLY_TO_CUBISM_ID_MAP: ReadonlyMap<string, string> = new Map([
  ['angleX', 'ParamAngleX'],
  ['angleY', 'ParamAngleY'],
  ['angleZ', 'ParamAngleZ'],
  ['leftEyeOpen', 'ParamEyeLOpen'],
  ['rightEyeOpen', 'ParamEyeROpen'],
  ['leftEyeSmile', 'ParamEyeLSmile'],
  ['rightEyeSmile', 'ParamEyeRSmile'],
  ['leftEyebrowLR', 'ParamBrowLX'],
  ['rightEyebrowLR', 'ParamBrowRX'],
  ['leftEyebrowY', 'ParamBrowLY'],
  ['rightEyebrowY', 'ParamBrowRY'],
  ['leftEyebrowAngle', 'ParamBrowLAngle'],
  ['rightEyebrowAngle', 'ParamBrowRAngle'],
  ['leftEyebrowForm', 'ParamBrowLForm'],
  ['rightEyebrowForm', 'ParamBrowRForm'],
  ['mouthOpen', 'ParamMouthOpenY'],
  ['mouthForm', 'ParamMouthForm'],
  ['cheek', 'ParamCheek'],
  ['bodyAngleX', 'ParamBodyAngleX'],
  ['bodyAngleY', 'ParamBodyAngleY'],
  ['bodyAngleZ', 'ParamBodyAngleZ'],
  ['breath', 'ParamBreath'],
])

/** Reverse mapping derived from the forward map. */
const CUBISM_TO_FRIENDLY_MAP: ReadonlyMap<string, string> = new Map(
  Array.from(FRIENDLY_TO_CUBISM_ID_MAP.entries()).map(([friendly, cubism]) => [cubism, friendly]),
)

// ---------------------------------------------------------------------------
// Forward mapping: friendly name -> Cubism ID
// ---------------------------------------------------------------------------

/**
 * Converts a friendly store/model parameter name to its raw Cubism parameter ID.
 *
 * Returns the input unchanged if no mapping exists (pass-through for unmapped
 * or raw Cubism IDs that land in parameterPatches).
 */
export function toCubismId(friendlyName: string): string {
  return FRIENDLY_TO_CUBISM_ID_MAP.get(friendlyName) ?? friendlyName
}

/**
 * Converts all keys in a ParameterPatches object from friendly names to raw
 * Cubism IDs.
 *
 * @example
 * toCubismParameterPatch({ angleX: 0.1, leftEyeOpen: 0.5 })
 * // -> { ParamAngleX: 0.1, ParamEyeLOpen: 0.5 }
 */
export function toCubismParameterPatch(patches: ParameterPatches): Record<string, number> {
  const result: Record<string, number> = {}
  for (const [key, value] of Object.entries(patches)) {
    if (value === undefined)
      continue
    const cubismKey = toCubismId(key)
    result[cubismKey] = value
  }
  return result
}

// ---------------------------------------------------------------------------
// Reverse mapping: Cubism ID -> friendly name
// ---------------------------------------------------------------------------

/**
 * Converts a raw Cubism parameter ID to its friendly store/model name.
 *
 * Returns the input unchanged if no reverse mapping exists.
 */
export function toFriendlyName(cubismId: string): string {
  return CUBISM_TO_FRIENDLY_MAP.get(cubismId) ?? cubismId
}

/**
 * Converts all keys in a Record from raw Cubism IDs to friendly names.
 */
export function toFriendlyParameterPatch(patches: Record<string, number>): ParameterPatches {
  const result: ParameterPatches = {}
  for (const [key, value] of Object.entries(patches)) {
    const friendlyKey = toFriendlyName(key)
    // Avoid symbol key collision; direct assignment is safe here
    ;(result as Record<string, number>)[friendlyKey] = value
  }
  return result
}

// ---------------------------------------------------------------------------
// Bulk conversion helpers
// ---------------------------------------------------------------------------

/**
 * Returns all known friendly parameter names.
 * Useful for filtering or validation.
 */
export function allFriendlyNames(): string[] {
  return Array.from(FRIENDLY_TO_CUBISM_ID_MAP.keys())
}

/**
 * Returns all known Cubism parameter IDs.
 */
export function allCubismIds(): string[] {
  return Array.from(FRIENDLY_TO_CUBISM_ID_MAP.values())
}

/**
 * Checks whether a given key is a known friendly name.
 */
export function isFriendlyName(key: string): boolean {
  return FRIENDLY_TO_CUBISM_ID_MAP.has(key)
}

/**
 * Checks whether a given key is a known Cubism ID.
 */
export function isCubismId(key: string): boolean {
  return CUBISM_TO_FRIENDLY_MAP.has(key)
}
