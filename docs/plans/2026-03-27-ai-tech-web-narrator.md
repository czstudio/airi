# AI Tech Web Narrator Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a reusable AIRI narration core that studies AI technical webpages, supplements them with API-backed research, and drives the original movable AIRI avatar with matching expressions and lip-sync across Web and Electron shells.

**Architecture:** Add a new host-agnostic `packages/stage-narration` package for schemas, prompts, research orchestration, lesson planning, and performance cues. Keep Web and Electron as thin shells that provide adapters and continue to reuse the existing Stage and Live2D runtime instead of replacing AIRI's avatar or speech pipeline.

**Tech Stack:** TypeScript, Valibot, tsdown, Vitest, Vue 3, Pinia, UnoCSS, Electron, Eventa, existing Stage and Live2D narration adapter.

---

### Task 1: Scaffold `packages/stage-narration`

**Files:**
- Create: `packages/stage-narration/package.json`
- Create: `packages/stage-narration/README.md`
- Create: `packages/stage-narration/tsconfig.json`
- Create: `packages/stage-narration/tsdown.config.ts`
- Create: `packages/stage-narration/vitest.config.ts`
- Create: `packages/stage-narration/src/index.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'

import * as narration from './index'

describe('stage-narration package exports', () => {
  it('exports the public package surface', () => {
    expect(narration).toHaveProperty('createNarrationPipeline')
    expect(narration).toHaveProperty('pageStudySchema')
    expect(narration).toHaveProperty('lessonPlanSchema')
  })
})
```

Save as `packages/stage-narration/src/index.test.ts`.

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run packages/stage-narration/src/index.test.ts`
Expected: FAIL because the package and exports do not exist yet.

**Step 3: Write minimal implementation**

- Add package metadata using the same style as `packages/pipelines-audio/package.json`.
- Use `tsdown` with a single `src/index.ts` entry.
- Export placeholder symbols from `src/index.ts` so the package surface exists.
- Add a README that explains what the package does, when to use it, and when not to use it.

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run packages/stage-narration/src/index.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/stage-narration
git commit -m "feat: scaffold stage narration package"
```

### Task 2: Define narration schemas and core contracts

**Files:**
- Create: `packages/stage-narration/src/schemas/page-study.ts`
- Create: `packages/stage-narration/src/schemas/research-evidence.ts`
- Create: `packages/stage-narration/src/schemas/lesson-plan.ts`
- Create: `packages/stage-narration/src/schemas/performance-segment.ts`
- Create: `packages/stage-narration/src/schemas/index.ts`
- Modify: `packages/stage-narration/src/index.ts`
- Test: `packages/stage-narration/src/schemas/contracts.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'

import {
  lessonPlanSchema,
  pageStudySchema,
  performanceSegmentSchema,
  researchEvidenceSchema,
} from './index'

describe('narration schemas', () => {
  it('accepts a valid page study payload', () => {
    const result = pageStudySchema.safeParse({
      pageType: 'tutorial',
      title: 'Intro to RAG',
      audience: 'beginner',
      summary: 'A page about retrieval augmented generation.',
      prerequisites: ['LLM basics'],
      concepts: [],
      learningGoals: ['Understand the retrieval step'],
      gaps: [],
    })

    expect(result.success).toBe(true)
  })

  it('requires evidence urls and linkage', () => {
    const result = researchEvidenceSchema.safeParse({
      items: [{ claim: 'test' }],
    })

    expect(result.success).toBe(false)
  })

  it('requires scripts and avatar cues on performance segments', () => {
    const result = performanceSegmentSchema.safeParse({
      segmentId: 'seg-1',
      script: '',
    })

    expect(result.success).toBe(false)
  })

  it('requires ordered lesson segments', () => {
    const result = lessonPlanSchema.safeParse({
      tone: 'cute-podcast',
      segments: [],
    })

    expect(result.success).toBe(false)
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run packages/stage-narration/src/schemas/contracts.test.ts`
Expected: FAIL because the schemas do not exist.

**Step 3: Write minimal implementation**

- Implement the four contracts with Valibot.
- Export strongly typed schema helpers from `src/index.ts`.
- Encode the AIRI presentation requirements directly into the contract:
  - segment script is required
  - avatar cue is required
  - focus selector is optional
  - voice metadata is optional but structured

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run packages/stage-narration/src/schemas/contracts.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/stage-narration/src
git commit -m "feat: add stage narration schemas"
```

### Task 3: Implement prompt template builders and output contracts

**Files:**
- Create: `packages/stage-narration/src/prompts/page-study.ts`
- Create: `packages/stage-narration/src/prompts/research-gap-filler.ts`
- Create: `packages/stage-narration/src/prompts/lesson-director.ts`
- Create: `packages/stage-narration/src/prompts/performance-director.ts`
- Create: `packages/stage-narration/src/prompts/index.ts`
- Modify: `packages/stage-narration/src/index.ts`
- Test: `packages/stage-narration/src/prompts/prompt-contracts.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'

import {
  buildLessonDirectorPrompt,
  buildPageStudyPrompt,
  buildPerformanceDirectorPrompt,
  buildResearchGapFillerPrompt,
} from './index'

describe('prompt builders', () => {
  it('forces structured output and primary-source research', () => {
    const prompt = buildResearchGapFillerPrompt({
      title: 'Intro to RAG',
      gaps: [{ question: 'Why use a vector database?', reason: 'The page skips it.' }],
    })

    expect(prompt).toContain('official docs')
    expect(prompt).toContain('JSON')
    expect(prompt).toContain('sourceUrl')
  })

  it('keeps the lesson tone as a cute technical podcast host', () => {
    const prompt = buildLessonDirectorPrompt({
      title: 'Intro to RAG',
      summary: 'A page about retrieval augmented generation.',
    })

    expect(prompt).toContain('cute technical podcast host')
  })

  it('forbids raw Live2D parameter ids in performance output', () => {
    const prompt = buildPerformanceDirectorPrompt({
      segments: [{ id: 'seg-1', title: 'Focus', takeaway: 'Takeaway' }],
    })

    expect(prompt).toContain('Do not output raw Live2D parameter IDs')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run packages/stage-narration/src/prompts/prompt-contracts.test.ts`
Expected: FAIL because the prompt builders do not exist.

**Step 3: Write minimal implementation**

- Add pure prompt builder functions only.
- Encode the fixed four-stage pipeline.
- Bake in these hard requirements:
  - webpage content is primary evidence
  - external research is supplemental only
  - output must be JSON
  - lesson tone is clear and playful
  - performance output must stay semantic

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run packages/stage-narration/src/prompts/prompt-contracts.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/stage-narration/src/prompts packages/stage-narration/src/index.ts
git commit -m "feat: add stage narration prompt builders"
```

### Task 4: Implement the narration pipeline and adapter interfaces

**Files:**
- Create: `packages/stage-narration/src/adapters/types.ts`
- Create: `packages/stage-narration/src/pipeline/create-narration-pipeline.ts`
- Create: `packages/stage-narration/src/pipeline/index.ts`
- Modify: `packages/stage-narration/src/index.ts`
- Test: `packages/stage-narration/src/pipeline/create-narration-pipeline.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it, vi } from 'vitest'

import { createNarrationPipeline } from './index'

describe('createNarrationPipeline', () => {
  it('runs page study, optional research, lesson planning, and performance planning in order', async () => {
    const calls: string[] = []

    const pipeline = createNarrationPipeline({
      studyPage: async () => {
        calls.push('study')
        return { title: 'Intro to RAG', gaps: [{ question: 'Why vector db?', reason: 'missing' }] }
      },
      fillResearchGaps: async () => {
        calls.push('research')
        return { items: [] }
      },
      buildLessonPlan: async () => {
        calls.push('lesson')
        return { tone: 'cute-podcast', segments: [{ id: 'seg-1', title: 'Intro', script: 'text', takeaway: 'x', quiz: 'y', evidenceRefs: [] }] }
      },
      buildPerformancePlan: async () => {
        calls.push('performance')
        return { voiceProfile: { style: 'cute-podcast', rate: 1, pitch: 1, energy: 0.8 }, segments: [] }
      },
    })

    await pipeline.run({
      source: { title: 'Intro to RAG', text: 'RAG combines retrieval and generation.' },
    })

    expect(calls).toEqual(['study', 'research', 'lesson', 'performance'])
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run packages/stage-narration/src/pipeline/create-narration-pipeline.test.ts`
Expected: FAIL because the pipeline and adapter interfaces do not exist.

**Step 3: Write minimal implementation**

- Add host-agnostic interfaces for page source, research, and presentation planning.
- Implement a pure orchestration runner with explicit state transitions.
- Keep the pipeline free of Vue, Electron, and DOM dependencies.

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run packages/stage-narration/src/pipeline/create-narration-pipeline.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add packages/stage-narration/src/adapters packages/stage-narration/src/pipeline packages/stage-narration/src/index.ts
git commit -m "feat: add stage narration pipeline"
```

### Task 5: Integrate the Web narration pages with the new package

**Files:**
- Modify: `apps/stage-web/src/pages/narration.vue`
- Modify: `apps/stage-web/src/pages/narration-vertical.vue`
- Create: `apps/stage-web/src/composables/narration/use-web-narration-session.ts`
- Create: `apps/stage-web/src/composables/narration/use-web-page-source.ts`
- Create: `apps/stage-web/src/composables/narration/use-web-research.ts`
- Test: `apps/stage-web/src/composables/narration/use-web-narration-session.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'

import { createWebNarrationSessionModel } from './use-web-narration-session'

describe('createWebNarrationSessionModel', () => {
  it('keeps the floating AIRI presenter draggable while swapping narration content', () => {
    const session = createWebNarrationSessionModel()

    session.restorePosition({ x: 120, y: 240 })
    session.beginNarration({ title: 'Intro to RAG' })

    expect(session.stagePosition.value).toEqual({ x: 120, y: 240 })
    expect(session.state.value).toBe('presenting')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run apps/stage-web/src/composables/narration/use-web-narration-session.test.ts`
Expected: FAIL because the new composables do not exist.

**Step 3: Write minimal implementation**

- Move page extraction, narration session state, and shell behavior out of the page SFCs.
- Keep [apps/stage-web/src/pages/narration.vue](/Users/cz/projects/airi/apps/stage-web/src/pages/narration.vue) and [apps/stage-web/src/pages/narration-vertical.vue](/Users/cz/projects/airi/apps/stage-web/src/pages/narration-vertical.vue) as thin composition surfaces.
- Preserve the current floating AIRI stage and local-storage-backed drag position.
- Make the pages consume `packages/stage-narration` outputs instead of hand-building a single prompt inline.

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run apps/stage-web/src/composables/narration/use-web-narration-session.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add apps/stage-web/src/pages/narration.vue apps/stage-web/src/pages/narration-vertical.vue apps/stage-web/src/composables/narration
git commit -m "feat: migrate web narration pages to stage narration core"
```

### Task 6: Drive AIRI expressions and lip-sync from performance segments

**Files:**
- Modify: `apps/stage-web/src/composables/narration/use-web-narration-session.ts`
- Modify: `apps/stage-web/src/pages/narration.vue`
- Modify: `apps/stage-web/src/pages/narration-vertical.vue`
- Test: `apps/stage-web/src/composables/narration/use-web-narration-session.test.ts`
- Verify: `packages/stage-ui/src/components/scenes/Stage.vue`
- Verify: `packages/stage-ui-live2d/src/components/scenes/live2d/Model.vue`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'

import { createWebNarrationSessionModel } from './use-web-narration-session'

describe('performance segment application', () => {
  it('emits semantic narration intent data for the active segment', () => {
    const session = createWebNarrationSessionModel()

    session.applyPerformanceSegment({
      segmentId: 'seg-1',
      script: 'Let us start with the problem this page is solving.',
      avatar: {
        facialPreset: 'curious',
        motionPreset: 'Think',
        mouthEnergy: 0.18,
      },
    })

    expect(session.webpageNarrationIntent.value).toBeTruthy()
    expect(session.currentScript.value).toContain('problem')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run apps/stage-web/src/composables/narration/use-web-narration-session.test.ts`
Expected: FAIL because segment application is not wired.

**Step 3: Write minimal implementation**

- Convert performance segments into `webpageNarrationIntent` values using the existing Live2D narration adapter.
- Keep speech playback routed through the existing Stage speech runtime so mouth movement still follows real playback.
- Treat `mouthEnergy` as a semantic hint that complements, but does not replace, the existing lip-sync path.
- Keep AIRI's original avatar path untouched by continuing to use the current stage model settings.

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run apps/stage-web/src/composables/narration/use-web-narration-session.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add apps/stage-web/src/composables/narration apps/stage-web/src/pages/narration.vue apps/stage-web/src/pages/narration-vertical.vue
git commit -m "feat: drive airi narration performance from structured segments"
```

### Task 7: Add the Electron movable narrator widget shell

**Files:**
- Create: `apps/stage-tamagotchi/src/renderer/widgets/web-narrator.vue`
- Modify: `apps/stage-tamagotchi/src/renderer/pages/widgets.vue`
- Create: `apps/stage-tamagotchi/src/renderer/composables/narration/use-electron-narration-widget.ts`
- Modify: `apps/stage-tamagotchi/src/main/windows/widgets/index.ts`
- Test: `apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'

import { executeWidgetAction } from './widgets'

describe('stage_widgets narrator support', () => {
  it('allows spawning a web narrator widget payload', async () => {
    const result = await executeWidgetAction({
      action: 'spawn',
      id: 'narrator-1',
      componentName: 'web-narrator',
      componentProps: JSON.stringify({ title: 'Intro to RAG' }),
      size: 'm',
      ttlSeconds: 0,
    }, {
      invokers: {
        prepareWindow: async () => 'narrator-1',
        openWindow: async () => undefined,
        addWidget: async () => 'narrator-1',
        updateWidget: async () => undefined,
        removeWidget: async () => undefined,
        clearWidgets: async () => undefined,
      },
    })

    expect(result).toContain('Spawned widget')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.test.ts`
Expected: FAIL because there is no narrator widget component or supported renderer entry.

**Step 3: Write minimal implementation**

- Add a `web-narrator` widget component that renders the original AIRI stage plus narration controls.
- Register the widget in the widgets page resolver.
- Reuse the movable widget window shell instead of building BrowserView integration in this milestone.

**Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.test.ts`
Expected: PASS.

**Step 5: Commit**

```bash
git add apps/stage-tamagotchi/src/renderer/widgets apps/stage-tamagotchi/src/renderer/pages/widgets.vue apps/stage-tamagotchi/src/main/windows/widgets/index.ts apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.test.ts
git commit -m "feat: add electron narration widget shell"
```

### Task 8: Documentation and full verification

**Files:**
- Modify: `apps/stage-web/README.md`
- Create: `packages/stage-narration/README.md` if not already complete
- Optionally modify: `apps/stage-tamagotchi/README.md`
- Verify: `docs/plans/2026-03-27-ai-tech-web-narrator-design.md`

**Step 1: Write the failing test**

Use verification as the failing gate instead of a unit test:

- Missing package README details
- Missing shell integration notes
- Missing verification commands

**Step 2: Run verification to show gaps**

Run:

```bash
pnpm -F @proj-airi/stage-web typecheck
pnpm -F @proj-airi/stage-web exec vitest run apps/stage-web/src/composables/narration/use-web-narration-session.test.ts
pnpm -F @proj-airi/stage-tamagotchi exec vitest run apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.test.ts
pnpm -F @proj-airi/stage-narration typecheck
pnpm -F @proj-airi/stage-narration exec vitest run
pnpm lint:fix
```

Expected before completion: any missing docs or verification failures must be fixed before claiming success.

**Step 3: Write minimal implementation**

- Finish README files with what the package or app does, how to use it, when to use it, and when not to use it.
- Document the narrator shell behavior and degradation rules.

**Step 4: Run verification to verify it passes**

Run the same commands again.
Expected: all targeted checks pass.

**Step 5: Commit**

```bash
git add apps/stage-web/README.md packages/stage-narration/README.md apps/stage-tamagotchi/README.md
git commit -m "docs: document ai tech web narrator flows"
```
