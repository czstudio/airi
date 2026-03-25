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
它们不仅能回答问题，还能写代码、做摘要、分析图片、生成语音，并在复杂流程中担任"数字同事"。

对普通用户来说，真正重要的不只是模型有多强，而是产品有没有把能力组织成顺手的体验。
一个好用的 AI 产品通常要同时解决输入、理解、记忆、表达、反馈和界面呈现这些问题。

AIRI 的方向就是把"会说话、会表现、能陪伴、能执行任务"的能力合成在一个角色里。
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
const statusMessage = ref('页面已准备好。可以开始讲解。')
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
  statusMessage.value = `已提取《${next.title}》`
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
  statusMessage.value = '提取中...'

  try {
    const extracted = await fetchViaJina(targetUrl)
    applyExtractedPage(extracted)
    return
  }
  catch (error) {
    console.warn('[narration-vertical] Jina failed, trying AllOrigins', error)
  }

  try {
    const extracted = await fetchViaAllOrigins(targetUrl)
    applyExtractedPage(extracted)
    return
  }
  catch (error) {
    console.warn('[narration-vertical] AllOrigins failed', error)
  }

  narrationState.value = 'ready'
  statusMessage.value = '自动提取失败，可使用示例或手动粘贴。'
}

async function loadPage() {
  const normalizedUrl = normalizeUrl(urlInput.value)
  if (!normalizedUrl) {
    statusMessage.value = '请输入有效网址'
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
    // Cross-origin expected; proxy extraction covers it
  }
}

function useSampleArticle() {
  extractedPage.value = {
    title: SAMPLE_TITLE,
    text: SAMPLE_ARTICLE,
    source: 'sample',
  }
  narrationState.value = 'ready'
  statusMessage.value = '已切换示例内容'
}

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
    statusMessage.value = '浏览器不支持语音，已仅展示讲解稿'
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
  statusMessage.value = '讲解完成'
}

async function startNarration() {
  let provider: Awaited<ReturnType<typeof providersStore.getProviderInstance>> | undefined

  try {
    provider = await providersStore.getProviderInstance(activeChatProvider.value)
  }
  catch (error) {
    console.warn('[narration-vertical] provider lookup failed, falling back to browser speech', error)
  }

  const source = contentForNarration.value
  if (!source.text.trim()) {
    narrationState.value = 'error'
    statusMessage.value = '没有可讲解的网页内容'
    return
  }

  if (!provider || !activeChatModel.value) {
    narrationState.value = 'presenting'
    assistantTranscript.value = buildLocalNarrationScript(source)
    statusMessage.value = '未检测到可用 AI Provider，改用浏览器语音'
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
    '4. 不要提到"我无法访问网页"或"根据你提供的文本"；',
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
    case 'iframe': return '同源直读'
    case 'jina': return 'Jina代理'
    case 'allorigins': return 'HTML提取'
    case 'manual': return '手动'
    default: return '示例'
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

const showInputPanel = ref(false)
const stageFocusAt = computed(() => ({
  x: cursor.x.value,
  y: cursor.y.value,
}))
const previewCaption = computed(() => `${extractedPage.value.text.slice(0, 120)}...`)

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

  stopAssistantMessageHook = chatStore.onAssistantMessage(async (_message, messageText) => {
    if (narrationState.value === 'presenting')
      assistantTranscript.value = messageText
  })

  stopAssistantEndHook = chatStore.onAssistantResponseEnd(async (message) => {
    if (narrationState.value !== 'presenting')
      return

    assistantTranscript.value = message
    narrationState.value = 'done'
    statusMessage.value = '讲解完成'
  })
})

onUnmounted(() => {
  stopAssistantMessageHook?.()
  stopAssistantEndHook?.()
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div relative min-h-100dvh bg="neutral-950" text="neutral-100" overflow-hidden>
    <!-- Background gradient -->
    <div absolute inset-0 bg="gradient-to-b from-neutral-950 via-neutral-900 to-neutral-950" />

    <!-- Phone frame container - 9:16 aspect ratio -->
    <div
      relative z-10 mx-auto my-0 flex flex-col
      style="width: min(100vw, calc(100vh * 9 / 16)); height: 100dvh; max-height: 100dvh;"
    >
      <!-- Top status bar -->
      <div flex items-center justify-between px-4 py-2 text="xs neutral-400">
        <div flex items-center gap-2>
          <span rounded-full bg="amber-500/20" px-2 py-0.5 text="amber-300">
            {{ stateLabel }}
          </span>
          <span rounded-full bg="neutral-800" px-2 py-0.5>
            {{ sourceLabel }}
          </span>
        </div>
        <a href="/narration" text="neutral-400 hover:neutral-200">
          ← 横版
        </a>
      </div>

      <!-- Webpage preview area -->
      <div flex-1 overflow-hidden rounded-t-2xl border="1 neutral-800" bg="neutral-900/80">
        <iframe
          ref="iframeRef"
          :src="iframeUrl"
          title="网页预览"
          h-full
          w-full
          border="0"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          @load="handleIframeLoad"
        />
      </div>

      <!-- Caption card (narration transcript) -->
      <div
        relative mx-3 my-2 overflow-hidden rounded-2xl border="1 neutral-700/50" bg="neutral-900/90" p-3 backdrop-blur
        style="min-height: 80px; max-height: 120px;"
      >
        <!-- Live indicator when presenting -->
        <div v-if="narrationState === 'presenting'" absolute left-3 top-3 flex items-center gap-1.5>
          <span inline-block h-2 w-2 rounded-full bg="red-500" />
          <span text="xs red-400">LIVE</span>
        </div>

        <div overflow-auto text="sm/5 neutral-200" :class="narrationState === 'presenting' ? 'mt-5' : ''">
          {{ assistantTranscript || previewCaption }}
        </div>
      </div>

      <!-- Bottom action bar -->
      <div border-t="1 neutral-800" bg="neutral-950/95" p-3 backdrop-blur>
        <!-- URL input row (collapsible) -->
        <div v-if="showInputPanel" mb-3 flex flex-col gap-2>
          <input
            v-model="urlInput"
            type="url"
            placeholder="输入网址"
            rounded-xl border="1 neutral-700" bg="neutral-900/80" px-4 py-2 text="sm" outline-none
            @keydown.enter="loadPage"
          >
          <div flex gap-2>
            <button flex-1 rounded-xl bg="neutral-800 hover:neutral-700" py-2 text="sm" @click="loadPage">
              加载
            </button>
            <button flex-1 rounded-xl bg="neutral-800 hover:neutral-700" py-2 text="sm" @click="useSampleArticle">
              示例
            </button>
          </div>
        </div>

        <!-- Main controls -->
        <div flex items-center gap-2>
          <button
            rounded-full bg="neutral-800 hover:neutral-700" p-3 text="neutral-300" transition
            @click="showInputPanel = !showInputPanel"
          >
            <svg xmlns="http://www.w3.org/2000/svg" style="width:20px;height:20px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </button>

          <button
            bg="sky-600 hover:sky-500 disabled:sky-900" text="sm font-semibold" flex-1 rounded-full py-3 transition
            :disabled="narrationState === 'presenting'"
            @click="startNarration"
          >
            {{ narrationState === 'presenting' ? '🔊 讲解中...' : '▶ 开始讲解' }}
          </button>

          <button
            v-if="narrationState === 'done'"
            rounded-full bg="emerald-600 hover:emerald-500" px-4 py-3 text="sm font-semibold" transition
            @click="useSampleArticle"
          >
            重播
          </button>
        </div>

        <!-- Status message -->
        <div mt-2 text="xs neutral-500">
          {{ statusMessage }}
        </div>
      </div>

      <!-- AIRI Stage - bottom right floating (TikTok/Douyin style) -->
      <div
        class="fixed select-none"
        style="right: max(8px, calc((100vw - min(100vw, calc(100vh * 9 / 16))) / 2 - 80px)); bottom: 16px; z-index: 50;"
      >
        <div
          rounded-2xl border="1 neutral-700/50" bg="neutral-950/40" p-1.5 shadow-2xl backdrop-blur-sm
          style="width: 100px; height: 130px;"
        >
          <div h="calc(100%-1.5rem)" overflow-hidden rounded-xl>
            <WidgetStage
              v-if="stageReady && stageModelSelectedUrl"
              :paused="false"
              :focus-at="stageFocusAt"
              x-offset="-12%"
              y-offset="2%"
              :scale="0.45"
              :webpage-narration-enabled="true"
              :webpage-narration-intent="webpageNarrationIntent"
            />
            <div v-else h-full flex items-center justify-center rounded-xl bg="neutral-900/40" text="xs neutral-400">
              加载中…
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Extraction running indicator -->
    <div v-if="extractionRunning" fixed right-4 top-16 z-50 rounded-full bg="amber-500/15" px-3 py-1.5 text="xs amber-200 backdrop-blur">
      提取正文…
    </div>
  </div>
</template>

<route lang="yaml">
meta:
  layout: plain
</route>
