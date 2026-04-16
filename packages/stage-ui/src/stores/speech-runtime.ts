import { defineStore } from 'pinia'

import { createSpeechPipelineRuntime } from '../services/speech/pipeline-runtime'

export const useSpeechRuntimeStore = defineStore('speech-runtime', () => {
  const runtime = createSpeechPipelineRuntime()

  function openIntent(options?: Parameters<typeof runtime.openIntent>[0]) {
    return runtime.openIntent(options)
  }

  async function registerHost(pipeline: Parameters<typeof runtime.registerHost>[0]) {
    await runtime.registerHost(pipeline)
  }

  function onPlaybackStart(listener: Parameters<typeof runtime.onPlaybackStart>[0]) {
    return runtime.onPlaybackStart(listener)
  }

  function onPlaybackEnd(listener: Parameters<typeof runtime.onPlaybackEnd>[0]) {
    return runtime.onPlaybackEnd(listener)
  }

  function onPlaybackInterrupt(listener: Parameters<typeof runtime.onPlaybackInterrupt>[0]) {
    return runtime.onPlaybackInterrupt(listener)
  }

  function isHost() {
    return runtime.isHost()
  }

  async function dispose() {
    await runtime.dispose()
  }

  return {
    openIntent,
    registerHost,
    onPlaybackStart,
    onPlaybackEnd,
    onPlaybackInterrupt,
    isHost,
    dispose,
  }
})
