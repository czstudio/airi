<script setup lang="ts">
import type { ChatProvider } from '@xsai-ext/providers/utils'

import workletUrl from '@proj-airi/stage-ui/workers/vad/process.worklet?worker&url'

import { electron } from '@proj-airi/electron-eventa'
import {
  useElectronEventaInvoke,
  useElectronMouseAroundWindowBorder,
  useElectronMouseInElement,
  useElectronMouseInWindow,
  useElectronRelativeMouse,
} from '@proj-airi/electron-vueuse'
import { useThreeSceneIsTransparentAtPoint } from '@proj-airi/stage-ui-three'
import { WidgetStage } from '@proj-airi/stage-ui/components/scenes'
import { useAudioRecorder } from '@proj-airi/stage-ui/composables/audio/audio-recorder'
import { useCanvasPixelIsTransparentAtPoint } from '@proj-airi/stage-ui/composables/canvas-alpha'
import { useVAD } from '@proj-airi/stage-ui/stores/ai/models/vad'
import { useChatOrchestratorStore } from '@proj-airi/stage-ui/stores/chat'
import { useLive2d } from '@proj-airi/stage-ui/stores/live2d'
import { useConsciousnessStore } from '@proj-airi/stage-ui/stores/modules/consciousness'
import { useHearingSpeechInputPipeline } from '@proj-airi/stage-ui/stores/modules/hearing'
import { useSpeechStore } from '@proj-airi/stage-ui/stores/modules/speech'
import { useVisionOrchestratorStore, useVisionStore } from '@proj-airi/stage-ui/stores/modules/vision'
import { useOnboardingStore } from '@proj-airi/stage-ui/stores/onboarding'
import { useProvidersStore } from '@proj-airi/stage-ui/stores/providers'
import { useSettings, useSettingsAudioDevice, useSettingsSceneDirector } from '@proj-airi/stage-ui/stores/settings'
import { useSpeechRuntimeStore } from '@proj-airi/stage-ui/stores/speech-runtime'
import { refDebounced, useBroadcastChannel } from '@vueuse/core'
import { generateText } from '@xsai/generate-text'
import { message } from '@xsai/utils-chat'
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted, ref, toRef, watch } from 'vue'
import { toast } from 'vue-sonner'

import ControlsIsland from '../components/stage-islands/controls-island/index.vue'
import ResourceStatusIsland from '../components/stage-islands/resource-status-island/index.vue'
import StatusIsland from '../components/stage-islands/status-island/index.vue'

import { electronOpenOnboarding, widgetsAdd, widgetsOpenWindow, widgetsPrepareWindow, widgetsUpdate } from '../../shared/eventa'
import { buildFallbackScreenTeachingScript, buildScreenTeachingPrompt } from '../composables/screen-teaching-script'
import { useStagePetDirectManipulation } from '../composables/use-stage-pet-direct-manipulation'
import { useTeachingRecording } from '../composables/use-teaching-recording'
import { useVisionScreenCapture } from '../composables/use-vision-screen-capture'
import { useControlsIslandStore } from '../stores/controls-island'
import { useStageWindowLifecycleStore } from '../stores/stage-window-lifecycle'
import { useWindowStore } from '../stores/window'
import { shouldExitImmersiveStageModeOnKey, shouldShowImmersiveExitHandle } from '../utils/immersive-stage-mode'
import { shouldShowStageChrome } from '../utils/stage-chrome'
import { shouldSampleStageTransparency } from '../utils/stage-three-transparency'

const controlsIslandRef = ref<InstanceType<typeof ControlsIsland>>()
const statusIslandRef = ref<InstanceType<typeof StatusIsland>>()
const widgetStageRef = ref<InstanceType<typeof WidgetStage>>()
const stageCanvas = toRef(() => widgetStageRef.value?.canvasElement())
const stageHostRef = ref<HTMLElement>()
const componentStateStage = ref<'pending' | 'loading' | 'mounted'>('pending')

const isLoading = ref(true)

const isIgnoringMouseEvents = ref(false)
const shouldFadeOnCursorWithin = ref(false)
const ttsActive = ref(false)

// Broadcast channel to listen for TTS active state
interface TtsActiveEvent {
  type: 'tts-active'
  active: boolean
}
const { data: ttsActiveData } = useBroadcastChannel<TtsActiveEvent, TtsActiveEvent>({ name: 'airi-tts-active' })

// Watch for TTS active state changes
watch(() => ttsActiveData.value, (event) => {
  if (!event)
    return
  if (event.type === 'tts-active') {
    ttsActive.value = event.active
  }
}, { immediate: true })

const onboardingStore = useOnboardingStore()
const sceneDirectorStore = useSettingsSceneDirector()
const settingsStore = useSettings()
const openOnboarding = useElectronEventaInvoke(electronOpenOnboarding)
const openWidgets = useElectronEventaInvoke(widgetsOpenWindow)
const prepareWidgetWindow = useElectronEventaInvoke(widgetsPrepareWindow)
const addWidget = useElectronEventaInvoke(widgetsAdd)
const updateWidget = useElectronEventaInvoke(widgetsUpdate)
const { overlayRequest, recordingRequest, recordingStatus, teachingOverlayAutoOpen } = storeToRefs(sceneDirectorStore)

const { isOutside: isOutsideWindow } = useElectronMouseInWindow()
const controlsIslandElement = computed(() => controlsIslandRef.value?.$el as HTMLElement | undefined)
const { isOutside } = useElectronMouseInElement(controlsIslandElement)
const { isOutside: isOutsideStatusIsland } = useElectronMouseInElement(statusIslandRef)
const isOutsideFor250Ms = refDebounced(isOutside, 250)
const isOutsideStatusIslandFor250Ms = refDebounced(isOutsideStatusIsland, 250)
const { x: relativeMouseX, y: relativeMouseY } = useElectronRelativeMouse()
// NOTICE: In real-world use cases of Fade on Hover feature, the cursor may move around the edge of the
// model rapidly, causing flickering effects when checking pixel transparency strictly.
// Here we use render-target pixel sampling to keep detection aligned with the actual render output.
const isTransparentByPixels = useCanvasPixelIsTransparentAtPoint(
  stageCanvas,
  relativeMouseX,
  relativeMouseY,
  { regionRadius: 25 },
)
const isTransparentByThree = useThreeSceneIsTransparentAtPoint(
  widgetStageRef,
  relativeMouseX,
  relativeMouseY,
  { regionRadius: 25 },
)

const { stageModelRenderer, immersiveStageMode } = storeToRefs(settingsStore)
const { stagePaused } = storeToRefs(useStageWindowLifecycleStore())
const { fadeOnHoverEnabled } = storeToRefs(useControlsIslandStore())
const visionStore = useVisionStore()
const visionOrchestratorStore = useVisionOrchestratorStore()
const { activeProvider: activeVisionProvider, activeModel: activeVisionModel } = storeToRefs(visionStore)
const shouldUseThreeTransparencyHitTest = computed(() => shouldSampleStageTransparency({
  componentState: componentStateStage.value,
  fadeOnHoverEnabled: fadeOnHoverEnabled.value,
  stageModelRenderer: stageModelRenderer.value,
  stagePaused: stagePaused.value,
}))
const isTransparent = computed(() => {
  if (stagePaused.value || componentStateStage.value !== 'mounted' || !fadeOnHoverEnabled.value)
    return true

  if (stageModelRenderer.value === 'vrm')
    return shouldUseThreeTransparencyHitTest.value ? isTransparentByThree.value : true

  if (stageModelRenderer.value === 'live2d')
    return isTransparentByPixels.value

  return true
})

const screenTeachingVideoRef = ref<HTMLVideoElement | null>(null)
const {
  activeSourceId: teachingCaptureSourceId,
  activeSource: teachingCaptureSource,
  hasFetchedOnce: teachingCaptureHasFetchedOnce,
  refetchSources: refetchTeachingSources,
  startStream: startTeachingStream,
  stopStream: stopTeachingStream,
  cleanup: cleanupTeachingCapture,
  captureFrame: captureTeachingFrame,
} = useVisionScreenCapture({
  types: ['screen', 'window'],
  fetchWindowIcons: true,
})

const { isNearAnyBorder: isAroundWindowBorder } = useElectronMouseAroundWindowBorder({ threshold: 30 })
const isAroundWindowBorderFor250Ms = refDebounced(isAroundWindowBorder, 250)

const setIgnoreMouseEvents = useElectronEventaInvoke(electron.window.setIgnoreMouseEvents)

const live2dStore = useLive2d()
const { scale, positionInPercentageString } = storeToRefs(live2dStore)
const { live2dLookAtX, live2dLookAtY } = storeToRefs(useWindowStore())
const { interactionArmed: petInteractionArmed } = useStagePetDirectManipulation({
  disabled: () => stagePaused.value || componentStateStage.value !== 'mounted',
  renderer: stageModelRenderer,
  stageElement: () => stageHostRef.value,
  viewportHeight: () => window.innerHeight,
  viewportWidth: () => window.innerWidth,
})

watch(componentStateStage, () => isLoading.value = componentStateStage.value !== 'mounted', { immediate: true })

const { pause, resume } = watch(isTransparent, (transparent) => {
  shouldFadeOnCursorWithin.value = fadeOnHoverEnabled.value && !transparent
}, { immediate: true })

const hearingDialogOpen = computed(() => controlsIslandRef.value?.hearingDialogOpen ?? false)

watch([isOutsideFor250Ms, isOutsideStatusIslandFor250Ms, isAroundWindowBorderFor250Ms, isOutsideWindow, isTransparent, hearingDialogOpen, fadeOnHoverEnabled, stagePaused, petInteractionArmed], () => {
  if (stagePaused.value) {
    isIgnoringMouseEvents.value = false
    shouldFadeOnCursorWithin.value = false
    setIgnoreMouseEvents([false, { forward: true }])
    pause()
    return
  }

  if (hearingDialogOpen.value) {
    // Hearing dialog/drawer is open; keep window interactive
    isIgnoringMouseEvents.value = false
    shouldFadeOnCursorWithin.value = false
    setIgnoreMouseEvents([false, { forward: true }])
    pause()
    return
  }

  const insideControls = !isOutsideFor250Ms.value || !isOutsideStatusIslandFor250Ms.value
  const nearBorder = isAroundWindowBorderFor250Ms.value
  const interactionOverride = petInteractionArmed.value

  if (insideControls || nearBorder || interactionOverride) {
    // Inside interactive controls or near resize border: do NOT ignore events
    isIgnoringMouseEvents.value = false
    shouldFadeOnCursorWithin.value = interactionOverride
    setIgnoreMouseEvents([false, { forward: true }])
    pause()
  }
  else {
    const fadeEnabled = fadeOnHoverEnabled.value
    // Otherwise allow click-through while we fade UI based on transparency (when enabled)
    isIgnoringMouseEvents.value = fadeEnabled
    shouldFadeOnCursorWithin.value = fadeEnabled && !isOutsideWindow.value && !isTransparent.value
    setIgnoreMouseEvents([fadeEnabled, { forward: true }])
    if (fadeEnabled)
      resume()
    else
      pause()
  }
})

const settingsAudioDeviceStore = useSettingsAudioDevice()
const { stream, enabled } = storeToRefs(settingsAudioDeviceStore)
const { askPermission } = settingsAudioDeviceStore
const { startRecord, stopRecord, onStopRecord } = useAudioRecorder(stream)
const hearingPipeline = useHearingSpeechInputPipeline()
const {
  transcribeForRecording,
  transcribeForMediaStream,
  stopStreamingTranscription,
} = hearingPipeline
const { supportsStreamInput } = storeToRefs(hearingPipeline)
const providersStore = useProvidersStore()
const consciousnessStore = useConsciousnessStore()
const speechStore = useSpeechStore()
const speechRuntimeStore = useSpeechRuntimeStore()
const { activeProvider: activeChatProvider, activeModel: activeChatModel } = storeToRefs(consciousnessStore)
const { activeSpeechProvider, activeSpeechModel, activeSpeechVoiceId } = storeToRefs(speechStore)
const chatStore = useChatOrchestratorStore()
const shouldUseStreamInput = computed(() => supportsStreamInput.value && !!stream.value)

const {
  init: initVAD,
  dispose: disposeVAD,
  start: startVAD,
  loaded: vadLoaded,
} = useVAD(workletUrl, {
  threshold: ref(0.6),
  onSpeechStart: () => {
    void handleSpeechStart()
  },
  onSpeechEnd: () => {
    void handleSpeechEnd()
  },
})

let stopOnStopRecord: (() => void) | undefined

// Caption overlay broadcast channel
type CaptionChannelEvent
  = | { type: 'caption-speaker', text: string }
    | { type: 'caption-assistant', text: string }
const { post: postCaption } = useBroadcastChannel<CaptionChannelEvent, CaptionChannelEvent>({ name: 'airi-caption-overlay' })
const teachingOverlayWidgetId = ref('')
const { recording, startRecording, stopRecording } = useTeachingRecording({
  onError: (error) => {
    const message = error instanceof Error ? error.message : String(error)
    sceneDirectorStore.setRecordingStatus({ message, state: 'error' })
  },
  onSaved: (fileName) => {
    sceneDirectorStore.setRecordingStatus({ fileName, message: `Saved ${fileName}`, state: 'idle' })
  },
  onStateChange: (state) => {
    if (state === 'recording') {
      sceneDirectorStore.setRecordingStatus({ startedAt: Date.now(), state })
      return
    }

    if (state === 'idle') {
      if (recordingStatus.value.state === 'error')
        return
      sceneDirectorStore.setRecordingStatus({ state })
      return
    }

    sceneDirectorStore.setRecordingStatus({
      message: state === 'requesting' ? 'Waiting for screen selection…' : 'Saving recording…',
      startedAt: recordingStatus.value.startedAt,
      state,
    })
  },
})

const showStageChrome = computed(() => shouldShowStageChrome({
  immersiveStageMode: immersiveStageMode.value,
  ttsActive: ttsActive.value,
}))
const showImmersiveExitHandle = computed(() => shouldShowImmersiveExitHandle({
  immersiveStageMode: immersiveStageMode.value,
  ttsActive: ttsActive.value,
}))

async function syncTeachingOverlay() {
  const request = overlayRequest.value
  if (!request)
    return

  const componentProps = {
    accent: request.payload.accent,
    cursor: request.payload.cursor,
    highlight: request.payload.highlight,
    lines: request.payload.lines,
    prompt: request.payload.prompt,
    summary: request.payload.summary,
    title: request.payload.title,
  }

  try {
    if (!teachingOverlayWidgetId.value) {
      const preparedId = await prepareWidgetWindow({})
      const widgetId = preparedId ?? `teaching-overlay-${Date.now().toString(36)}`
      teachingOverlayWidgetId.value = widgetId
      await addWidget({
        id: widgetId,
        componentName: 'teaching-overlay',
        componentProps,
        size: { cols: 3, rows: 2 },
        ttlMs: 0,
      })
    }
    else {
      await updateWidget({
        id: teachingOverlayWidgetId.value,
        componentProps,
      })
    }

    if (teachingOverlayAutoOpen.value) {
      await openWidgets({ id: teachingOverlayWidgetId.value })
    }
  }
  catch (error) {
    console.warn('[Main Page] Failed to sync teaching overlay widget', error)
  }
}

async function ensureTeachingCaptureReady() {
  if (!teachingCaptureHasFetchedOnce.value)
    await refetchTeachingSources()

  if (!teachingCaptureSourceId.value)
    throw new Error('No screen source available to capture.')

  const stream = await startTeachingStream()
  const video = screenTeachingVideoRef.value
  if (!video)
    throw new Error('Screen teaching video host is unavailable.')

  video.srcObject = stream
  await video.play()

  await new Promise<void>((resolve) => {
    if (video.readyState >= 2) {
      resolve()
      return
    }
    video.onloadedmetadata = () => resolve()
  })

  const dataUrl = captureTeachingFrame(video, 0.88, 1440, 900)
  if (!dataUrl)
    throw new Error('Failed to capture the current screen frame.')

  stopTeachingStream()
  video.pause()
  video.srcObject = null

  return dataUrl
}

async function withTimeout<T>(task: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return await new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} 超时，请稍后重试。`))
    }, timeoutMs)

    task.then((result) => {
      window.clearTimeout(timer)
      resolve(result)
    }).catch((error) => {
      window.clearTimeout(timer)
      reject(error)
    })
  })
}

async function buildDesktopTeachingScript(screenSummary: string) {
  try {
    const provider = await providersStore.getProviderInstance(activeChatProvider.value) as ChatProvider | undefined
    if (!provider || !activeChatModel.value)
      throw new Error('Chat provider is not ready.')

    const response = await withTimeout(generateText({
      ...provider.chat(activeChatModel.value),
      messages: message.messages(
        message.user(buildScreenTeachingPrompt({ screenSummary })),
      ),
    }), 15000, '讲解稿生成')

    const script = response.text?.trim()
    if (!script)
      throw new Error('Empty teaching script')

    return script
  }
  catch (error) {
    console.warn('[Main Page] Falling back to heuristic teaching script', error)
    return buildFallbackScreenTeachingScript({ screenSummary })
  }
}

async function ensureDesktopTeachingProviders() {
  if (!activeVisionProvider.value && activeChatProvider.value)
    activeVisionProvider.value = activeChatProvider.value
  if (!activeVisionModel.value && activeChatModel.value)
    activeVisionModel.value = activeChatModel.value

  if (!activeSpeechProvider.value || activeSpeechProvider.value === 'speech-noop')
    activeSpeechProvider.value = 'volcengine'
  if (!activeSpeechModel.value)
    activeSpeechModel.value = 'v1'
  if (!activeSpeechVoiceId.value)
    activeSpeechVoiceId.value = 'zh_female_yuanqinvyou_moon_bigtts'

  if (activeSpeechProvider.value)
    await speechStore.loadVoicesForProvider(activeSpeechProvider.value)
}

async function waitForScenePreviewPlaybackStart(timeoutMs = 10000) {
  return await new Promise<boolean>((resolve) => {
    let settled = false
    const cleanupFns: Array<() => void> = []
    const timer = window.setTimeout(() => finish(false), timeoutMs)

    function cleanup() {
      window.clearTimeout(timer)
      cleanupFns.splice(0).forEach(fn => fn())
    }

    function finish(result: boolean) {
      if (settled)
        return
      settled = true
      cleanup()
      resolve(result)
    }

    cleanupFns.push(speechRuntimeStore.onPlaybackStart((event) => {
      if (event.item.ownerId === 'scene-preview')
        finish(true)
    }))

    cleanupFns.push(speechRuntimeStore.onPlaybackInterrupt((event) => {
      if (event.item.ownerId === 'scene-preview')
        finish(false)
    }))
  })
}

async function handleTeachCurrentScreen() {
  try {
    toast.info('AIRI 正在准备读取屏幕并生成讲解稿…')
    await ensureDesktopTeachingProviders()
    const imageDataUrl = await ensureTeachingCaptureReady()
    toast.info('AIRI 已抓到屏幕，正在理解当前网页…')

    if (!activeVisionProvider.value || !activeVisionModel.value) {
      throw new Error('Vision model is not configured.')
    }

    let screenSummary = ''
    try {
      const result = await withTimeout(visionOrchestratorStore.processCapture({
        imageDataUrl,
        workloadId: 'screen:ocr',
        sourceId: teachingCaptureSourceId.value || 'screen:desktop-teach',
        publishContext: false,
      }), 15000, '屏幕理解')
      screenSummary = result.text
    }
    catch (error) {
      console.warn('[Main Page] Vision capture timed out or failed, falling back to source label', error)
      screenSummary = teachingCaptureSource.value?.name
        ? `当前窗口可能是：${teachingCaptureSource.value.name}。请先从页面主题开始，再解释主体内容和重点。`
        : '当前屏幕上是一个网页页面，请先讲页面主题，再讲最值得关注的重点。'
      toast.info('屏幕理解超时，AIRI 正在用保守模式继续讲课。')
    }

    const script = await buildDesktopTeachingScript(screenSummary)
    toast.info('AIRI 正在整理讲解稿并准备开口…')

    sceneDirectorStore.teachingDraftTitle = '屏幕网页讲解'
    sceneDirectorStore.teachingDraftSummary = screenSummary.slice(0, 180)
    sceneDirectorStore.teachingDraftPrompt = '围绕屏幕上的网页内容，由浅入深地讲解，并抓出最值得关注的重点。'
    sceneDirectorStore.teachingDraftScript = script
    sceneDirectorStore.teachingDraftEmotion = 'curious'
    sceneDirectorStore.teachingDraftEmotionIntensity = 0.86
    sceneDirectorStore.teachingSilentPreviewMuted = false
    sceneDirectorStore.teachingDraftHighlight = {
      ...sceneDirectorStore.teachingDraftHighlight,
      label: '当前重点',
      x: 14,
      y: 12,
      width: 72,
      height: 28,
    }
    sceneDirectorStore.teachingDraftCursor = {
      ...sceneDirectorStore.teachingDraftCursor,
      startX: 24,
      startY: 72,
      endX: 56,
      endY: 28,
      durationMs: 1600,
    }

    sceneDirectorStore.requestOverlayRefresh()
    sceneDirectorStore.requestSpeechPreview()

    const playbackStarted = await waitForScenePreviewPlaybackStart()
    if (!playbackStarted) {
      throw new Error('讲解稿已经生成，但语音没有成功开始播放。')
    }

    toast.success('AIRI 已开始讲课。')
  }
  catch (error) {
    console.error('[Main Page] Failed to teach current screen', error)
    toast.error(`开始讲课失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

async function handleSpeechStart() {
  if (shouldUseStreamInput.value) {
    console.info('Speech detected - transcription session should already be active')
    return
  }

  startRecord()
}

async function handleSpeechEnd() {
  if (shouldUseStreamInput.value) {
    // Keep streaming session alive; idle timer in pipeline will handle teardown.
    return
  }

  stopRecord()
}

async function startAudioInteraction() {
  try {
    console.info('[Main Page] Starting audio interaction...')

    initVAD().then(() => {
      if (stream.value)
        return startVAD(stream.value)
    }).catch((err) => {
      console.warn('[Main Page] VAD initialization failed (non-critical for Web Speech API):', err)
    })

    if (shouldUseStreamInput.value) {
      console.info('[Main Page] Starting streaming transcription...', {
        supportsStreamInput: supportsStreamInput.value,
        hasStream: !!stream.value,
      })

      if (!stream.value) {
        console.warn('[Main Page] Stream not available despite shouldUseStreamInput being true')
        return
      }

      // Use sentence deltas for live captions and speech end for final text.
      await transcribeForMediaStream(stream.value, {
        onSentenceEnd: (delta) => {
          console.info('[Main Page] Received transcription delta:', delta)
          const finalText = delta
          if (!finalText || !finalText.trim()) {
            return
          }

          postCaption({ type: 'caption-speaker', text: finalText })

          void (async () => {
            try {
              const provider = await providersStore.getProviderInstance(activeChatProvider.value)
              if (!provider || !activeChatModel.value) {
                console.warn('[Main Page] No provider or model available, skipping chat send')
                return
              }

              console.info('[Main Page] Sending transcription to chat:', finalText)
              await chatStore.ingest(finalText, { model: activeChatModel.value, chatProvider: provider as ChatProvider })
            }
            catch (err) {
              console.error('[Main Page] Failed to send chat from voice:', err)
            }
          })()
        },
        onSpeechEnd: (text) => {
          console.info('[Main Page] Speech ended, final text:', text)
          postCaption({ type: 'caption-speaker', text })
        },
      })

      console.info('[Main Page] Streaming transcription started successfully')
    }
    else {
      console.warn('[Main Page] Not starting streaming transcription:', {
        shouldUseStreamInput: shouldUseStreamInput.value,
        hasStream: !!stream.value,
        supportsStreamInput: supportsStreamInput.value,
      })
    }

    // Hook once
    stopOnStopRecord = onStopRecord(async (recording) => {
      if (shouldUseStreamInput.value)
        return

      const text = await transcribeForRecording(recording)
      if (!text || !text.trim())
        return

      // Update caption overlay speaker text via BroadcastChannel
      postCaption({ type: 'caption-speaker', text })

      try {
        const provider = await providersStore.getProviderInstance(activeChatProvider.value)
        if (!provider || !activeChatModel.value)
          return

        await chatStore.ingest(text, { model: activeChatModel.value, chatProvider: provider as ChatProvider })
      }
      catch (err) {
        console.error('Failed to send chat from voice:', err)
      }
    })
  }
  catch (e) {
    console.error('Audio interaction init failed:', e)
  }
}

function stopAudioInteraction() {
  try {
    stopOnStopRecord?.()
    stopOnStopRecord = undefined
    void stopStreamingTranscription(true)
    disposeVAD()
  }
  catch {}
}

watch(enabled, async (val) => {
  console.info('[Main Page] Audio enabled changed:', val, 'stream available:', !!stream.value)
  if (val) {
    await askPermission()
    await startAudioInteraction()
  }
  else {
    stopAudioInteraction()
  }
}, { immediate: true })

onMounted(() => {
  if (onboardingStore.needsOnboarding) {
    openOnboarding()
  }

  window.addEventListener('keydown', handleImmersiveStageModeKeydown)
})

watch(() => overlayRequest.value?.id, (requestId) => {
  if (!requestId)
    return

  void syncTeachingOverlay()
}, { immediate: true })

watch(() => recordingRequest.value?.id, (requestId) => {
  if (!requestId)
    return

  const request = recordingRequest.value
  if (!request)
    return

  if (request.action === 'start') {
    void startRecording({
      durationMs: request.durationMs,
      stem: request.stem,
    })
    return
  }

  void stopRecording()
}, { immediate: true })

onUnmounted(() => {
  stopAudioInteraction()
  cleanupTeachingCapture()
  window.removeEventListener('keydown', handleImmersiveStageModeKeydown)
})

function handleImmersiveStageModeKeydown(event: KeyboardEvent) {
  if (!immersiveStageMode.value)
    return

  if (!shouldExitImmersiveStageModeOnKey(event.key))
    return

  immersiveStageMode.value = false
}

function exitImmersiveStageMode() {
  immersiveStageMode.value = false
}

watch([stream, () => vadLoaded.value], async ([s, loaded]) => {
  if (enabled.value && loaded && s) {
    try {
      await startVAD(s)
    }
    catch (e) {
      console.error('Failed to start VAD with stream:', e)
    }
  }
})

// Assistant caption is broadcast from Stage.vue via the same channel
</script>

<template>
  <div
    max-h="[100vh]"
    max-w="[100vw]"
    flex="~ col"
    relative z-2 h-full overflow-hidden rounded-xl
    transition="opacity duration-500 ease-in-out"
  >
    <!-- Stage is always in DOM so TresCanvas can measure dimensions -->
    <div
      :class="[
        'relative h-full w-full items-end gap-2',
        'transition-opacity duration-250 ease-in-out',
      ]"
    >
      <div
        ref="stageHostRef"
        :class="[
          shouldFadeOnCursorWithin ? 'op-0' : 'op-100',
          'absolute',
          'top-0 left-0 w-full h-full',
          'overflow-hidden',
          'rounded-2xl',
          'transition-opacity duration-250 ease-in-out',
        ]"
      >
        <StatusIsland v-show="showStageChrome" ref="statusIslandRef" />
        <ResourceStatusIsland v-show="showStageChrome" />
        <WidgetStage
          ref="widgetStageRef"
          v-model:state="componentStateStage"
          h-full w-full
          flex-1
          :paused="stagePaused"
          :focus-at="{ x: live2dLookAtX, y: live2dLookAtY }"
          :scale="scale"
          :x-offset="positionInPercentageString.x"
          :y-offset="positionInPercentageString.y"
          mb="<md:18"
        />
        <ControlsIsland
          v-show="showStageChrome"
          ref="controlsIslandRef"
          @teach-current-screen="handleTeachCurrentScreen"
        />
        <video ref="screenTeachingVideoRef" class="hidden" muted playsinline />
        <div
          v-if="petInteractionArmed && showStageChrome"
          :class="[
            'pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-full px-3 py-1.5',
            'bg-black/55 text-white/90 backdrop-blur-md',
            'text-xs uppercase tracking-[0.18em]',
          ]"
        >
          Alt Drag To Reposition · Wheel To Scale
        </div>
        <div
          v-if="recording && showStageChrome"
          :class="[
            'pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded-full px-3 py-1.5',
            'bg-red-600/80 text-white backdrop-blur-md',
            'text-xs uppercase tracking-[0.18em]',
          ]"
        >
          Recording Teaching Demo…
        </div>
        <button
          v-if="showImmersiveExitHandle"
          type="button"
          :class="[
            'absolute right-3 top-3 z-40',
            'rounded-full px-3 py-1.5',
            'bg-black/50 text-white/85 backdrop-blur-md',
            'text-xs uppercase tracking-[0.18em]',
            'transition-all duration-200 ease-in-out',
            'hover:bg-black/70 hover:text-white',
          ]"
          @click="exitImmersiveStageMode"
        >
          退出沉浸
        </button>
      </div>
    </div>
    <!-- Loading overlay sits on top, does not hide the stage -->
    <div v-show="isLoading" class="absolute left-0 top-0 z-99 h-full w-full flex cursor-grab items-center justify-center overflow-hidden">
      <div
        :class="[
          'absolute h-24 w-full overflow-hidden rounded-xl',
          'flex items-center justify-center',
          'bg-white/80 dark:bg-neutral-950/80',
          'backdrop-blur-md',
        ]"
      >
        <div
          :class="[
            'drag-region',
            'absolute left-0 top-0',
            'h-full w-full flex items-center justify-center',
            'text-1.5rem text-primary-600 dark:text-primary-400 font-normal',
            'select-none',
            'animate-flash animate-duration-5s animate-count-infinite',
          ]"
        >
          Loading...
        </div>
      </div>
    </div>
  </div>
  <Transition
    enter-active-class="transition-opacity duration-250"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-250"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="false"
      class="absolute left-0 top-0 z-99 h-full w-full flex cursor-grab items-center justify-center overflow-hidden drag-region"
    >
      <div
        class="absolute h-32 w-full flex items-center justify-center overflow-hidden rounded-xl"
        bg="white/80 dark:neutral-950/80" backdrop-blur="md"
      >
        <div class="wall absolute top-0 h-8" />
        <div class="absolute left-0 top-0 h-full w-full flex animate-flash animate-duration-5s animate-count-infinite select-none items-center justify-center text-1.5rem text-primary-400 font-normal drag-region">
          DRAG HERE TO MOVE
        </div>
        <div class="wall absolute bottom-0 h-8 drag-region" />
      </div>
    </div>
  </Transition>
  <Transition
    enter-active-class="transition-opacity duration-250 ease-in-out"
    enter-from-class="opacity-50"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-250 ease-in-out"
    leave-from-class="opacity-100"
    leave-to-class="opacity-50"
  >
    <div v-if="isAroundWindowBorderFor250Ms && !isLoading" class="pointer-events-none absolute left-0 top-0 z-999 h-full w-full">
      <div
        :class="[
          'b-primary/50',
          'h-full w-full animate-flash animate-duration-3s animate-count-infinite b-4 rounded-2xl',
        ]"
      />
    </div>
  </Transition>
</template>

<style scoped>
@keyframes wall-move {
  0% {
    transform: translateX(calc(var(--wall-width) * -2));
  }
  100% {
    transform: translateX(calc(var(--wall-width) * 1));
  }
}

.wall {
  --at-apply: text-primary-300;

  --wall-width: 8px;
  animation: wall-move 1s linear infinite;
  background-image: repeating-linear-gradient(
    45deg,
    currentColor,
    currentColor var(--wall-width),
    #ff00 var(--wall-width),
    #ff00 calc(var(--wall-width) * 2)
  );
  width: calc(100% + 4 * var(--wall-width));
}
</style>

<route lang="yaml">
meta:
  layout: stage
</route>
