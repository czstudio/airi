<script setup lang="ts">
import type { ChatProvider } from '@xsai-ext/providers/utils'

import type { Live2DControlIntent } from '../../../../packages/stage-ui-live2d/src/adapters/webpage-narration'

import { WidgetStage } from '@proj-airi/stage-ui/components/scenes'
import { useChatOrchestratorStore } from '@proj-airi/stage-ui/stores/chat'
import { useConsciousnessStore } from '@proj-airi/stage-ui/stores/modules/consciousness'
import { useProvidersStore } from '@proj-airi/stage-ui/stores/providers'
import { useSettings } from '@proj-airi/stage-ui/stores/settings'
import { useMouse } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted, ref } from 'vue'

import { mapNarrationPlanToLive2DIntent } from '../../../../packages/stage-ui-live2d/src/adapters/webpage-narration'

const SAMPLE_TITLE = 'AIRI 网页讲解示例'
const SAMPLE_ARTICLE = `
人工智能（Artificial Intelligence，AI）是计算机科学的一个重要分支，目标是让机器执行通常需要人类智能的任务。
这些任务包括感知、理解语言、做决策、生成内容以及与人自然互动。

过去几年里，大模型和多模态系统快速发展，让 AI 从实验室技术逐渐走向大众产品。
它们不仅能回答问题，还能写代码、做摘要、分析图片、生成语音，并在复杂流程中担任“数字同事”。

对普通用户来说，真正重要的不只是模型有多强，而是产品有没有把能力组织成顺手的体验。
一个好用的 AI 产品通常要同时解决输入、理解、记忆、表达、反馈和界面呈现这些问题。

AIRI 的方向就是把“会说话、会表现、能陪伴、能执行任务”的能力合成在一个角色里。
当她站在网页右下角讲解页面时，用户感受到的不是一个冷冰冰的摘要工具，而是一个有存在感的讲解者。
`.trim()

type NarrationState = 'idle' | 'loading' | 'ready' | 'presenting' | 'done' | 'error'

interface ExtractedPage {
  title: string
  text: string
  source: 'sample' | 'iframe' | 'jina' | 'allorigins' | 'manual'
}

const urlInput = ref('https://example.com')
const iframeUrl = ref('https://example.com')
const iframeRef = ref<HTMLIFrameElement>()
const narrationState = ref<NarrationState>('ready')
const statusMessage = ref('页面已准备好。你可以直接开始讲解，或换一个网址再加载。')
const extractedPage = ref<ExtractedPage>({
  title: SAMPLE_TITLE,
  text: SAMPLE_ARTICLE,
  source: 'sample',
})
const manualText = ref('')
const assistantTranscript = ref('')
const extractionRunning = ref(false)
const browserSpeechUtterance = ref<SpeechSynthesisUtterance>()
const stageReady = ref(false)
const stageFloatingRef = ref<HTMLDivElement>()

const STAGE_POSITION_STORAGE_KEY = 'airi/narration-stage-position'
const DEFAULT_STAGE_POSITION = { x: 0, y: 0 }
const stagePosition = ref({ ...DEFAULT_STAGE_POSITION })
const dragState = ref({
  active: false,
  pointerOffsetX: 0,
  pointerOffsetY: 0,
})

const settingsStore = useSettings()
const { stageModelRenderer, stageModelSelectedUrl } = storeToRefs(settingsStore)
const cursor = useMouse()

const providersStore = useProvidersStore()
const consciousnessStore = useConsciousnessStore()
const { activeProvider: activeChatProvider, activeModel: activeChatModel } = storeToRefs(consciousnessStore)
const chatStore = useChatOrchestratorStore()

let stopAssistantMessageHook: (() => void) | undefined
let stopAssistantEndHook: (() => void) | undefined

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

function truncateForPrompt(text: string, maxChars = 6000): string {
  const normalized = normalizeWhitespace(text)
  if (normalized.length <= maxChars)
    return normalized
  return `${normalized.slice(0, maxChars)}\n\n[内容过长，已截断]`
}

function normalizeUrl(input: string): string {
  const value = input.trim()
  if (!value)
    return ''

  if (/^https?:\/\//i.test(value))
    return value

  return `https://${value}`
}

function extractReadableFromDocument(doc: Document): { title: string, text: string } {
  const candidate = doc.querySelector('article, main, [role="main"], .article, .post, #content') ?? doc.body
  const blocks = Array
    .from(candidate.querySelectorAll('h1, h2, h3, p, li'))
    .map(node => node.textContent?.trim() ?? '')
    .filter(text => text.length > 0)

  const fallback = candidate.textContent?.trim() ?? ''
  const text = normalizeWhitespace((blocks.length > 0 ? blocks.join('\n') : fallback).slice(0, 20000))
  const title = doc.title?.trim() || doc.querySelector('h1')?.textContent?.trim() || '未命名页面'

  return { title, text }
}

function applyExtractedPage(next: ExtractedPage) {
  extractedPage.value = next
  statusMessage.value = `已提取《${next.title}》内容，来源：${next.source}。点击「开始讲解」即可让 AIRI 讲解。`
  narrationState.value = 'ready'
}

async function fetchViaJina(targetUrl: string): Promise<ExtractedPage> {
  const strippedUrl = targetUrl.replace(/^https?:\/\//i, '')
  const response = await fetch(`https://r.jina.ai/http://${strippedUrl}`)
  if (!response.ok)
    throw new Error(`Jina proxy returned ${response.status}`)

  const raw = await response.text()
  const lines = raw.split('\n')
  const titleLine = lines.find(line => line.startsWith('Title:'))
  const text = normalizeWhitespace(raw.replace(/^Title:.*$/m, '').replace(/^URL Source:.*$/m, '').replace(/^Markdown Content:\s*/m, ''))
  const title = titleLine?.replace(/^Title:\s*/, '').trim() || new URL(targetUrl).hostname

  if (text.length < 80)
    throw new Error('Jina proxy returned too little content')

  return { title, text, source: 'jina' }
}

async function fetchViaAllOrigins(targetUrl: string): Promise<ExtractedPage> {
  const response = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`)
  if (!response.ok)
    throw new Error(`AllOrigins returned ${response.status}`)

  const html = await response.text()
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const { title, text } = extractReadableFromDocument(parsed)

  if (text.length < 80)
    throw new Error('AllOrigins returned too little readable content')

  return { title, text, source: 'allorigins' }
}

async function extractPageContent(targetUrl: string) {
  extractionRunning.value = true
  narrationState.value = 'loading'
  statusMessage.value = '正在提取网页正文...'

  try {
    const extracted = await fetchViaJina(targetUrl)
    applyExtractedPage(extracted)
    return
  }
  catch (error) {
    console.warn('[narration] Jina extraction failed, trying AllOrigins', error)
  }

  try {
    const extracted = await fetchViaAllOrigins(targetUrl)
    applyExtractedPage(extracted)
    return
  }
  catch (error) {
    console.warn('[narration] AllOrigins extraction failed', error)
  }

  narrationState.value = 'ready'
  statusMessage.value = '自动提取失败。你仍然可以使用示例内容，或手动粘贴网页正文后开始讲解。'
}

async function loadPage() {
  const normalizedUrl = normalizeUrl(urlInput.value)
  if (!normalizedUrl) {
    statusMessage.value = '请输入有效网址。'
    narrationState.value = 'error'
    return
  }

  assistantTranscript.value = ''
  iframeUrl.value = normalizedUrl
  urlInput.value = normalizedUrl
  void extractPageContent(normalizedUrl).finally(() => {
    extractionRunning.value = false
  })
}

function handleIframeLoad() {
  if (!iframeRef.value)
    return

  try {
    const frameWindow = iframeRef.value.contentWindow
    const frameDocument = iframeRef.value.contentDocument
    if (!frameWindow || !frameDocument)
      return

    const frameUrl = new URL(frameWindow.location.href)
    if (frameUrl.origin !== window.location.origin)
      return

    const { title, text } = extractReadableFromDocument(frameDocument)
    if (text.length >= 80) {
      applyExtractedPage({ title, text, source: 'iframe' })
    }
  }
  catch {
    // Cross-origin is expected for most real webpages; proxy extraction covers it.
  }
}

function useSampleArticle() {
  extractedPage.value = {
    title: SAMPLE_TITLE,
    text: SAMPLE_ARTICLE,
    source: 'sample',
  }
  narrationState.value = 'ready'
  statusMessage.value = '已切换到示例网页内容。点击「开始讲解」即可预览成品。'
}

function getStageViewportBounds() {
  const element = stageFloatingRef.value
  const width = element?.offsetWidth ?? 288
  const height = element?.offsetHeight ?? 384
  const maxX = Math.max(16, window.innerWidth - width - 16)
  const maxY = Math.max(16, window.innerHeight - height - 16)

  return {
    width,
    height,
    minX: 16,
    minY: 16,
    maxX,
    maxY,
  }
}

function clampStagePosition(next: { x: number, y: number }) {
  const bounds = getStageViewportBounds()

  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, next.x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, next.y)),
  }
}

function persistStagePosition() {
  localStorage.setItem(STAGE_POSITION_STORAGE_KEY, JSON.stringify(stagePosition.value))
}

function setDefaultStagePosition() {
  const bounds = getStageViewportBounds()
  stagePosition.value = {
    x: bounds.maxX,
    y: bounds.maxY,
  }
}

function restoreStagePosition() {
  const saved = localStorage.getItem(STAGE_POSITION_STORAGE_KEY)
  if (!saved) {
    setDefaultStagePosition()
    return
  }

  try {
    const parsed = JSON.parse(saved) as Partial<{ x: number, y: number }>
    if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') {
      setDefaultStagePosition()
      return
    }

    stagePosition.value = clampStagePosition({ x: parsed.x, y: parsed.y })
  }
  catch {
    setDefaultStagePosition()
  }
}

function resetStagePosition() {
  setDefaultStagePosition()
  persistStagePosition()
}

function syncStagePositionToViewport() {
  stagePosition.value = clampStagePosition(stagePosition.value)
}

function stopDragging() {
  if (!dragState.value.active)
    return

  dragState.value.active = false
  persistStagePosition()
}

function handleStageDrag(event: MouseEvent) {
  if (!dragState.value.active)
    return

  stagePosition.value = clampStagePosition({
    x: event.clientX - dragState.value.pointerOffsetX,
    y: event.clientY - dragState.value.pointerOffsetY,
  })
}

function startDraggingStage(event: MouseEvent) {
  if (event.button !== 0)
    return

  const bounds = stageFloatingRef.value?.getBoundingClientRect()
  const left = bounds?.left ?? stagePosition.value.x
  const top = bounds?.top ?? stagePosition.value.y

  dragState.value = {
    active: true,
    pointerOffsetX: event.clientX - left,
    pointerOffsetY: event.clientY - top,
  }
}

const floatingStageStyle = computed(() => ({
  left: `${stagePosition.value.x}px`,
  top: `${stagePosition.value.y}px`,
}))

const contentForNarration = computed(() => {
  const manual = manualText.value.trim()
  if (manual) {
    return {
      title: extractedPage.value.title || '手动粘贴内容',
      text: manual,
      source: 'manual' as const,
    }
  }

  return extractedPage.value
})

const webpageNarrationIntent = computed<Live2DControlIntent | undefined>(() => {
  if (narrationState.value === 'idle')
    return undefined

  if (narrationState.value === 'loading') {
    return mapNarrationPlanToLive2DIntent({
      facialPreset: 'curious',
      motionPreset: 'Think',
      mouthOpen: 0.08,
      timing: { duration: Infinity, transitionIn: 120, transitionOut: 120 },
    })
  }

  if (narrationState.value === 'presenting') {
    return mapNarrationPlanToLive2DIntent({
      facialPreset: 'happy',
      motionPreset: 'Happy',
      mouthOpen: 0.18,
      timing: { duration: Infinity, transitionIn: 120, transitionOut: 160 },
    })
  }

  return mapNarrationPlanToLive2DIntent({
    facialPreset: narrationState.value === 'done' ? 'happy' : 'neutral',
    motionPreset: 'Idle',
    mouthOpen: 0.06,
    timing: { duration: Infinity, transitionIn: 120, transitionOut: 120 },
  })
})

function buildLocalNarrationScript(source: { title: string, text: string }): string {
  const segments = normalizeWhitespace(source.text)
    .split(/\n+/)
    .map(segment => segment.trim())
    .filter(segment => segment.length > 0)
    .slice(0, 4)

  const bulletSummary = segments.length > 0
    ? segments.join('。')
    : '这个网页的核心信息比较集中，适合先抓住主题，再看重点展开。'

  return [
    `接下来我来讲解这个网页：《${source.title}》。`,
    '先说结论，这个页面的核心内容可以概括成几个重点。',
    bulletSummary,
    '如果你是在做产品演示，可以把注意力放在页面主题、关键信息和它想传达的价值上。',
    '讲解就到这里，我们可以继续切换别的网页。',
  ].join(' ')
}

async function speakWithBrowserFallback(text: string) {
  if (!('speechSynthesis' in window)) {
    narrationState.value = 'done'
    statusMessage.value = '当前浏览器不支持语音合成，已仅展示讲解稿。'
    return
  }

  window.speechSynthesis.cancel()

  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  utterance.rate = 1
  utterance.pitch = 1
  browserSpeechUtterance.value = utterance

  await new Promise<void>((resolve) => {
    utterance.onend = () => resolve()
    utterance.onerror = () => resolve()
    window.speechSynthesis.speak(utterance)
  })

  browserSpeechUtterance.value = undefined
  narrationState.value = 'done'
  statusMessage.value = '讲解完成（浏览器语音降级模式）。你可以继续换别的网页。'
}

async function startNarration() {
  let provider: Awaited<ReturnType<typeof providersStore.getProviderInstance>> | undefined

  try {
    provider = await providersStore.getProviderInstance(activeChatProvider.value)
  }
  catch (error) {
    console.warn('[narration] provider lookup failed, falling back to browser speech', error)
  }

  const source = contentForNarration.value
  if (!source.text.trim()) {
    narrationState.value = 'error'
    statusMessage.value = '没有可讲解的网页内容。'
    return
  }

  if (!provider || !activeChatModel.value) {
    narrationState.value = 'presenting'
    assistantTranscript.value = buildLocalNarrationScript(source)
    statusMessage.value = '未检测到可用 AI Provider，改用浏览器语音做本地讲解演示。'
    await speakWithBrowserFallback(assistantTranscript.value)
    return
  }

  narrationState.value = 'presenting'
  assistantTranscript.value = ''
  statusMessage.value = `AIRI 正在讲解《${source.title}》...`

  const explainPrompt = [
    '你现在在做一个网页讲解演示。',
    '请用中文，像产品演示员一样，直接讲解下面这篇网页内容。',
    '要求：',
    '1. 先用 1 句话概括网页主题；',
    '2. 再分 3-5 段讲解重点；',
    '3. 尽量把抽象内容讲清楚，适合口播；',
    '4. 不要提到“我无法访问网页”或“根据你提供的文本”；',
    '5. 结尾补一句简短总结。',
    '',
    `网页标题：${source.title}`,
    `来源：${source.source}`,
    '',
    '网页正文：',
    truncateForPrompt(source.text),
  ].join('\n')

  try {
    await chatStore.ingest(explainPrompt, {
      model: activeChatModel.value,
      chatProvider: provider as ChatProvider,
    })
  }
  catch (error) {
    narrationState.value = 'error'
    statusMessage.value = `讲解失败：${error instanceof Error ? error.message : String(error)}`
  }
}

const sourceLabel = computed(() => {
  switch (contentForNarration.value.source) {
    case 'iframe': return '同源页面直读'
    case 'jina': return 'Jina 可读代理'
    case 'allorigins': return 'AllOrigins + HTML 提取'
    case 'manual': return '手动粘贴'
    default: return '示例内容'
  }
})

const stateLabel = computed(() => {
  switch (narrationState.value) {
    case 'loading': return '提取中'
    case 'ready': return '就绪'
    case 'presenting': return '讲解中'
    case 'done': return '已完成'
    case 'error': return '异常'
    default: return '待机'
  }
})

onMounted(async () => {
  localStorage.setItem('onboarding/skipped', 'true')

  if (stageModelRenderer.value !== 'live2d')
    stageModelRenderer.value = 'live2d'

  if (!stageModelSelectedUrl.value) {
    try {
      await settingsStore.updateStageModel()
    }
    catch (error) {
      console.error(error)
    }
  }

  stageReady.value = true

  requestAnimationFrame(() => {
    restoreStagePosition()
  })

  window.addEventListener('mousemove', handleStageDrag)
  window.addEventListener('mouseup', stopDragging)
  window.addEventListener('blur', stopDragging)
  window.addEventListener('resize', syncStagePositionToViewport)

  stopAssistantMessageHook = chatStore.onAssistantMessage(async (_message, messageText) => {
    if (narrationState.value === 'presenting')
      assistantTranscript.value = messageText
  })

  stopAssistantEndHook = chatStore.onAssistantResponseEnd(async (message) => {
    if (narrationState.value !== 'presenting')
      return

    assistantTranscript.value = message
    narrationState.value = 'done'
    statusMessage.value = '讲解完成。你可以换一个网址继续演示。'
  })
})

onUnmounted(() => {
  stopAssistantMessageHook?.()
  stopAssistantEndHook?.()
  window.removeEventListener('mousemove', handleStageDrag)
  window.removeEventListener('mouseup', stopDragging)
  window.removeEventListener('blur', stopDragging)
  window.removeEventListener('resize', syncStagePositionToViewport)
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div relative min-h-100dvh bg="neutral-950" text="neutral-100">
    <div absolute inset-0 bg="gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950" />

    <div relative z-10 mx-auto max-w-7xl p-4 md:p-6>
      <div mb-4 flex flex-col gap-3 rounded-2xl border="1 neutral-800" bg="neutral-900/80" p-4 backdrop-blur>
        <div flex items-center justify-between gap-3>
          <div>
            <div text="xl semibold">
              AIRI 网页讲解 Demo
            </div>
            <div mt-1 text="sm neutral-400">
              右侧悬浮 AIRI，可拖动位置；加载网页正文后，点击开始讲解。
            </div>
          </div>
          <div flex items-center gap-2>
            <a href="/narration-vertical" rounded-full bg="sky-600/20" px-3 py-1 text="xs sky-300 hover:sky-200">
              9:16 竖屏版
            </a>
            <div rounded-full bg="neutral-800" px-3 py-1 text="xs neutral-300">
              {{ stateLabel }}
            </div>
          </div>
        </div>

        <div flex="~ col gap-3 md:row" items-stretch>
          <input
            v-model="urlInput"
            type="url"
            placeholder="输入网址，例如 https://developer.mozilla.org"
            flex-1 rounded-xl border="1 neutral-700" bg="neutral-950/80" px-4 py-3 outline-none
            @keydown.enter="loadPage"
          >
          <button rounded-xl bg="sky-600 hover:sky-500" px-4 py-3 font-medium transition @click="loadPage">
            加载页面
          </button>
          <button rounded-xl bg="neutral-800 hover:neutral-700" px-4 py-3 font-medium transition @click="useSampleArticle">
            用示例内容
          </button>
          <button
            rounded-xl
            bg="emerald-600 hover:emerald-500 disabled:emerald-900"
            px-5 py-3 font-semibold transition
            :disabled="narrationState === 'presenting'"
            @click="startNarration"
          >
            {{ narrationState === 'presenting' ? '讲解中...' : '开始讲解' }}
          </button>
        </div>

        <div flex="~ col gap-2 md:row md:items-center md:justify-between" text="sm neutral-400">
          <div>{{ statusMessage }}</div>
          <div flex items-center gap-2>
            <span>正文来源：</span>
            <span rounded-full bg="neutral-800" px-2 py-0.5 text="xs neutral-200">{{ sourceLabel }}</span>
          </div>
        </div>
      </div>

      <div grid="~ cols-1 gap-4 lg:cols-[1.25fr_0.9fr]" pb-32>
        <div flex="~ col gap-4">
          <div overflow-hidden rounded-2xl border="1 neutral-800" bg="neutral-900/70">
            <div flex items-center justify-between border-b="1 neutral-800" px-4 py-3 text="sm neutral-400">
              <span>网页预览</span>
              <a :href="iframeUrl" target="_blank" rel="noreferrer" text="sky-400 hover:sky-300">新窗口打开</a>
            </div>
            <iframe
              ref="iframeRef"
              :src="iframeUrl"
              style="height: min(56vh, 720px);"
              w-full
              border="0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              @load="handleIframeLoad"
            />
          </div>

          <div overflow-hidden rounded-2xl border="1 neutral-800" bg="neutral-900/70">
            <div border-b="1 neutral-800" px-4 py-3 text="sm neutral-400">
              正文提取 / 手动修正
            </div>
            <div p-4>
              <textarea
                v-model="manualText"
                h-36 w-full rounded-xl border="1 neutral-800" bg="neutral-950/70" px-4 py-3 outline-none
                placeholder="如果网页因为跨域或反爬无法自动提取，可以把正文粘贴到这里。留空则使用自动提取结果。"
              />
            </div>
          </div>
        </div>

        <div flex="~ col gap-4">
          <div rounded-2xl border="1 neutral-800" bg="neutral-900/70">
            <div border-b="1 neutral-800" px-4 py-3 text="sm neutral-400">
              当前讲解正文
            </div>
            <div max-h="40vh" overflow-auto p-4>
              <h2 mb-3 text="lg semibold">
                {{ contentForNarration.title }}
              </h2>
              <div whitespace-pre-wrap text="sm/6 neutral-200">
                {{ contentForNarration.text }}
              </div>
            </div>
          </div>

          <div rounded-2xl border="1 neutral-800" bg="neutral-900/70">
            <div border-b="1 neutral-800" px-4 py-3 text="sm neutral-400">
              AIRI 当前讲解稿
            </div>
            <div min-h-40 p-4 text="sm/6 neutral-200">
              {{ assistantTranscript || '点击「开始讲解」后，这里会实时显示 AIRI 的讲解文本。' }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div
      ref="stageFloatingRef"
      class="fixed z-50 h-[19rem] w-[14rem] select-none md:h-[24rem] md:w-[18rem]"
      :style="floatingStageStyle"
    >
      <div h-full rounded-3xl border="1 neutral-800" bg="neutral-950/35" p-2 shadow-2xl backdrop-blur-sm>
        <div
          mb-2 flex items-center justify-between rounded-2xl bg="neutral-950/65" px-3 py-2 text="xs neutral-200"
          cursor="grab active:grabbing"
          @mousedown="startDraggingStage"
        >
          <span>AIRI 悬浮讲解</span>
          <button rounded-full bg="neutral-800 hover:neutral-700" px-2 py-1 text="[11px]" @mousedown.stop @click="resetStagePosition">
            复位
          </button>
        </div>

        <div h="calc(100%-2.5rem)" overflow-hidden rounded-2xl>
          <WidgetStage
            v-if="stageReady && stageModelSelectedUrl"
            :paused="false"
            :focus-at="{ x: cursor.x.value, y: cursor.y.value }"
            x-offset="-12%"
            y-offset="2%"
            :scale="0.72"
            :webpage-narration-enabled="true"
            :webpage-narration-intent="webpageNarrationIntent"
          />
          <div v-else h-full flex items-center justify-center rounded-2xl bg="neutral-950/40" text="sm neutral-300">
            正在加载 AIRI…
          </div>
        </div>
      </div>
    </div>

    <div v-if="extractionRunning" fixed right-4 top-22 z-50 rounded-full bg="amber-500/15" px-3 py-1.5 text="xs amber-200 backdrop-blur">
      正在尝试自动提取网页正文…
    </div>
  </div>
</template>

<route lang="yaml">
meta:
  layout: plain
</route>
