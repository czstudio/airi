# AI Tech Web Narrator Design

## Background

Project AIRI already has the rendering and playback primitives needed for a convincing presenter experience:

- [apps/stage-web/src/pages/narration.vue](/Users/cz/projects/airi/apps/stage-web/src/pages/narration.vue) and [apps/stage-web/src/pages/narration-vertical.vue](/Users/cz/projects/airi/apps/stage-web/src/pages/narration-vertical.vue) prove the basic webpage narration flow.
- [packages/stage-ui/src/components/scenes/Stage.vue](/Users/cz/projects/airi/packages/stage-ui/src/components/scenes/Stage.vue) already owns streamed speech playback, captioning, and Live2D lip-sync playback loops.
- [packages/stage-ui-live2d/src/components/scenes/live2d/Model.vue](/Users/cz/projects/airi/packages/stage-ui-live2d/src/components/scenes/live2d/Model.vue) already accepts `webpageNarrationIntent` and can apply motion, expression, and mouth overrides.

What is missing is the middle layer between "a webpage exists" and "AIRI can teach it well":

- The current demo mostly summarizes extracted text instead of teaching AI technical content.
- There is no reusable orchestration package for webpage study, research gap filling, lesson planning, and performance cue generation.
- There is no dedicated search/research adapter for supplementing a webpage with API-backed external evidence.
- The Web demo and future Electron experience do not yet share a stable host-agnostic narration core.

## Goals

- Build a reusable narration core that can study AI technical webpages, not just summarize them.
- Allow API-backed online research to fill important knowledge gaps when the webpage alone is insufficient.
- Preserve the original AIRI avatar and rendering pipeline instead of replacing her with a new presenter system.
- Keep AIRI movable to any position during narration in Web and Electron shells.
- Drive expressions, motions, and mouth/lip-sync cues from structured narration segments so the performance matches the spoken content.
- Make the same core logic usable from Web and Electron through host-specific adapters.

## Non-Goals

- Building a full browser engine or replacing Electron with a custom browsing shell in the first milestone.
- Solving perfect DOM-level control for every arbitrary remote page in Web.
- Replacing the current speech runtime or Live2D renderer.
- Introducing backward-compatibility shims for legacy narration behavior.

## Product Constraints

### Original AIRI Identity

The presenter must remain recognizably AIRI:

- Reuse the currently selected AIRI stage model from the existing settings flow.
- Keep the current Live2D renderer and Stage pipeline as the primary presentation path.
- Do not fork or replace AIRI's avatar assets for this feature.

### Free Positioning

The presenter must stay movable:

- Web must keep the draggable floating AIRI stage behavior already present in [apps/stage-web/src/pages/narration.vue](/Users/cz/projects/airi/apps/stage-web/src/pages/narration.vue).
- Electron must provide a comparable movable widget window using the existing widgets manager before attempting a more invasive browser-embedded shell.
- Position persistence is part of the shell, not the narration core.

### Expression and Lip-Sync Fidelity

The performance must line up with the spoken script:

- Each narration segment must produce semantic performance cues, not only plain text.
- Cue output must map cleanly onto the existing Live2D narration adapter and Stage speech runtime.
- Mouth motion must stay driven by the actual playback path whenever audio is available; fallback mouth overrides are only allowed when needed for silent or degraded states.

## Architecture

## Core Package

Create a new package:

- `packages/stage-narration`

This package is host-agnostic and owns only the reusable narration logic:

- schema and types
- prompt templates
- study and lesson planning pipeline
- research evidence normalization
- performance cue generation
- orchestration state machine

It must not depend on Vue components, Electron runtime objects, or DOM APIs directly.

## Host Adapters

The core consumes interfaces provided by each host:

- `PageSourceAdapter`
- `ResearchAdapter`
- `PresentationAdapter`

### Web Host

The Web shell continues to use:

- URL input
- readable extraction
- iframe preview
- draggable floating AIRI presenter

The Web host is responsible for:

- extracting readable page content
- optionally focusing or scrolling same-origin content
- rendering AIRI and subtitles

### Electron Host

The first Electron version uses the existing widgets system:

- [apps/stage-tamagotchi/src/main/windows/widgets/index.ts](/Users/cz/projects/airi/apps/stage-tamagotchi/src/main/windows/widgets/index.ts)
- [apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.ts](/Users/cz/projects/airi/apps/stage-tamagotchi/src/renderer/stores/tools/builtin/widgets.ts)

This keeps the first desktop rollout low-risk:

- AIRI can narrate alongside other content as a movable widget.
- The feature is decoupled from a future BrowserView or WebContentsView implementation.

## Research Layer

The project currently has provider abstractions for chat, embed, speech, and transcription in [packages/stage-ui/src/stores/providers.ts](/Users/cz/projects/airi/packages/stage-ui/src/stores/providers.ts), but no dedicated research/search provider category.

The narration feature therefore introduces a separate research abstraction instead of forcing search into the current provider taxonomy.

The abstraction surface is:

- `search(query, options)`
- `fetch(url, options)`
- `extractReadable(url, options)`

The first implementation should support one or more API-backed adapters for web search and readable extraction, but the orchestration core must stay vendor-neutral.

## Narration Pipeline

The narration flow is fixed into four stages.

### 1. Page Study

Input:

- page title
- readable content
- code blocks
- metadata

Output:

- page type
- audience estimate
- prerequisites
- concepts
- learning goals
- unresolved gaps

### 2. Research Gap Filling

Input:

- unresolved gaps from page study

Output:

- evidence items with source URLs and confidence

Rules:

- page content remains the primary source
- external evidence supplements but does not override the page's intent
- official docs, source repositories, papers, and primary project documentation are preferred

### 3. Lesson Directing

Input:

- page study result
- evidence list

Output:

- ordered lesson segments
- each segment explains one idea only
- each segment contains a takeaway and a quiz or reflective prompt

### 4. Performance Directing

Input:

- lesson segments

Output:

- selector or focus target
- motion and facial preset
- mouth energy
- voice style and pace

This output is semantic and later mapped onto the existing Live2D control adapter.

## Data Contracts

The feature introduces four primary contracts.

### PageStudy

Describes what the page is about and what is missing for a good explanation.

### ResearchEvidence

Stores external evidence with:

- claim
- source URL
- source type
- confidence
- linkage to the gap or segment it supports

### LessonPlan

Stores the teaching structure:

- tone
- ordered segments
- takeaway per segment
- quiz or reflection prompt

### PerformanceSegment

Stores presentation instructions:

- script
- focus selector
- avatar expression and motion
- voice pacing metadata

## Prompt Design

Prompts are intentionally separated so each stage has a narrow responsibility.

### `page-study`

Purpose:

- classify the page
- identify what a learner needs
- extract knowledge gaps

Hard rules:

- do not produce a final narration script
- do not invent facts outside the page

### `research-gap-filler`

Purpose:

- turn knowledge gaps into targeted research requests
- produce evidence-backed supplements

Hard rules:

- return structured evidence only
- include URLs and confidence
- prefer primary sources

### `lesson-director`

Purpose:

- turn the page plus evidence into a teachable sequence

Tone:

- cute technical podcast host
- clear and playful, not childish
- helpful metaphors are allowed
- filler and hype are not allowed

### `performance-director`

Purpose:

- transform lesson segments into AIRI performance cues

Hard rules:

- output semantic cues only
- do not output raw Live2D internal parameter IDs

## Runtime State Machine

The reusable core should expose explicit states:

- `idle`
- `page-selected`
- `page-studied`
- `research-enriched`
- `lesson-planned`
- `performance-queued`
- `performing`
- `completed`
- `degraded`
- `error`

This keeps shell behavior predictable across Web and Electron.

## Degradation Policy

The system must degrade gracefully instead of collapsing.

### If page extraction fails

- allow manual paste fallback
- continue with local page-only narration when possible

### If research API fails

- skip gap filling
- continue with page-only teaching

### If TTS fails

- continue with structured subtitles
- keep expression cues if stage rendering is still active

### If selector targeting fails

- continue the segment without focused scrolling or highlighting

### If Live2D rendering fails

- continue with text and audio only

## Testing Strategy

Testing should be layered.

### Contract Tests

- schema validation for study, evidence, lesson, and performance outputs

### Prompt Contract Tests

- assert structured output shape
- assert evidence linkage
- assert segment count and required fields

### Adapter Tests

- page extraction paths
- research adapter normalization
- shell drag/persistence behavior

### Integration Tests

- end-to-end segment flow into Stage and Live2D narration intent handling

## Rollout Plan

### Milestone 1

- create `packages/stage-narration`
- add schemas, prompt builders, and pipeline orchestration

### Milestone 2

- migrate Web narration pages to use the new package
- keep the draggable AIRI floating shell

### Milestone 3

- add Electron movable narrator widget integration

### Milestone 4

- improve research providers, voice presets, and richer performance cues

## Open Questions Resolved in This Design

- The feature is package-first, not page-first.
- Search and research stay separate from existing chat and speech provider categories.
- Web and Electron do not need identical shells, only identical core narration logic.
- AIRI's original avatar remains the default and required presenter identity.
- Free positioning, expression control, and lip-sync alignment are treated as product requirements, not polish.
