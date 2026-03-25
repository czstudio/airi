/**
 * Webpage Narration Adapter — Integration Flag
 *
 * ## Purpose
 *
 * This module is the **single kill-switch** for the webpage narration integration
 * seam in Model.vue. All runtime behavior gated by this flag is:
 *
 * - **Dormant by default** (`NARRATION_INTEGRATION_ENABLED = false`)
 * - **Zero blast radius** — existing callers of Model.vue are unaffected
 * - **Rollback-safe** — set back to `false` to disable instantly
 *
 * ## How to Enable
 *
 * ```ts
 * // In your integration entry point (e.g., main.ts, a feature-boot module):
 * import { NARRATION_INTEGRATION_ENABLED } from '@proj-airi/stage-ui-live2d/config/narration-adapter'
 *
 * // Set to true to activate the seam
 * ;(NARRATION_INTEGRATION_ENABLED as boolean) = true
 * ```
 *
 * Or directly mutate the exported value before mounting Stage/Model components.
 *
 * ## What Is Gated
 *
 * When `true`, Model.vue begins watching the `webpageNarrationIntent` prop.
 * When an intent is supplied via that prop, the following are applied:
 *
 * | Intent field     | Runtime action                                           |
 * |------------------|----------------------------------------------------------|
 * | `motionTarget`   | Sets `live2dStore.currentMotion` → triggers `setMotion()` |
 * | `parameterPatches`| Merges into `live2dStore.modelParameters`                |
 * | `mouthOpen`      | Overrides `mouthOpenSize` computed for the lipsync loop  |
 *
 * Micro-trigger runtime application (`microTriggerIntents`) is NOT yet wired.
 * See `packages/stage-ui-live2d/src/adapters/webpage-narration/README.md`
 * "Future Hookup Points" for the micro-trigger integration TODO.
 *
 * ## Default Behavior
 *
 * With `NARRATION_INTEGRATION_ENABLED = false` (default):
 * - The `webpageNarrationIntent` prop is accepted but ignored
 * - No store writes, no model mutations, no side effects
 * - Existing Stage.vue / Model.vue behavior is completely unchanged
 */

/**
 * Master kill-switch for the webpage narration integration seam.
 *
 * Default: `false` — fully dormant, no runtime effect.
 * Set to `true` to activate the seam in Model.vue.
 */
export const NARRATION_INTEGRATION_ENABLED = false
