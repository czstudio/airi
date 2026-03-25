/**
 * Webpage Narration Adapter
 *
 * An isolated adapter layer for consuming webpage narration / performance plans
 * and mapping them to AIRI Live2D-style facial/motion/lipsync controls.
 *
 * ## Purpose
 * This adapter provides a clean, pure transformation layer that converts
 * structured performance plans (facial presets, motion presets, micro-triggers,
 * mouth open mappings) into normalized Live2D control intents.
 *
 * ## Key Types
 * - `WebpageNarrationPlan` - Input: the narration/performance plan structure
 * - `Live2DControlIntent` - Output: normalized intent ready for Live2D application
 *
 * ## Usage
 * ```ts
 * import { mapNarrationPlanToLive2DIntent } from '@proj-airi/stage-ui-live2d/adapters/webpage-narration'
 *
 * const intent = mapNarrationPlanToLive2DIntent({
 *   facialPreset: 'happy',
 *   motionPreset: 'Idle',
 *   mouthOpen: 0.5,
 *   microTriggers: [{ type: 'blink' }],
 * })
 * ```
 *
 * ## Future Hook Points
 *
 * ### Stage.vue (Special Token / Speech Runtime Boundaries)
 * The `playSpecialToken` function and `emotionsQueue` / `delaysQueue` handlers
 * in Stage.vue are the primary entry points for runtime emotion/motion control.
 * A future hook could intercept these to:
 * 1. Convert special tokens into WebpageNarrationPlan objects
 * 2. Apply the mapped Live2DControlIntent via the live2d store
 *
 * ### Model.vue (Motion & Parameter Application)
 * - `currentMotion` watcher -> `setMotion()` handles motion targets
 * - `modelParameters` watchers apply parameter patches
 * - `mouthOpenSize` computed -> `watch(mouthOpenSize, ...)` drives lipsync
 *
 * The adapter intent can be applied by:
 * 1. Setting `currentMotion.value = intent.motionTarget` when intent has motion change
 * 2. Merging `intent.parameterPatches` into `modelParameters` via store
 * 3. Passing `intent.mouthOpen` to the lipsync loop when not null
 *
 * ### motion-manager.ts (Pre/Post Plugin System)
 * The `microTriggerIntents` are designed to be consumed by a new
 * `MotionManagerPlugin` that would be registered in Model.vue's
 * `motionManagerUpdate.register(myPlugin, 'pre')` pipeline.
 *
 * ## Architecture
 * ```
 * WebpageNarrationPlan
 *        |
 *        v
 * +-----------------+
 * |   mapper.ts     |  (pure function)
 * +-----------------+
 *        |
 *        v
 * Live2DControlIntent
 *        |
 *        +-- motionTarget     --> Model.vue setMotion()
 *        +-- parameterPatches --> live2d store modelParameters
 *        +-- mouthOpen        --> lipsync loop
 *        +-- microTriggerIntents --> motion-manager plugin
 * ```
 */

export type {
  Live2DControlIntent,
  MicroTriggerIntent,
  MicroTriggerIntentType,
  MotionTarget,
  ParameterPatches,
  ResolvedTiming,
} from './live2d-control-intent'

// Re-export constants
export {
  DEFAULT_MOUTH_OPEN,
  DEFAULT_TIMING,
  FACIAL_PRESET_PATCHES,
  MICRO_TRIGGER_DELTAS,
  PARAM_CLAMP,
} from './live2d-control-intent'

// Re-export mapper functions
export {
  applyIntentToParameters,
  intentHasMotionChange,
  intentHasMouthOpen,
  mapEmotionToMotionGroup,
  mapNarrationPlanToLive2DIntent,
  mapNarrationScriptToLive2DIntents,
  summarizeIntent,
} from './mapper'

// Re-export micro-trigger-timeline helpers
export {
  allTriggeredParamIds,
  computeIntentTimeline,
  computeSingleTriggerState,
  computeTimelineState,
} from './micro-trigger-timeline'

export type {
  ActiveDelta,
  MicroTriggerTimelineState,
  TimelineParameterState,
} from './micro-trigger-timeline'

// Re-export parameter-id helpers (friendly <-> Cubism ID translation)
export {
  allCubismIds,
  allFriendlyNames,
  isCubismId,
  isFriendlyName,
  toCubismId,
  toCubismParameterPatch,
  toFriendlyName,
  toFriendlyParameterPatch,
} from './parameter-id'
// Re-export store-bridge helpers
export {
  summarizeStoreBridge,
  toCubismParameterPatch as toCubismParameterPatchFromIntent,
  toCubismParameterPatchFromPatches,
  toMouthOverride,
  toStoreMotionPatch,
  toStoreParameterPatch,
} from './store-bridge'

export type {
  MouthOverrideMetadata,
  StoreModelParameters,
  StoreMotionState,
} from './store-bridge'
// Re-export types
export type {
  MicroTrigger,
  MicroTriggerTiming,
  MicroTriggerType,
  MouthOpenMapping,
  NarrationScript,
  NarrationTiming,
  WebpageNarrationPlan,
} from './types'
