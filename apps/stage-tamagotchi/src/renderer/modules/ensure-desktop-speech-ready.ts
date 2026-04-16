import type { Ref } from 'vue'

import {
  DEFAULT_DESKTOP_SPEECH_PROVIDER,
  DEFAULT_VOLCENGINE_MODEL,
  DEFAULT_VOLCENGINE_VOICE,
} from './provider-bootstrap'

export interface EnsureDesktopSpeechReadyOptions {
  activeSpeechModel: Ref<string>
  activeSpeechProvider: Ref<string>
  activeSpeechVoiceId: Ref<string>
  loadVoicesForProvider: (provider: string) => Promise<unknown>
}

export async function ensureDesktopSpeechReady(options: EnsureDesktopSpeechReadyOptions) {
  if (!options.activeSpeechProvider.value || options.activeSpeechProvider.value === 'speech-noop')
    options.activeSpeechProvider.value = DEFAULT_DESKTOP_SPEECH_PROVIDER

  if (!options.activeSpeechModel.value)
    options.activeSpeechModel.value = DEFAULT_VOLCENGINE_MODEL

  if (!options.activeSpeechVoiceId.value)
    options.activeSpeechVoiceId.value = DEFAULT_VOLCENGINE_VOICE

  if (options.activeSpeechProvider.value)
    await options.loadVoicesForProvider(options.activeSpeechProvider.value)
}
