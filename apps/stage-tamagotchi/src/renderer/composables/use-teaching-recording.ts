import { onUnmounted, shallowRef } from 'vue'

function resolveMimeType() {
  const preferred = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]

  for (const mimeType of preferred) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mimeType))
      return mimeType
  }

  return ''
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sanitizeStem(input: string) {
  return input
    .trim()
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    || 'airi-teaching-demo'
}

export function useTeachingRecording(options: {
  onError?: (error: unknown) => void
  onSaved?: (fileName: string) => void
  onStateChange?: (state: 'idle' | 'recording' | 'requesting' | 'saving') => void
}) {
  const recorder = shallowRef<MediaRecorder>()
  const stream = shallowRef<MediaStream | null>(null)
  const timeoutId = shallowRef<number>()
  const chunks = shallowRef<Blob[]>([])
  const recording = shallowRef(false)

  function clearTimeoutIfNeeded() {
    if (timeoutId.value != null) {
      window.clearTimeout(timeoutId.value)
      timeoutId.value = undefined
    }
  }

  function cleanupStream() {
    stream.value?.getTracks().forEach(track => track.stop())
    stream.value = null
  }

  async function startRecording(payload: {
    durationMs: number
    stem: string
  }) {
    if (recording.value)
      return

    try {
      options.onStateChange?.('requesting')

      const mediaStream = await navigator.mediaDevices.getDisplayMedia({
        audio: false,
        video: true,
      })

      stream.value = mediaStream
      chunks.value = []

      const mimeType = resolveMimeType()
      recorder.value = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined)

      recorder.value.ondataavailable = (event) => {
        if (event.data.size > 0)
          chunks.value.push(event.data)
      }

      recorder.value.onstop = () => {
        options.onStateChange?.('saving')
        const blob = new Blob(chunks.value, { type: recorder.value?.mimeType || 'video/webm' })
        const stamp = new Date().toISOString().replaceAll(':', '-')
        const fileName = `${sanitizeStem(payload.stem)}-${stamp}.webm`
        downloadBlob(blob, fileName)
        cleanupStream()
        clearTimeoutIfNeeded()
        recording.value = false
        options.onSaved?.(fileName)
        options.onStateChange?.('idle')
      }

      recorder.value.start(250)
      recording.value = true
      options.onStateChange?.('recording')

      timeoutId.value = window.setTimeout(() => {
        void stopRecording()
      }, payload.durationMs)
    }
    catch (error) {
      cleanupStream()
      clearTimeoutIfNeeded()
      recording.value = false
      options.onError?.(error)
      options.onStateChange?.('idle')
    }
  }

  async function stopRecording() {
    if (!recording.value || !recorder.value)
      return

    clearTimeoutIfNeeded()
    if (recorder.value.state !== 'inactive')
      recorder.value.stop()
  }

  onUnmounted(() => {
    clearTimeoutIfNeeded()
    if (recorder.value && recorder.value.state !== 'inactive')
      recorder.value.stop()
    cleanupStream()
  })

  return {
    recording,
    startRecording,
    stopRecording,
  }
}
