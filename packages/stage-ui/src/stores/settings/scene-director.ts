import { useLocalStorageManualReset } from '@proj-airi/stage-shared/composables'
import { defineStore } from 'pinia'
import { computed } from 'vue'

export interface TeachingHighlightDraft {
  height: number
  label: string
  width: number
  x: number
  y: number
}

export interface TeachingCursorDraft {
  durationMs: number
  endX: number
  endY: number
  startX: number
  startY: number
}

export interface ScenePreviewRequest {
  emotion: string
  id: string
  intensity: number
  muted: boolean
  prompt: string
  requestedAt: number
  text: string
}

export interface TeachingOverlayPayload {
  accent: string
  cursor: TeachingCursorDraft
  highlight: TeachingHighlightDraft
  lines: string[]
  prompt: string
  summary: string
  title: string
}

export interface SceneOverlayRequest {
  id: string
  payload: TeachingOverlayPayload
  requestedAt: number
}

export interface SceneRecordingRequest {
  action: 'start' | 'stop'
  durationMs: number
  id: string
  includeOverlay: boolean
  muteAudio: boolean
  requestedAt: number
  stem: string
}

export interface SceneRecordingStatus {
  fileName?: string
  message?: string
  startedAt?: number
  state: 'idle' | 'recording' | 'requesting' | 'saving' | 'error'
}

export interface DirectTtsRequest {
  emotion: string
  id: string
  intensity: number
  muted: boolean
  requestedAt: number
  text: string
}

function createId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function normalizeMultilineText(input: string) {
  return input
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
}

export const useSettingsSceneDirector = defineStore('settings-scene-director', () => {
  const petDirectManipulationEnabled = useLocalStorageManualReset<boolean>('settings/scene/pet-direct-manipulation-enabled', true)
  const petWheelScaleEnabled = useLocalStorageManualReset<boolean>('settings/scene/pet-wheel-scale-enabled', true)
  const teachingOverlayAutoOpen = useLocalStorageManualReset<boolean>('settings/scene/teaching-overlay-auto-open', true)
  const teachingSilentPreviewMuted = useLocalStorageManualReset<boolean>('settings/scene/teaching-silent-preview-muted', true)

  const teachingDraftTitle = useLocalStorageManualReset<string>('settings/scene/teaching-draft-title', 'Walking Through The Current Page')
  const teachingDraftSummary = useLocalStorageManualReset<string>('settings/scene/teaching-draft-summary', 'Explain the page in short steps, keep the pacing teacher-like, and leave room for emphasis.')
  const teachingDraftScript = useLocalStorageManualReset<string>(
    'settings/scene/teaching-draft-script',
    [
      'Start with the page goal in one sentence.',
      'Point at the most important card or call to action.',
      'Explain what the viewer should notice before moving on.',
    ].join('\n'),
  )
  const teachingDraftPrompt = useLocalStorageManualReset<string>(
    'settings/scene/teaching-draft-prompt',
    'Read the current page, explain it like a patient instructor, and emphasize only the important parts.',
  )
  const teachingDraftEmotion = useLocalStorageManualReset<string>('settings/scene/teaching-draft-emotion', 'curious')
  const teachingDraftEmotionIntensity = useLocalStorageManualReset<number>('settings/scene/teaching-draft-emotion-intensity', 0.72)
  const directTtsText = useLocalStorageManualReset<string>('settings/scene/direct-tts-text', '')
  const directTtsEmotion = useLocalStorageManualReset<string>('settings/scene/direct-tts-emotion', 'curious')
  const directTtsEmotionIntensity = useLocalStorageManualReset<number>('settings/scene/direct-tts-emotion-intensity', 0.82)
  const directTtsMuted = useLocalStorageManualReset<boolean>('settings/scene/direct-tts-muted', false)
  const teachingDraftAccent = useLocalStorageManualReset<string>('settings/scene/teaching-draft-accent', '#f59e0b')
  const teachingRecordingDurationMs = useLocalStorageManualReset<number>('settings/scene/teaching-recording-duration-ms', 30000)
  const teachingRecordingFileStem = useLocalStorageManualReset<string>('settings/scene/teaching-recording-file-stem', 'airi-teaching-demo')
  const teachingRecordingIncludeOverlay = useLocalStorageManualReset<boolean>('settings/scene/teaching-recording-include-overlay', true)
  const teachingDraftHighlight = useLocalStorageManualReset<TeachingHighlightDraft>('settings/scene/teaching-draft-highlight', {
    height: 22,
    label: 'Focus here',
    width: 54,
    x: 18,
    y: 18,
  })
  const teachingDraftCursor = useLocalStorageManualReset<TeachingCursorDraft>('settings/scene/teaching-draft-cursor', {
    durationMs: 1800,
    endX: 72,
    endY: 36,
    startX: 18,
    startY: 76,
  })

  const previewRequest = useLocalStorageManualReset<ScenePreviewRequest | null>('settings/scene/preview-request', null)
  const directTtsRequest = useLocalStorageManualReset<DirectTtsRequest | null>('settings/scene/direct-tts-request', null)
  const overlayRequest = useLocalStorageManualReset<SceneOverlayRequest | null>('settings/scene/overlay-request', null)
  const recordingRequest = useLocalStorageManualReset<SceneRecordingRequest | null>('settings/scene/recording-request', null)
  const recordingStatus = useLocalStorageManualReset<SceneRecordingStatus>('settings/scene/recording-status', {
    state: 'idle',
  })

  const teachingDraftLines = computed(() => normalizeMultilineText(teachingDraftScript.value))

  function buildOverlayPayload(): TeachingOverlayPayload {
    return {
      accent: teachingDraftAccent.value,
      cursor: { ...teachingDraftCursor.value },
      highlight: { ...teachingDraftHighlight.value },
      lines: teachingDraftLines.value,
      prompt: teachingDraftPrompt.value.trim(),
      summary: teachingDraftSummary.value.trim(),
      title: teachingDraftTitle.value.trim() || 'Teaching Overlay',
    }
  }

  function requestSpeechPreview() {
    previewRequest.value = {
      emotion: teachingDraftEmotion.value,
      id: createId('scene-preview'),
      intensity: teachingDraftEmotionIntensity.value,
      muted: teachingSilentPreviewMuted.value,
      prompt: teachingDraftPrompt.value.trim(),
      requestedAt: Date.now(),
      text: teachingDraftScript.value.trim(),
    }
  }

  function requestDirectTtsPreview() {
    directTtsRequest.value = {
      emotion: directTtsEmotion.value,
      id: createId('direct-tts'),
      intensity: directTtsEmotionIntensity.value,
      muted: directTtsMuted.value,
      requestedAt: Date.now(),
      text: directTtsText.value.trim(),
    }
  }

  function requestOverlayRefresh() {
    overlayRequest.value = {
      id: createId('scene-overlay'),
      payload: buildOverlayPayload(),
      requestedAt: Date.now(),
    }
  }

  function requestRecordingStart() {
    recordingStatus.value = {
      message: 'Preparing desktop capture…',
      state: 'requesting',
    }
    recordingRequest.value = {
      action: 'start',
      durationMs: teachingRecordingDurationMs.value,
      id: createId('scene-recording'),
      includeOverlay: teachingRecordingIncludeOverlay.value,
      muteAudio: true,
      requestedAt: Date.now(),
      stem: teachingRecordingFileStem.value.trim() || 'airi-teaching-demo',
    }
  }

  function requestRecordingStop() {
    recordingRequest.value = {
      action: 'stop',
      durationMs: teachingRecordingDurationMs.value,
      id: createId('scene-recording'),
      includeOverlay: teachingRecordingIncludeOverlay.value,
      muteAudio: true,
      requestedAt: Date.now(),
      stem: teachingRecordingFileStem.value.trim() || 'airi-teaching-demo',
    }
  }

  function setRecordingStatus(next: SceneRecordingStatus) {
    recordingStatus.value = next
  }

  function resetState() {
    petDirectManipulationEnabled.reset()
    petWheelScaleEnabled.reset()
    teachingOverlayAutoOpen.reset()
    teachingSilentPreviewMuted.reset()
    teachingDraftTitle.reset()
    teachingDraftSummary.reset()
    teachingDraftScript.reset()
    teachingDraftPrompt.reset()
    teachingDraftEmotion.reset()
    teachingDraftEmotionIntensity.reset()
    directTtsText.reset()
    directTtsEmotion.reset()
    directTtsEmotionIntensity.reset()
    directTtsMuted.reset()
    teachingDraftAccent.reset()
    teachingRecordingDurationMs.reset()
    teachingRecordingFileStem.reset()
    teachingRecordingIncludeOverlay.reset()
    teachingDraftHighlight.reset()
    teachingDraftCursor.reset()
    previewRequest.reset()
    directTtsRequest.reset()
    overlayRequest.reset()
    recordingRequest.reset()
    recordingStatus.reset()
  }

  return {
    petDirectManipulationEnabled,
    petWheelScaleEnabled,
    teachingOverlayAutoOpen,
    teachingSilentPreviewMuted,
    teachingDraftTitle,
    teachingDraftSummary,
    teachingDraftScript,
    teachingDraftPrompt,
    teachingDraftEmotion,
    teachingDraftEmotionIntensity,
    directTtsText,
    directTtsEmotion,
    directTtsEmotionIntensity,
    directTtsMuted,
    teachingDraftAccent,
    teachingRecordingDurationMs,
    teachingRecordingFileStem,
    teachingRecordingIncludeOverlay,
    teachingDraftHighlight,
    teachingDraftCursor,
    teachingDraftLines,
    previewRequest,
    directTtsRequest,
    overlayRequest,
    recordingRequest,
    recordingStatus,
    buildOverlayPayload,
    requestSpeechPreview,
    requestDirectTtsPreview,
    requestOverlayRefresh,
    requestRecordingStart,
    requestRecordingStop,
    setRecordingStatus,
    resetState,
  }
})
