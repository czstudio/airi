<script setup lang="ts">
import { computed } from 'vue'

interface Rect { height: number, label?: string, width: number, x: number, y: number }
interface CursorPoint { x: number, y: number }
interface CursorDraft {
  durationMs?: number
  endX: number
  endY: number
  startX: number
  startY: number
}

const props = withDefaults(defineProps<{
  accent?: string
  cursor?: CursorDraft
  cursorPath?: CursorPoint[]
  highlight?: Rect
  intensity?: 'soft' | 'bold'
  lines?: string[]
  prompt?: string
  script?: string[]
  summary?: string
  title?: string
}>(), {
  accent: '#f59e0b',
  cursor: () => ({ durationMs: 1800, endX: 72, endY: 36, startX: 18, startY: 76 }),
  cursorPath: () => ([] as CursorPoint[]),
  highlight: () => ({ height: 22, label: 'Focus here', width: 54, x: 18, y: 18 }),
  intensity: 'soft',
  lines: () => ([] as string[]),
  prompt: '',
  script: () => ([] as string[]),
  summary: '',
  title: 'Teaching Overlay',
})

const resolvedLines = computed(() => props.lines.length > 0 ? props.lines : props.script)
const resolvedCursorPath = computed(() => {
  if (props.cursorPath.length > 0)
    return props.cursorPath

  return [
    { x: props.cursor.startX, y: props.cursor.startY },
    { x: props.cursor.endX, y: props.cursor.endY },
  ]
})

const cursorPathString = computed(() => resolvedCursorPath.value.map(point => `${point.x},${point.y}`).join(' '))
const highlightStyle = computed(() => ({
  borderColor: props.accent,
  boxShadow: `0 0 30px ${props.accent}88`,
  height: `${props.highlight.height}%`,
  left: `${props.highlight.x}%`,
  top: `${props.highlight.y}%`,
  width: `${props.highlight.width}%`,
}))

const highlightLabelStyle = computed(() => ({
  color: props.accent,
  left: `${props.highlight.x}%`,
  top: `${Math.max(0, props.highlight.y - 5)}%`,
}))

const cursorStyle = computed(() => ({
  '--cursor-end-x': `${props.cursor.endX}%`,
  '--cursor-end-y': `${props.cursor.endY}%`,
  '--cursor-start-x': `${props.cursor.startX}%`,
  '--cursor-start-y': `${props.cursor.startY}%`,
  '--cursor-travel-ms': `${props.cursor.durationMs ?? 1800}ms`,
  'borderColor': props.accent,
  'boxShadow': `0 0 18px ${props.accent}cc`,
}))
</script>

<template>
  <div class="overlay">
    <div class="backdrop" />
    <div class="content" :class="`content-${intensity}`">
      <header>
        <h1>{{ title }}</h1>
        <p v-if="summary">
          {{ summary }}
        </p>
        <p v-if="prompt" class="prompt">
          {{ prompt }}
        </p>
      </header>

      <section v-if="resolvedLines.length" class="script">
        <p v-for="(line, index) in resolvedLines" :key="`${index}-${line}`" class="script-line">
          <span>{{ index + 1 }}</span>
          {{ line }}
        </p>
      </section>

      <footer>
        <p>Teaching overlay preview · synced with the desktop scene studio</p>
      </footer>
    </div>

    <div class="highlight" :style="highlightStyle" />
    <div v-if="highlight.label" class="highlight-label" :style="highlightLabelStyle">
      {{ highlight.label }}
    </div>

    <svg class="cursor-path" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline
        :points="cursorPathString"
        fill="none"
        :stroke="accent"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>

    <div class="cursor" :class="`cursor-${intensity}`" :style="cursorStyle" />
  </div>
</template>

<style scoped>
.overlay {
  position: relative;
  height: 100%;
  width: 100%;
  overflow: hidden;
  pointer-events: none;
  font-family: 'Bebas Neue', 'Avenir Next Condensed', 'Arial Narrow', sans-serif;
}

.backdrop {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 18% 18%, rgba(255, 255, 255, 0.08), transparent 36%),
    linear-gradient(145deg, rgba(10, 13, 18, 0.88), rgba(3, 4, 6, 0.95));
  mix-blend-mode: screen;
}

.content {
  position: absolute;
  bottom: 24px;
  left: 24px;
  max-width: min(360px, calc(100% - 48px));
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 18px;
  padding: 16px 18px;
  backdrop-filter: blur(16px);
  box-shadow: 0 30px 60px rgba(0, 0, 0, 0.45);
  color: #fff;
}

.content-soft {
  background: linear-gradient(180deg, rgba(18, 24, 34, 0.82), rgba(7, 9, 12, 0.76));
}

.content-bold {
  background: linear-gradient(145deg, rgba(176, 48, 48, 0.82), rgba(240, 146, 24, 0.76));
}

.content h1 {
  margin: 0;
  font-size: 1.62rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.content p {
  margin: 0.4rem 0 0;
  font-size: 0.96rem;
  color: rgba(255, 255, 255, 0.88);
}

.prompt {
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  line-height: 1.35;
  text-transform: uppercase;
  opacity: 0.72;
}

.script {
  margin-top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.script-line {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  font-size: 0.86rem;
  line-height: 1.35;
  text-shadow: 0 0 10px rgba(0, 0, 0, 0.4);
}

.script-line span {
  width: 1.4rem;
  flex: 0 0 1.4rem;
  font-weight: 700;
  opacity: 0.9;
}

.highlight {
  position: absolute;
  border: 2px dashed;
  border-radius: 14px;
  mix-blend-mode: screen;
}

.highlight-label {
  position: absolute;
  transform: translateY(-100%);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

.cursor-path {
  position: absolute;
  inset: 0;
  height: 100%;
  width: 100%;
  filter: drop-shadow(0 0 12px rgba(0, 0, 0, 0.6));
}

.cursor-path polyline {
  animation: draw 1.8s linear infinite;
}

.cursor {
  position: absolute;
  left: var(--cursor-start-x);
  top: var(--cursor-start-y);
  height: 32px;
  width: 32px;
  border: 2px solid;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  mix-blend-mode: difference;
  animation:
    pulse 2s ease-out infinite,
    travel var(--cursor-travel-ms) cubic-bezier(0.22, 1, 0.36, 1) infinite alternate;
}

.cursor-bold {
  background: rgba(255, 255, 255, 0.18);
}

@keyframes draw {
  0% {
    stroke-dasharray: 0 100;
  }
  100% {
    stroke-dasharray: 100 0;
  }
}

@keyframes pulse {
  0% {
    transform: translate(-50%, -50%) scale(0.85);
    opacity: 0.82;
  }
  50% {
    transform: translate(-50%, -50%) scale(1.08);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -50%) scale(0.85);
    opacity: 0.82;
  }
}

@keyframes travel {
  from {
    left: var(--cursor-start-x);
    top: var(--cursor-start-y);
  }
  to {
    left: var(--cursor-end-x);
    top: var(--cursor-end-y);
  }
}
</style>
