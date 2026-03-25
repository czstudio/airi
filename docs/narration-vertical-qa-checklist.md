# Narration Vertical QA Checklist

Basis: current demo route at `apps/stage-web/src/pages/narration.vue` with a fixed floating `WidgetStage`, iframe preview, Jina/AllOrigins extraction fallback, and browser `speechSynthesis` fallback when no AI provider is configured.

## Functional Checklist

- [ ] Open `/narration` and confirm the page loads with sample content, status text, and a visible AIRI stage.
- [ ] Verify `用示例内容` resets the demo to the built-in article and returns the state to `ready`.
- [ ] Enter a valid URL, trigger `加载页面`, and confirm the iframe updates plus extraction attempts run.
- [ ] Confirm extraction falls back in order: same-origin iframe read when available, then Jina, then AllOrigins, then manual paste guidance.
- [ ] Confirm invalid or empty URLs surface an actionable error state instead of a silent failure.
- [ ] Start narration with sample content and no provider configured; confirm transcript appears, browser speech fallback starts, and state transitions to `done`.
- [ ] Start narration with a configured provider; confirm transcript streams during `presenting` and final text lands on response end.
- [ ] Paste manual text and confirm it overrides extracted content for narration.
- [ ] Confirm repeated runs do not duplicate transcript hooks or leave the stage stuck in `presenting`.
- [ ] Confirm stage reset returns the floating AIRI card to a safe default position.

## Mobile Layout Risks

- The floating stage is fixed at `14rem x 19rem` on mobile and can consume too much of a 9:16 viewport before any content is read.
- Stage dragging is mouse-only (`mousedown` / `mousemove` / `mouseup`), so touch users cannot reposition it on a real phone.
- The iframe is capped with `height: min(56vh, 720px)`, which is likely to create double-scroll behavior and push transcript controls below the fold in portrait.
- The extraction toast at top-right and the fixed stage can collide with the header, URL bar, or soft keyboard on smaller devices.
- Cursor-follow focus uses `useMouse`, so the Live2D gaze behavior is likely inert or inconsistent on touch-only devices.

## Accessibility Notes

- Add an `iframe` title before shipping; the current preview iframe has no accessible name.
- Treat status text and live transcript as `aria-live` regions so loading, fallback, and completion updates are announced.
- Ensure the portrait flow does not depend on drag; provide a touch-friendly reposition affordance or a non-overlapping default layout.
- Verify visible focus styles on the URL input, textarea, and all buttons.
- Recheck contrast for neutral-on-neutral UI and disabled CTA states in bright mobile conditions.
- Respect reduced-motion preferences for stage animation if the portrait demo is meant for broad public testing.

## Performance Cautions

- First load can stall on `settingsStore.updateStageModel()` and model asset resolution before the stage becomes interactive.
- Running Live2D, an iframe, extraction fetches, and transcript updates together is likely the main mobile bottleneck.
- Cross-origin extraction through Jina and AllOrigins is latency-prone and should be treated as best-effort, not deterministic.
- Browser speech synthesis quality and voice availability vary heavily across mobile browsers; cold-start and repeat-run behavior need device coverage.
- The current route is a large single-file demo; portrait-only changes risk regressions because layout, extraction, narration, and stage behavior are coupled in one component.

## Smoke-Test Commands

Preflight run in this worktree:

```bash
test -d node_modules && echo node_modules-present || echo node_modules-missing
test -f pnpm-lock.yaml && echo pnpm-lock-present || echo pnpm-lock-missing
```

Exact results in `/tmp/airi-agents/vertical-qa`:

```text
node_modules-missing
pnpm-lock-present
```

Attempted validation commands and exact results:

```bash
pnpm -F @proj-airi/stage-web typecheck
```

```text
> @proj-airi/stage-web@ typecheck /private/tmp/airi-agents/vertical-qa/apps/stage-web
> vue-tsc --noEmit

command not found: vue-tsc
/private/tmp/airi-agents/vertical-qa/apps/stage-web:
ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL @proj-airi/stage-web@ typecheck: `vue-tsc --noEmit`
Exit status 127
WARN Local package.json exists, but node_modules missing, did you mean to install?
```

```bash
pnpm lint:fix
```

```text
> @proj-airi/root@0.9.0-alpha.18 lint:fix /private/tmp/airi-agents/vertical-qa
> moeru-lint --fix .

command not found: moeru-lint
ELIFECYCLE Command failed with exit code 127.
WARN Local package.json exists, but node_modules missing, did you mean to install?
```

When dependencies are installed, use:

```bash
pnpm -F @proj-airi/stage-web dev
# open http://localhost:5173/narration

pnpm -F @proj-airi/stage-web typecheck
pnpm lint:fix
```

## Acceptance Criteria For A Douyin-Style Portrait Demo

- The demo works end-to-end in a 9:16 mobile viewport without horizontal scroll or clipped controls.
- The stage, primary CTA, and current transcript are all reachable without requiring desktop-only drag behavior.
- The default portrait layout keeps AIRI visible without covering the start button, status text, or manual-paste recovery path.
- Sample-content narration completes successfully with clear transcript updates and a visible `done` state.
- Extraction failure does not dead-end the flow; manual paste remains obvious and usable.
- No uncaught console errors appear during the happy path: open page, use sample content, start narration, finish narration, rerun.
- The demo remains understandable with motion reduced, keyboard navigation, and screen-reader announcements for status changes.
