<script setup lang="ts">
import type { DuckDBWasmDrizzleDatabase } from '@proj-airi/drizzle-duckdb-wasm'
import type { Live2DLipSync, Live2DLipSyncOptions } from '@proj-airi/model-driver-lipsync'
import type { Profile } from '@proj-airi/model-driver-lipsync/shared/wlipsync'
import type { Live2DControlIntent } from '@proj-airi/stage-ui-live2d/adapters/webpage-narration'
import type { SpeechProviderWithExtraOptions } from '@xsai-ext/providers/utils'

import type { EmotionPayload } from '../../constants/emotions'
import type { StageNarrationChannelEvent } from '../../services/speech/stage-narration-channel'
import type { ScenePreviewRequest, StageNarrationRequest } from '../../services/speech/teaching-preview'

import { drizzle } from '@proj-airi/drizzle-duckdb-wasm'
import { getImportUrlBundles } from '@proj-airi/drizzle-duckdb-wasm/bundles/import-url-browser'
import { createLive2DLipSync } from '@proj-airi/model-driver-lipsync'
import { wlipsyncProfile } from '@proj-airi/model-driver-lipsync/shared/wlipsync'
import { createPlaybackManager, createSpeechPipeline } from '@proj-airi/pipelines-audio'
import { Live2DScene, useLive2d } from '@proj-airi/stage-ui-live2d'
import { ThreeScene } from '@proj-airi/stage-ui-three'
import { animations } from '@proj-airi/stage-ui-three/assets/vrm'
import { createQueue } from '@proj-airi/stream-kit'
import { useBroadcastChannel } from '@vueuse/core'
// import { createTransformers } from '@xsai-transformers/embed'
// import embedWorkerURL from '@xsai-transformers/embed/worker?worker&url'
// import { embed } from '@xsai/embed'
import { generateSpeech } from '@xsai/generate-speech'
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import { useDelayMessageQueue, useEmotionsMessageQueue } from '../../composables/queues'
import { llmInferenceEndToken } from '../../constants'
import { EMOTION_EmotionMotionName_value, EMOTION_VRMExpressionName_value, EmotionThinkMotionName } from '../../constants/emotions'
import { resolveLive2DMouthPose } from '../../services/speech/live2d-mouth-shape'
import { resolveSpeechVoice } from '../../services/speech/resolve-speech-voice'
import { STAGE_NARRATION_CHANNEL_NAME } from '../../services/speech/stage-narration-channel'
import {
  buildDirectTtsScenePreviewRequest,
  buildDirectTtsSegments,
  buildScenePreviewNarrationIntent,
  buildScenePreviewSegments,
  createStageNarrationPayload,
  isStageNarrationOwner,

} from '../../services/speech/teaching-preview'
import { resolveVolcengineNarrationConfig } from '../../services/speech/volcengine-narration'
import { useAudioContext, useSpeakingStore } from '../../stores/audio'
import { useChatOrchestratorStore } from '../../stores/chat'
import { useAiriCardStore } from '../../stores/modules'
import { useSpeechStore } from '../../stores/modules/speech'
import { useProvidersStore } from '../../stores/providers'
import { useSettings, useSettingsSceneDirector } from '../../stores/settings'
import { useSpeechRuntimeStore } from '../../stores/speech-runtime'
import { shouldRunLive2dLipSyncLoop } from './runtime'

const props = withDefaults(defineProps<{
  paused?: boolean
  focusAt: { x: number, y: number }
  xOffset?: number | string
  yOffset?: number | string
  scale?: number
  /**
   * Enables webpage narration behavior for this stage instance.
   * Defaults to false so existing callers remain unchanged.
   */
  webpageNarrationEnabled?: boolean
  /**
   * Optional Live2D narration intent passed through to the Live2D model.
   */
  webpageNarrationIntent?: import('@proj-airi/stage-ui-live2d/adapters/webpage-narration').Live2DControlIntent
}>(), { paused: false, scale: 1, webpageNarrationEnabled: false })

const componentState = defineModel<'pending' | 'loading' | 'mounted'>('state', { default: 'pending' })

const db = ref<DuckDBWasmDrizzleDatabase>()
// const transformersProvider = createTransformers({ embedWorkerURL })

const vrmViewerRef = ref<InstanceType<typeof ThreeScene>>()
const live2dSceneRef = ref<InstanceType<typeof Live2DScene>>()

const settingsStore = useSettings()
const sceneDirectorStore = useSettingsSceneDirector()
const {
  stageModelRenderer,
  stageViewControlsEnabled,
  live2dDisableFocus,
  stageModelSelectedUrl,
  stageModelSelected,
  themeColorsHue,
  themeColorsHueDynamic,
  live2dIdleAnimationEnabled,
  live2dAutoBlinkEnabled,
  live2dForceAutoBlinkEnabled,
  live2dShadowEnabled,
  live2dMaxFps,
} = storeToRefs(settingsStore)
const {
  previewRequest,
  directTtsRequest,
} = storeToRefs(sceneDirectorStore)
const { mouthOpenSize } = storeToRefs(useSpeakingStore())
const mouthFormValue = ref<number>()
const previewNarrationIntent = ref<Live2DControlIntent>()
const { audioContext } = useAudioContext()
const currentAudioSource = ref<AudioBufferSourceNode>()
const resolvedWebpageNarrationEnabled = computed(() => props.webpageNarrationEnabled || !!previewNarrationIntent.value)
const resolvedWebpageNarrationIntent = computed(() => previewNarrationIntent.value ?? props.webpageNarrationIntent)

const { onBeforeMessageComposed, onBeforeSend, onTokenLiteral, onTokenSpecial, onStreamEnd, onAssistantResponseEnd } = useChatOrchestratorStore()
const chatHookCleanups: Array<() => void> = []
// WORKAROUND: clear previous handlers on unmount to avoid duplicate calls when this component remounts.
//             We keep per-hook disposers instead of wiping the global chat hooks to play nicely with
//             cross-window broadcast wiring.

const providersStore = useProvidersStore()
const live2dStore = useLive2d()
const showStage = ref(true)
const viewUpdateCleanups: Array<() => void> = []

// Caption + Presentation broadcast channels
type CaptionChannelEvent
  = | { type: 'caption-speaker', text: string }
    | { type: 'caption-assistant', text: string }
const { post: postCaption } = useBroadcastChannel<CaptionChannelEvent, CaptionChannelEvent>({ name: 'airi-caption-overlay' })
const assistantCaption = ref('')

// Broadcast channel to announce TTS active state to other UI (hide/show overlays)
const { post: postTtsActive } = useBroadcastChannel<{ type: 'tts-active', active: boolean }, { type: 'tts-active', active: boolean }>({ name: 'airi-tts-active' })

type PresentEvent
  = | { type: 'assistant-reset' }
    | { type: 'assistant-append', text: string }
const { post: postPresent } = useBroadcastChannel<PresentEvent, PresentEvent>({ name: 'airi-chat-present' })
const { data: stageNarrationEvent, post: postStageNarration } = useBroadcastChannel<StageNarrationChannelEvent, StageNarrationChannelEvent>({
  name: STAGE_NARRATION_CHANNEL_NAME,
})

viewUpdateCleanups.push(live2dStore.onShouldUpdateView(async () => {
  showStage.value = false
  await settingsStore.updateStageModel()
  setTimeout(() => {
    showStage.value = true
  }, 100)
}))

const audioAnalyser = ref<AnalyserNode>()
const nowSpeaking = ref(false)
const lipSyncStarted = ref(false)
const lipSyncLoopId = ref<number>()
const live2dLipSync = ref<Live2DLipSync>()
const live2dLipSyncOptions: Live2DLipSyncOptions = { mouthUpdateIntervalMs: 50, mouthLerpWindowMs: 50 }

const { activeCard } = storeToRefs(useAiriCardStore())
const speechStore = useSpeechStore()
const { ssmlEnabled, activeSpeechProvider, activeSpeechModel, activeSpeechVoice, activeSpeechVoiceId, pitch, rate } = storeToRefs(speechStore)
const activeCardId = computed(() => activeCard.value?.name ?? 'default')
const speechRuntimeStore = useSpeechRuntimeStore()

const { currentMotion } = storeToRefs(useLive2d())

const emotionsQueue = createQueue<EmotionPayload>({
  handlers: [
    async (ctx) => {
      if (stageModelRenderer.value === 'vrm') {
        // console.debug('VRM emotion anime: ', ctx.data)
        const value = EMOTION_VRMExpressionName_value[ctx.data.name]
        if (!value)
          return

        await vrmViewerRef.value!.setExpression(value, ctx.data.intensity)
      }
      else if (stageModelRenderer.value === 'live2d') {
        currentMotion.value = { group: EMOTION_EmotionMotionName_value[ctx.data.name] }
      }
    },
  ],
})

const emotionMessageContentQueue = useEmotionsMessageQueue(emotionsQueue)
emotionMessageContentQueue.onHandlerEvent('emotion', (emotion) => {
  // eslint-disable-next-line no-console
  console.debug('emotion detected', emotion)
})

const delaysQueue = useDelayMessageQueue()
delaysQueue.onHandlerEvent('delay', (delay) => {
  // eslint-disable-next-line no-console
  console.debug('delay detected', delay)
})

// Play special token: delay or emotion
function playSpecialToken(special: string) {
  delaysQueue.enqueue(special)
  emotionMessageContentQueue.enqueue(special)
}
const lipSyncNode = ref<AudioNode>()

async function ensureSpeechPlaybackReady() {
  setupAnalyser()
  await setupLipSync()
}

async function playFunction(item: Parameters<Parameters<typeof createPlaybackManager<AudioBuffer>>[0]['play']>[0], signal: AbortSignal): Promise<void> {
  if (!audioContext || !item.audio)
    return

  // Ensure audio context is resumed (browsers suspend it by default until user interaction)
  if (audioContext.state === 'suspended') {
    try {
      await audioContext.resume()
    }
    catch {
      return
    }
  }

  await ensureSpeechPlaybackReady()
  if (signal.aborted)
    return

  const source = audioContext.createBufferSource()
  currentAudioSource.value = source
  source.buffer = item.audio

  const mutedPreview = isStageNarrationOwner(item.ownerId) && isMutedStageNarration(item.intentId)
  if (!mutedPreview)
    source.connect(audioContext.destination)
  if (audioAnalyser.value)
    source.connect(audioAnalyser.value)
  if (lipSyncNode.value)
    source.connect(lipSyncNode.value)

  return new Promise<void>((resolve) => {
    let settled = false
    const resolveOnce = () => {
      if (settled)
        return
      settled = true
      resolve()
    }

    const stopPlayback = () => {
      try {
        source.stop()
        source.disconnect()
      }
      catch {}
      if (currentAudioSource.value === source)
        currentAudioSource.value = undefined
      resolveOnce()
    }

    if (signal.aborted) {
      stopPlayback()
      return
    }

    signal.addEventListener('abort', stopPlayback, { once: true })
    source.onended = () => {
      signal.removeEventListener('abort', stopPlayback)
      stopPlayback()
    }

    try {
      source.start(0)
    }
    catch {
      stopPlayback()
    }
  })
}

const playbackManager = createPlaybackManager<AudioBuffer>({
  play: playFunction,
  maxVoices: 1,
  maxVoicesPerOwner: 1,
  overflowPolicy: 'queue',
  ownerOverflowPolicy: 'steal-oldest',
})

// Buffering wrapper: collect scheduled TTS segments per intent and flush
// into a single AudioBuffer when the intent ends. This produces gapless
// utterances so lipsync (wlipsync) sees continuous audio.
const intentAudioBuffers = new Map<string, Array<Parameters<Parameters<typeof createPlaybackManager<AudioBuffer>>[0]['play']>[0]>>()

function createSimpleId(prefix = 'playback') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function concatAudioBuffers(context: AudioContext, buffers: AudioBuffer[]) {
  if (buffers.length === 0)
    return null

  const sampleRate = buffers[0].sampleRate
  const numChannels = buffers[0].numberOfChannels
  let totalLength = 0
  for (const b of buffers) {
    if (b.sampleRate !== sampleRate || b.numberOfChannels !== numChannels)
      return null
    totalLength += b.length
  }

  const result = context.createBuffer(numChannels, totalLength, sampleRate)
  for (let ch = 0; ch < numChannels; ch++) {
    const out = result.getChannelData(ch)
    let offset = 0
    for (const b of buffers) {
      out.set(b.getChannelData(ch), offset)
      offset += b.length
    }
  }
  return result
}

const bufferingPlayback = {
  schedule(item: Parameters<Parameters<typeof createPlaybackManager<AudioBuffer>>[0]['play']>[0]) {
    const arr = intentAudioBuffers.get(item.intentId) ?? []
    arr.push(item)
    intentAudioBuffers.set(item.intentId, arr)
  },
  stopAll(reason: string) {
    intentAudioBuffers.clear()
    playbackManager.stopAll(reason)
  },
  stopByIntent(intentId: string, reason: string) {
    intentAudioBuffers.delete(intentId)
    playbackManager.stopByIntent(intentId, reason)
  },
  stopByOwner(ownerId: string, reason: string) {
    for (const [k, items] of intentAudioBuffers.entries()) {
      if (items.some(i => i.ownerId === ownerId))
        intentAudioBuffers.delete(k)
    }
    playbackManager.stopByOwner(ownerId, reason)
  },
  onStart(listener: any) { return playbackManager.onStart(listener) },
  onEnd(listener: any) { return playbackManager.onEnd(listener) },
  onInterrupt(listener: any) { return playbackManager.onInterrupt(listener) },
  onReject(listener: any) { return playbackManager.onReject(listener) },
}

let currentChatIntent: ReturnType<typeof speechRuntimeStore.openIntent> | null = null

const stageNarrationMuteIntents = new Map<string, boolean>()
const stageNarrationPayloads = new Map<string, StageNarrationRequest>()
const lastScenePreviewRequestId = ref<string>('')
const lastDirectTtsRequestId = ref<string>('')

function isMutedStageNarration(intentId: string) {
  return stageNarrationMuteIntents.get(intentId) === true
}

function applyStageNarrationVisuals(payload: StageNarrationRequest) {
  previewNarrationIntent.value = buildScenePreviewNarrationIntent(payload)

  const emotionKey = (payload.emotion ?? '').trim().toLowerCase() as keyof typeof EMOTION_VRMExpressionName_value

  if (stageModelRenderer.value === 'vrm') {
    const expression = EMOTION_VRMExpressionName_value[emotionKey]
    if (expression)
      void vrmViewerRef.value?.setExpression(expression, payload.intensity ?? 0.72)
    return
  }

  if (stageModelRenderer.value === 'live2d') {
    const motion = EMOTION_EmotionMotionName_value[emotionKey]
    if (motion)
      currentMotion.value = { group: motion }
  }
}

function emitStageNarrationFailure(intentId: string, reason: string) {
  const payload = stageNarrationPayloads.get(intentId)
  if (!payload)
    return

  try {
    postStageNarration({
      type: 'playback-failed',
      ownerId: payload.ownerId,
      reason,
    })
  }
  catch {}

  if (payload.ownerId === 'direct-tts') {
    try {
      postTtsActive({ type: 'tts-active', active: false })
    }
    catch {}
  }
}

function runScenePreview(payload: ScenePreviewRequest | StageNarrationRequest) {
  const stageNarrationPayload = createStageNarrationPayload(payload)

  if (!stageNarrationPayload.text.trim())
    return

  playbackManager.stopAll(stageNarrationPayload.ownerId)
  currentChatIntent?.cancel(stageNarrationPayload.ownerId)
  currentChatIntent = null

  assistantCaption.value = stageNarrationPayload.text.trim()
  try {
    postCaption({ type: 'caption-assistant', text: assistantCaption.value })
  }
  catch {}

  const intent = speechRuntimeStore.openIntent({
    ownerId: stageNarrationPayload.ownerId,
    priority: 'high',
    behavior: 'interrupt',
  })
  stageNarrationPayloads.set(intent.intentId, stageNarrationPayload)

  if (stageNarrationPayload.ownerId === 'direct-tts') {
    try {
      postTtsActive({ type: 'tts-active', active: true })
    }
    catch {}
  }

  const shouldMute = stageNarrationPayload.muted ?? true
  if (shouldMute)
    stageNarrationMuteIntents.set(intent.intentId, true)

  const segments = stageNarrationPayload.ownerId === 'direct-tts'
    ? buildDirectTtsSegments(stageNarrationPayload)
    : buildScenePreviewSegments(stageNarrationPayload)
  for (const segment of segments) {
    if (segment.type === 'literal') {
      intent.writeLiteral(segment.value ?? '')
    }
    else if (segment.type === 'special') {
      intent.writeSpecial(segment.value ?? '')
    }
    else if (segment.type === 'flush') {
      intent.writeFlush()
    }
  }

  intent.end()
}

const speechPipeline = createSpeechPipeline<AudioBuffer>({
  tts: async (request, signal) => {
    if (signal.aborted)
      return null

    if (activeSpeechProvider.value === 'speech-noop') {
      emitStageNarrationFailure(request.intentId, 'Speech provider is disabled.')
      return null
    }

    if (!activeSpeechProvider.value) {
      emitStageNarrationFailure(request.intentId, 'No speech provider is configured.')
      return null
    }

    const provider = await providersStore.getProviderInstance(activeSpeechProvider.value) as SpeechProviderWithExtraOptions<string, Record<string, unknown>>
    if (!provider) {
      console.error('Failed to initialize speech provider')
      emitStageNarrationFailure(request.intentId, 'Failed to initialize the speech provider.')
      return null
    }

    if (!request.text && !request.special) {
      emitStageNarrationFailure(request.intentId, 'The speech request was empty.')
      return null
    }

    const rawProviderConfig = providersStore.getProviderConfig(activeSpeechProvider.value)
    const providerConfig = activeSpeechProvider.value === 'volcengine'
      ? resolveVolcengineNarrationConfig({
          playbackRate: rate.value,
          providerConfig: rawProviderConfig,
          special: request.special,
          useSsml: ssmlEnabled.value,
        })
      : rawProviderConfig

    // For OpenAI Compatible providers, always use provider config for model and voice
    // since these are manually configured in provider settings
    let model = activeSpeechModel.value
    let voice = activeSpeechVoice.value

    if (activeSpeechProvider.value === 'openai-compatible-audio-speech') {
      // Always prefer provider config for OpenAI Compatible (user configured it there)
      if (providerConfig?.model) {
        model = providerConfig.model as string
      }
      else {
        // Fallback to default if not in provider config
        model = 'tts-1'
        console.warn('[Speech Pipeline] OpenAI Compatible: No model in provider config, using default', { providerConfig })
      }

      if (providerConfig?.voice) {
        voice = {
          id: providerConfig.voice as string,
          name: providerConfig.voice as string,
          description: providerConfig.voice as string,
          previewURL: '',
          languages: [{ code: 'en', title: 'English' }],
          provider: activeSpeechProvider.value,
          gender: 'neutral',
        }
      }
      else {
        // Fallback to default if not in provider config
        voice = {
          id: 'alloy',
          name: 'alloy',
          description: 'alloy',
          previewURL: '',
          languages: [{ code: 'en', title: 'English' }],
          provider: activeSpeechProvider.value,
          gender: 'neutral',
        }
        console.warn('[Speech Pipeline] OpenAI Compatible: No voice in provider config, using default', { providerConfig })
      }
    }

    voice = resolveSpeechVoice({
      activeSpeechVoice: voice,
      activeSpeechVoiceId: activeSpeechVoiceId.value,
      providerConfig,
      providerId: activeSpeechProvider.value,
    })

    if (!model || !voice) {
      emitStageNarrationFailure(request.intentId, 'No speech model or voice is selected.')
      return null
    }

    const input = ssmlEnabled.value
      ? speechStore.generateSSML(request.text, voice, { ...providerConfig, pitch: pitch.value, speed: rate.value })
      : request.text

    try {
      const res = await generateSpeech({
        ...provider.speech(model, providerConfig),
        input,
        voice: voice.id,
      })

      if (signal.aborted || !res || res.byteLength === 0) {
        if (!signal.aborted)
          emitStageNarrationFailure(request.intentId, 'Speech provider returned no audio.')
        return null
      }

      const audioBuffer = await audioContext.decodeAudioData(res)
      return audioBuffer
    }
    catch (error) {
      emitStageNarrationFailure(request.intentId, error instanceof Error ? error.message : 'Speech synthesis failed.')
      return null
    }
  },
  playback: bufferingPlayback,
})

void speechRuntimeStore.registerHost(speechPipeline)

// When an intent ends, concatenate buffered segments (if any) and schedule
// a single, gapless AudioBuffer for playback. This improves perceived
// continuity and ensures lipsync sees uninterrupted audio.
speechPipeline.on('onIntentEnd', (intentId) => {
  try {
    const items = intentAudioBuffers.get(intentId as string)
    if (!items || items.length === 0)
      return

    const buffers = items.map(i => i.audio).filter(Boolean) as AudioBuffer[]
    const concatenated = concatAudioBuffers(audioContext, buffers)
    if (!concatenated) {
      // Fallback: schedule original items in order
      for (const it of items) {
        playbackManager.schedule(it)
      }
    }
    else {
      const first = items[0]
      const combinedText = items.map(i => i.text ?? '').join(' ')
      const combinedItem = {
        id: createSimpleId('playback'),
        streamId: first.streamId,
        intentId: first.intentId,
        ownerId: first.ownerId,
        priority: first.priority,
        text: combinedText,
        special: first.special,
        audio: concatenated,
        createdAt: Date.now(),
      }
      playbackManager.schedule(combinedItem as any)
    }
  }
  finally {
    intentAudioBuffers.delete(intentId as string)
  }
})

speechPipeline.on('onSpecial', (segment) => {
  if (segment.special)
    playSpecialToken(segment.special)
})

playbackManager.onEnd(({ item }) => {
  if (item.special)
    playSpecialToken(item.special)

  stageNarrationMuteIntents.delete(item.intentId)
  stageNarrationPayloads.delete(item.intentId)
  if (isStageNarrationOwner(item.ownerId))
    previewNarrationIntent.value = undefined

  nowSpeaking.value = false
  mouthOpenSize.value = 0
  try {
    postTtsActive({ type: 'tts-active', active: false })
  }
  catch {}
})

playbackManager.onInterrupt(({ item }) => {
  stageNarrationMuteIntents.delete(item.intentId)
  stageNarrationPayloads.delete(item.intentId)
  if (isStageNarrationOwner(item.ownerId)) {
    const ownerId = item.ownerId as StageNarrationRequest['ownerId']
    previewNarrationIntent.value = undefined
    try {
      postStageNarration({
        type: 'playback-interrupted',
        ownerId,
      })
    }
    catch {}
  }
  try {
    postTtsActive({ type: 'tts-active', active: false })
  }
  catch {}
})

playbackManager.onStart(({ item }) => {
  const isPreviewPlayback = isStageNarrationOwner(item.ownerId)
  nowSpeaking.value = true
  try {
    postTtsActive({ type: 'tts-active', active: true })
  }
  catch {}
  if (isPreviewPlayback) {
    const payload = stageNarrationPayloads.get(item.intentId)
    if (payload)
      applyStageNarrationVisuals(payload)
    const ownerId = item.ownerId as StageNarrationRequest['ownerId']
    try {
      postStageNarration({
        type: 'playback-started',
        ownerId,
      })
    }
    catch {}
  }
  // NOTICE: postCaption and postPresent may throw errors if the BroadcastChannel is closed
  // (e.g., when navigating away from the page). We wrap these in try-catch to prevent
  // breaking playback when the channel is unavailable.
  if (!isPreviewPlayback) {
    assistantCaption.value += ` ${item.text}`
    try {
      postCaption({ type: 'caption-assistant', text: assistantCaption.value })
    }
    catch {
      // BroadcastChannel may be closed - don't break playback
    }
    try {
      postPresent({ type: 'assistant-append', text: item.text })
    }
    catch {
      // BroadcastChannel may be closed - don't break playback
    }
  }
})

function startLipSyncLoop() {
  if (lipSyncLoopId.value)
    return

  const tick = () => {
    if (!nowSpeaking.value || !live2dLipSync.value) {
      mouthOpenSize.value = 0
      mouthFormValue.value = undefined
    }
    else {
      const mouthPose = resolveLive2DMouthPose(live2dLipSync.value.getVowelWeights())
      mouthOpenSize.value = mouthPose.mouthOpen
      mouthFormValue.value = mouthPose.mouthForm
    }
    lipSyncLoopId.value = requestAnimationFrame(tick)
  }

  lipSyncLoopId.value = requestAnimationFrame(tick)
}

function stopLipSyncLoop() {
  if (lipSyncLoopId.value) {
    cancelAnimationFrame(lipSyncLoopId.value)
    lipSyncLoopId.value = undefined
  }

  mouthOpenSize.value = 0
  mouthFormValue.value = undefined
}

function resetLive2dLipSync() {
  stopLipSyncLoop()

  try {
    lipSyncNode.value?.disconnect()
  }
  catch {

  }

  lipSyncNode.value = undefined
  live2dLipSync.value = undefined
  lipSyncStarted.value = false
}

function syncLipSyncLoop() {
  if (shouldRunLive2dLipSyncLoop({
    stageModelRenderer: stageModelRenderer.value,
    paused: Boolean(props.paused),
  }) && lipSyncStarted.value) {
    startLipSyncLoop()
    return
  }

  stopLipSyncLoop()
}

async function setupLipSync() {
  if (stageModelRenderer.value !== 'live2d') {
    resetLive2dLipSync()
    return
  }

  if (lipSyncStarted.value)
    return

  try {
    const lipSync = await createLive2DLipSync(audioContext, wlipsyncProfile as Profile, live2dLipSyncOptions)
    live2dLipSync.value = lipSync
    lipSyncNode.value = lipSync.node
    await audioContext.resume()
    lipSyncStarted.value = true
    syncLipSyncLoop()
  }
  catch (error) {
    resetLive2dLipSync()
    console.error('Failed to setup Live2D lip sync', error)
  }
}

function setupAnalyser() {
  if (!audioAnalyser.value) {
    audioAnalyser.value = audioContext.createAnalyser()
  }
}

chatHookCleanups.push(onBeforeMessageComposed(async () => {
  playbackManager.stopAll('new-message')

  setupAnalyser()
  await setupLipSync()
  // Reset assistant caption for a new message
  assistantCaption.value = ''
  try {
    postCaption({ type: 'caption-assistant', text: '' })
  }
  catch (error) {
    // BroadcastChannel may be closed if user navigated away - don't break flow
    console.warn('[Stage] Failed to post caption reset (channel may be closed)', { error })
  }
  try {
    postPresent({ type: 'assistant-reset' })
  }
  catch (error) {
    // BroadcastChannel may be closed if user navigated away - don't break flow
    console.warn('[Stage] Failed to post present reset (channel may be closed)', { error })
  }

  if (currentChatIntent) {
    currentChatIntent.cancel('new-message')
    currentChatIntent = null
  }

  currentChatIntent = speechRuntimeStore.openIntent({
    ownerId: activeCardId.value,
    priority: 'normal',
    behavior: 'queue',
  })
}))

chatHookCleanups.push(onBeforeSend(async () => {
  currentMotion.value = { group: EmotionThinkMotionName }
}))

chatHookCleanups.push(onTokenLiteral(async (literal) => {
  currentChatIntent?.writeLiteral(literal)
}))

chatHookCleanups.push(onTokenSpecial(async (special) => {
  // console.debug('Stage received special token:', special)
  currentChatIntent?.writeSpecial(special)
}))

chatHookCleanups.push(onStreamEnd(async () => {
  delaysQueue.enqueue(llmInferenceEndToken)
  currentChatIntent?.writeFlush()
}))

chatHookCleanups.push(onAssistantResponseEnd(async (_message) => {
  currentChatIntent?.end()
  currentChatIntent = null
  // const res = await embed({
  //   ...transformersProvider.embed('Xenova/nomic-embed-text-v1'),
  //   input: message,
  // })

  // await db.value?.execute(`INSERT INTO memory_test (vec) VALUES (${JSON.stringify(res.embedding)});`)
}))

watch(() => previewRequest.value?.id, (requestId) => {
  if (!requestId || requestId === lastScenePreviewRequestId.value)
    return

  const payload = previewRequest.value
  if (!payload)
    return

  lastScenePreviewRequestId.value = requestId
  runScenePreview(payload)
}, { immediate: true })

watch(() => directTtsRequest.value?.id, (requestId) => {
  if (!requestId || requestId === lastDirectTtsRequestId.value)
    return

  const payload = directTtsRequest.value
  if (!payload)
    return

  lastDirectTtsRequestId.value = requestId
  runScenePreview(buildDirectTtsScenePreviewRequest(payload))
}, { immediate: true })

watch(stageNarrationEvent, (event) => {
  if (!event)
    return

  if (event.type === 'direct-tts-request') {
    const requestId = event.payload?.id
    if (!requestId || requestId === lastDirectTtsRequestId.value)
      return

    lastDirectTtsRequestId.value = requestId
    runScenePreview(buildDirectTtsScenePreviewRequest(event.payload))
    return
  }

  if (event.type === 'scene-preview-request') {
    const requestId = event.payload?.id
    if (!requestId || requestId === lastScenePreviewRequestId.value)
      return

    lastScenePreviewRequestId.value = requestId
    runScenePreview(event.payload)
  }
})

// Resume audio context on first user interaction (browser requirement)
let audioContextResumed = false
function resumeAudioContextOnInteraction() {
  if (audioContextResumed || !audioContext)
    return
  audioContextResumed = true
  audioContext.resume().catch(() => {
    // Ignore errors - audio context will be resumed when needed
  })
}

// Add event listeners for user interaction
if (typeof window !== 'undefined') {
  const events = ['click', 'touchstart', 'keydown']
  events.forEach((event) => {
    window.addEventListener(event, resumeAudioContextOnInteraction, { once: true, passive: true })
  })
}

onMounted(async () => {
  db.value = drizzle({ connection: { bundles: getImportUrlBundles() } })
  await db.value.execute(`CREATE TABLE memory_test (vec FLOAT[768]);`)
})

watch([stageModelRenderer, () => props.paused], ([renderer]) => {
  if (renderer !== 'live2d') {
    resetLive2dLipSync()
    return
  }

  syncLipSyncLoop()
}, { immediate: true })

function canvasElement() {
  if (stageModelRenderer.value === 'live2d')
    return live2dSceneRef.value?.canvasElement()

  else if (stageModelRenderer.value === 'vrm')
    return vrmViewerRef.value?.canvasElement()
}

function readRenderTargetRegionAtClientPoint(clientX: number, clientY: number, radius: number) {
  if (stageModelRenderer.value !== 'vrm')
    return null

  return vrmViewerRef.value?.readRenderTargetRegionAtClientPoint?.(clientX, clientY, radius) ?? null
}

onUnmounted(() => {
  resetLive2dLipSync()
  chatHookCleanups.forEach(dispose => dispose?.())
  viewUpdateCleanups.forEach(dispose => dispose?.())
})

defineExpose({
  canvasElement,
  readRenderTargetRegionAtClientPoint,
})
</script>

<template>
  <div relative h-full w-full>
    <div h-full w-full>
      <Live2DScene
        v-if="stageModelRenderer === 'live2d' && showStage"
        ref="live2dSceneRef"
        v-model:state="componentState"
        min-w="50% <lg:full" min-h="100 sm:100"
        h-full w-full flex-1
        :model-src="stageModelSelectedUrl"
        :model-id="stageModelSelected"
        :focus-at="focusAt"
        :mouth-open-size="mouthOpenSize"
        :mouth-form-value="mouthFormValue"
        :paused="paused"
        :x-offset="xOffset"
        :y-offset="yOffset"
        :scale="scale"
        :disable-focus-at="live2dDisableFocus"
        :theme-colors-hue="themeColorsHue"
        :theme-colors-hue-dynamic="themeColorsHueDynamic"
        :live2d-idle-animation-enabled="live2dIdleAnimationEnabled"
        :live2d-auto-blink-enabled="live2dAutoBlinkEnabled"
        :live2d-force-auto-blink-enabled="live2dForceAutoBlinkEnabled"
        :live2d-shadow-enabled="live2dShadowEnabled"
        :live2d-max-fps="live2dMaxFps"
        :webpage-narration-enabled="resolvedWebpageNarrationEnabled"
        :webpage-narration-intent="resolvedWebpageNarrationIntent"
      />
      <ThreeScene
        v-if="stageModelRenderer === 'vrm' && showStage"
        ref="vrmViewerRef"
        v-model:state="componentState"
        min-w="50% <lg:full" min-h="100 sm:100" h-full w-full flex-1
        :model-src="stageModelSelectedUrl"
        :idle-animation="animations.idleLoop.toString()"
        :paused="paused"
        :show-axes="stageViewControlsEnabled"
        :current-audio-source="currentAudioSource"
        @error="console.error"
      />
    </div>
  </div>
</template>
