# Webpage Narration Adapter

An isolated, pure adapter layer that transforms structured webpage narration / performance plans into normalized Live2D control intents.

## Purpose

This adapter provides a clean separation between the **intent source** (a narration plan describing desired facial expression, motion, and micro-animations) and the **runtime consumer** (Stage.vue, Model.vue, motion-manager.ts). It has zero side effects and zero Vue/reactivity dependencies, making it easy to test, reason about, and extend.

## Quick Start

```ts
import { mapNarrationPlanToLive2DIntent } from '@proj-airi/stage-ui-live2d/adapters/webpage-narration'

const intent = mapNarrationPlanToLive2DIntent({
  facialPreset: 'happy',
  motionPreset: 'Idle',
  mouthOpen: 0.5,
  microTriggers: [{ type: 'blink', timing: { delay: 100, duration: 200 } }],
  parameterPatches: { ParamAngleX: 0.1 },
})

// intent.motionTarget      -> MotionTarget | null  (drive setMotion)
// intent.parameterPatches  -> ParameterPatches    (merge into modelParameters store)
// intent.mouthOpen         -> number | null       (drive lipsync loop)
// intent.microTriggerIntents -> MicroTriggerIntent[] (feed to motion-manager plugin)
```

## Input: WebpageNarrationPlan

| Field | Type | Description |
|---|---|---|
| `facialPreset` | `string` | Target expression: `happy \| sad \| angry \| think \| surprised \| curious \| question \| neutral \| awkward` |
| `motionPreset` | `string` | Live2D motion group name (e.g. `"Idle"`, `"Happy"`) |
| `microTriggers` | `MicroTrigger[]` | Instantaneous gestures: `blink \| eyeWide \| headNod \| headShake \| breath \| cheekPuff \| browRaise \| mouthSmile` |
| `mouthOpen` | `number \| MouthOpenMapping` | Direct 0-1 value, or dynamic sinusoidal mapping |
| `parameterPatches` | `Record<string, number>` | Arbitrary Live2D parameter overrides |
| `timing` | `NarrationTiming` | `duration`, `transitionIn`, `transitionOut` in ms |

## Output: Live2DControlIntent

| Field | Type | Description |
|---|---|---|
| `motionTarget` | `MotionTarget \| null` | `{ group, index?, priority? }` for `setMotion()` |
| `parameterPatches` | `ParameterPatches` | Live2D parameter overrides (e.g. `{ leftEyeOpen: 0.85, cheek: 0.35 }`) |
| `mouthOpen` | `number \| null` | Resolved 0-1 value for ParamMouthOpenY |
| `microTriggerIntents` | `MicroTriggerIntent[]` | Each includes `type`, `intensity`, `delay`, `duration`, and `parameterDeltas` |
| `timing` | `ResolvedTiming` | Resolved `{ duration, transitionIn, transitionOut }` |

## facialPreset Parameter Patch Presets

Each `facialPreset` maps to a conservative, documented set of Live2D parameter values. All values are 0-1 normalized unless noted.

| Preset | Key Parameters |
|---|---|---|
| `happy` | Raised arched brows, wide-open happy eyes, full smile, light cheek blush, slight body tilt |
| `sad` | Drooped brows, half-lidded tired eyes, downward mouth, no blush |
| `angry` | Furrowed inner brows, narrowed eyes, tight mouth, slight counter-clockwise tilt |
| `think` | One brow slightly higher, half-lidded eyes, slight smile, gentle head lean |
| `surprised` | Fully raised brows, fully open eyes, rounded open mouth |
| `curious` | One brow raised, tilted head, interested eyes |
| `question` | One brow raised, skeptical half-lidded eyes, slight head tilt |
| `neutral` | Relaxed default face; no strong expression |
| `awkward` | Slightly raised inner brows, faint uneasy smile, blush, slight tilt |

**Override behavior**: Explicit `parameterPatches` always win over preset-derived values. Explicit numeric `mouthOpen` always wins over the preset's `mouthOpen` patch.

## microTrigger Parameter Deltas

Each `microTrigger` type includes concrete `parameterDeltas` describing what Live2D parameters to animate:

| Trigger | Deltas |
|---|---|---|
| `blink` | `ParamEyeLOpen` → 0 (peakΔ 0.7), `ParamEyeROpen` → 0 (peakΔ 0.7) |
| `eyeWide` | `ParamEyeLOpen/R` → 1.0 (peakΔ 0.3), `ParamBrowLY/R` → 0.85 (peakΔ 0.35) |
| `headNod` | `ParamBodyAngleX` → 0.3 (peakΔ 0.3) |
| `headShake` | `ParamBodyAngleY` → 0.25 (peakΔ 0.5) |
| `breath` | `ParamBreath` → 0.8 (peakΔ 0.5) |
| `cheekPuff` | `ParamCheek` → 1.0 (peakΔ 0.7) |
| `browRaise` | `ParamBrowLY/R` → 0.9 (peakΔ 0.4) |
| `mouthSmile` | `ParamEyeLSmile/RSmile` → 0.9 (peakΔ 0.5), `ParamMouthForm` → 0.9 (peakΔ 0.4) |

Timing (`delay`, `duration`) is carried through `MicroTriggerIntent.timing` and scaled by `intensity`.

## Future Hookup Points & Guarded Integration Sequence

The adapter is fully isolated and dormant in this milestone. The following describes exactly where and how it would be wired in a future guarded integration PR.

### Guarded Integration Principles

1. **All integration code is conditional** — guard behind a feature flag (e.g., `window.__AIRI_WEBPAGE_NARRATION__` or a store setting)
2. **No store imports in the adapter** — the bridge uses only structural types; store is only touched at the integration site
3. **No removal of existing behavior** — the integration should be additive and reversible
4. **Test the bridge in isolation first** — all new modules have unit tests; integration tests come in the next milestone

### Suggested Integration Sequence

#### Phase 1: Motion & Parameters (store-bridge)

In `Model.vue` or a composable that owns the Live2D model lifecycle:

```ts
// Guard — only activate when the feature flag is set
const narrationEnabled = computed(() => window.__AIRI_WEBPAGE_NARRATION__ === true)

// When a new intent arrives:
function applyNarrationIntent(intent: Live2DControlIntent) {
  if (!narrationEnabled.value)
    return

  // 1. Motion target
  const motion = toStoreMotionPatch(intent)
  if (motion) {
    currentMotion.value = motion // → triggers setMotion() in existing watcher
  }

  // 2. Parameter patches (store — persists, used as base for runtime)
  const paramPatch = toStoreParameterPatch(intent)
  if (Object.keys(paramPatch).length > 0) {
    Object.assign(modelParameters, paramPatch)
  }

  // 3. Parameter patches (runtime — apply immediately to the model)
  const cubismPatch = toCubismParameterPatch(intent)
  for (const [paramId, value] of Object.entries(cubismPatch)) {
    model.setParameterValueById(paramId, value)
  }

  // 4. Mouth/lipsync override
  const override = toMouthOverride(intent)
  if (override) {
    mouthOpenSize.value = override.value // override the lipsync computed
    // Schedule deactivation on duration expiry
    if (Number.isFinite(intent.timing.duration)) {
      setTimeout(() => {
        override.active.value = false
      }, intent.timing.duration)
    }
  }
}
```

#### Phase 2: Micro-Trigger Timeline (motion-manager plugin)

Register a `MotionManagerPlugin` that consumes `computeIntentTimeline`:

```ts
// In Model.vue setup:
const microTriggerPlugin: MotionManagerPlugin = (ctx) => {
  if (!narrationEnabled.value)
    return

  // Get the current active intent from a shared ref set by Phase 1
  const intent = currentNarrationIntent.value
  if (!intent || intent.microTriggerIntents.length === 0)
    return

  // Collect baseline values for triggered params
  const baselineValues: Record<string, number> = {}
  for (const paramId of allTriggeredParamIds(intent.microTriggerIntents)) {
    baselineValues[paramId] = ctx.model.getParameterValueById(paramId) as number
  }

  // Compute timeline state at current elapsed time
  const elapsedMs = Date.now() - narrationIntentStartTime.value
  const state = computeIntentTimeline(intent, elapsedMs, baselineValues)

  // Apply active deltas
  for (const delta of state.activeDeltas) {
    ctx.model.setParameterValueById(delta.paramId, delta.currentValue)
  }

  ctx.markHandled()
}

// Register as pre-plugin so it runs before beat-sync / idle-eye-focus
motionManagerUpdate.register(microTriggerPlugin, 'pre')
```

### Exact Hook Points by File

#### Model.vue

| What | Where | How |
|---|---|---|
| `currentMotion` watcher | existing watcher on `currentMotion` | add `if (narrationEnabled) applyNarrationIntent(intent)` |
| `modelParameters` assignment | existing parameter watcher | add `Object.assign(modelParameters, paramPatch)` |
| Lipsync override | `mouthOpenSize` computed | guard with `override.active.value` ref |
| motion-manager plugin registration | `onMounted` / setup | `motionManagerUpdate.register(microTriggerPlugin, 'pre')` |

#### motion-manager.ts

| What | Where | How |
|---|---|---|
| MicroTrigger timeline plugin | New plugin function | `computeIntentTimeline(intent, elapsed, baselines)` + `setParameterValueById` loop |

#### Stage.vue

| What | Where | How |
|---|---|---|
| Token-to-plan conversion | `playSpecialToken` or emotion queue handler | `const plan = convertEmotionTokenToPlan(token)` then call `applyNarrationIntent(mapNarrationPlanToLive2DIntent(plan))` |

### Reverting the Integration

Because all integration is guarded:
- Remove the feature flag → system returns to existing behavior
- No store schema changes
- No changes to existing motion/parameter flow
- All adapter modules remain testable and re-usable

---

## Future Hookup Points (Original)

The adapter intent is designed to be consumed by three distinct runtime systems:

### 1. Model.vue — Motion & Parameter Application

```ts
// When intent has a motion change:
currentMotion.value = intent.motionTarget // -> setMotion(intent.motionTarget)

// When intent has parameter patches:
Object.assign(modelParameters, intent.parameterPatches) // merge into store

// When intent has a mouth open value (lipsync override):
mouthOpenSize.value = intent.mouthOpen // drives lipsync loop
```

**Files to touch**: `Model.vue` — `currentMotion` watcher, `modelParameters` watchers, `mouthOpenSize` computed.

### 2. motion-manager.ts — Micro-Trigger Plugin

Register a pre/post plugin in `motionManagerUpdate.register(myPlugin, 'pre')` that consumes `intent.microTriggerIntents`:

```ts
function microTriggerPlugin(intents: MicroTriggerIntent[]) {
  for (const intent of intents) {
    for (const delta of intent.parameterDeltas) {
      // Animate delta.paramId from current -> delta.target over intent.duration
      // with peak delta of delta.peakDelta, scaled by intent.intensity
    }
    // Schedule removal / reversal after intent.duration ms
  }
}
```

**File to touch**: `motion-manager.ts` — new `MotionManagerPlugin` type and registration.

### 3. Stage.vue — Special Token / Speech Runtime Boundaries

`Stage.vue` currently handles `playSpecialToken` and emotion/motion queues. A future boundary layer would intercept these and convert them to `WebpageNarrationPlan` objects:

```ts
// Hypothetical future hook in Stage.vue
function convertEmotionTokenToPlan(token: EmotionToken): WebpageNarrationPlan {
  return {
    facialPreset: token.expression,
    motionPreset: token.motion,
    mouthOpen: token.lipsync ? { baseline: 0.3, amplitude: 0.2, frequency: 1.5 } : undefined,
    microTriggers: token.gesture ? [{ type: token.gesture, timing: { duration: 500 } }] : [],
  }
}
```

**File to touch**: `Stage.vue` — new `emotionsQueue`/`delaysQueue` intercept handler.

## Constants

Exported for external use:

- `FACIAL_PRESET_PATCHES` — `ReadonlyMap<string, ParameterPatches>` — the full preset lookup table
- `MICRO_TRIGGER_DELTAS` — `ReadonlyMap<MicroTriggerIntentType, MicroTriggerParameterDelta[]>` — the full delta lookup table
- `PARAM_CLAMP` — `{ MIN, MAX, ANGLE_MIN, ANGLE_MAX }`
- `DEFAULT_TIMING` — `{ duration: Infinity, transitionIn: 0, transitionOut: 0 }`
- `DEFAULT_MOUTH_OPEN` — `{ baseline: 0, amplitude: 0.3, frequency: 1.0 }`

## Architecture

```text
WebpageNarrationPlan
        |
        v
  +------------------+
  |    mapper.ts     |  (pure function, no side effects)
  +------------------+
        |
        v
Live2DControlIntent
        |
        +-- motionTarget      --> store-bridge.ts --> live2d store currentMotion
        +-- parameterPatches --> store-bridge.ts --> live2d store modelParameters
        +-- mouthOpen         --> store-bridge.ts --> lipsync loop (mouthOpenSize)
        +-- microTriggerIntents --> micro-trigger-timeline.ts --> motion-manager plugin
        +-- timing            --> transition/easing controller
```

## New Bridge & Timeline Modules (Milestone 2)

### parameter-id.ts — Friendly <-> Cubism ID Translation

Sits at the **store / runtime boundary**. The `live2d` store's `modelParameters` uses **friendly names** (`leftEyeOpen`, `angleX`, `mouthOpen`), while the Live2D model uses **raw Cubism IDs** (`ParamEyeLOpen`, `ParamAngleX`, `ParamMouthOpenY`). This module translates between them bidirectionally.

Key functions:
- `toCubismId(friendlyName)` → `'ParamEyeLOpen'`
- `toCubismParameterPatch(patches)` → `{ ParamEyeLOpen: 0.5, ... }`
- `toFriendlyName(cubismId)` → `'leftEyeOpen'`
- `isFriendlyName(key)` / `isCubismId(key)` — guards for validation

Known mappings (see `parameter-id.ts` for full table):

| Friendly | Cubism ID |
|---|---|
| `angleX` | `ParamAngleX` |
| `leftEyeOpen` | `ParamEyeLOpen` |
| `mouthOpen` | `ParamMouthOpenY` |
| `cheek` | `ParamCheek` |
| `breath` | `ParamBreath` |
| `bodyAngleX` | `ParamBodyAngleX` |
| `leftEyebrowLR` | `ParamBrowLX` |

### store-bridge.ts — Intent -> Store Shape Conversion

Converts a `Live2DControlIntent` into the exact shapes expected by the live2d store fields, **without importing any store code** (pure structural types only).

Key functions:
- `toStoreMotionPatch(intent)` → `{ group: string, index?: number } | null` → `currentMotion.value`
- `toStoreParameterPatch(intent)` → friendly-keyed `Record<string, number>` → `Object.assign(modelParameters, patch)`
- `toCubismParameterPatch(intent)` → raw Cubism ID patch for `model.setParameterValueById()`
- `toMouthOverride(intent)` → `{ value: number, active: { value: boolean } } | null` → lipsync override
- `summarizeStoreBridge(intent)` → debug string

### micro-trigger-timeline.ts — Elapsed-Time Simulation

Pure timeline engine for `MicroTriggerIntent[]`. Given elapsed time since plan activation, returns the interpolated parameter values at that moment — suitable for driving a motion-manager plugin.

Key functions:
- `computeTimelineState(intents, elapsedMs, baselineValues)` → `{ triggerStates, activeDeltas }`
- `computeIntentTimeline(intent, elapsedMs, baselineValues)` — convenience wrapper
- `allTriggeredParamIds(intents)` → all `paramId[]` affected by the triggers

Output `activeDeltas[]` is a flat list of `{ paramId, triggerType, currentValue, targetValue, progress, intensity }` ready to be applied via `model.setParameterValueById()`.

---

## Model.vue Integration Seam (Milestone 3)

A **fully guarded, dormant integration seam** was added to `Model.vue` in this milestone. It demonstrates exactly how the adapter would be consumed — but remains completely OFF by default.

### Files Changed

| File | Role |
|---|---|
| `src/config/narration-adapter.ts` | Master kill-switch: `NARRATION_INTEGRATION_ENABLED = false` |
| `src/components/scenes/live2d/Model.vue` | Accepts `webpageNarrationIntent?` prop + guarded `applyNarrationIntent()` |
| `src/config/narration-adapter.test.ts` | Tests the guard flag defaults to `false` |

### Guard Mechanism

The master flag lives in `src/config/narration-adapter.ts`:

```ts
export const NARRATION_INTEGRATION_ENABLED = false
```

### Dormant Prop: `webpageNarrationIntent`

`Model.vue` now accepts an optional prop:

```text
// TypeScript prop definition (shown for reference only):
// webpageNarrationIntent?: Live2DControlIntent
```

The prop accepts a `Live2DControlIntent` object. When `NARRATION_INTEGRATION_ENABLED` is `false` (default), passing this prop has zero effect.

**Default behavior (unchanged):** callers that don't pass this prop are completely unaffected.

### How the Seam Applies an Intent

When both `NARRATION_INTEGRATION_ENABLED = true` **AND** a caller passes `webpageNarrationIntent`, the following sequence runs:

```text
applyNarrationIntent(intent)
  [1] motionTarget      -> live2dStore.currentMotion   -> triggers setMotion() watcher
  [2] parameterPatches  -> live2dStore.modelParameters -> triggers per-param watchers
  [3] cubism-ID patches -> model.setParameterValueById() (immediate, all params at once)
  [4] mouthOpen         -> narrationMouthOverrideActive + narrationMouthOverrideValue
                             overrides lipsync loop in the mouthOpenSize watch
```

### How to Enable (for Development)

**Step 1 — Set the flag to `true`:**

```ts
// In your feature-boot module, before mounting Stage/Model:
import { NARRATION_INTEGRATION_ENABLED } from '@proj-airi/stage-ui-live2d/config/narration-adapter'
// Mutate the exported const to activate the seam:
;

(NARRATION_INTEGRATION_ENABLED as boolean) = true
```

**Step 2 — Pass an intent to Model.vue:**

```ts
import { mapNarrationPlanToLive2DIntent } from '@proj-airi/stage-ui-live2d/adapters/webpage-narration'

const intent = mapNarrationPlanToLive2DIntent({
  facialPreset: 'happy',
  motionPreset: 'Idle',
  mouthOpen: 0.5,
})

// In your component template, pass the intent as a prop to Model.vue
```

### What Is NOT Yet Wired (TODOs)

| Feature | Status | Notes |
|---|---|---|
| Motion + Parameters + Mouth override | ✅ DONE | Fully wired behind guard |
| `microTriggerIntents` runtime | TODO | Requires motion-manager plugin registration; see Phase 2 in README |

### Reverting

Set `NARRATION_INTEGRATION_ENABLED = false` — the seam becomes completely inert, no store writes, no model mutations, no side effects. Revert the flag to return to the dormant state.
