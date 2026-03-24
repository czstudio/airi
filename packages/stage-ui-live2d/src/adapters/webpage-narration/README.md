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

## Future Hookup Points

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
        +-- motionTarget      --> Model.vue setMotion()
        +-- parameterPatches --> live2d store modelParameters
        +-- mouthOpen         --> lipsync loop (mouthOpenSize)
        +-- microTriggerIntents --> motion-manager plugin
        +-- timing            --> transition/easing controller
```
