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
 * For this milestone, the flag is intentionally a **source-level constant**.
 * To activate the seam for local development, edit this file and change:
 *
 * ```ts
 * export const NARRATION_INTEGRATION_ENABLED = true
 * ```
 *
 * This keeps the integration explicit and rollback-safe. A later PR can replace
 * this with an injected runtime flag once the integration is production-ready.
 *
 * ## What Is Gated
 *
 * When `true`, Model.vue begins watching the `webpageNarrationIntent` prop.
 * A caller can also enable the seam per instance via the optional
 * `webpageNarrationEnabled` prop that now flows through Stage.vue -> Live2D.vue -> Model.vue.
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
