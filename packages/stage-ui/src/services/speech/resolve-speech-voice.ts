import type { VoiceInfo } from '../../stores/providers'

interface ResolveSpeechVoiceInput {
  activeSpeechVoice: VoiceInfo | undefined
  activeSpeechVoiceId: string
  providerConfig: Record<string, unknown>
  providerId: string
}

function createFallbackVoice(id: string, providerId: string) {
  return {
    id,
    name: id,
    description: id,
    previewURL: '',
    languages: [{ code: 'zh-CN', title: 'Chinese' }],
    provider: providerId,
    gender: 'female',
  } satisfies VoiceInfo
}

export function resolveSpeechVoice(input: ResolveSpeechVoiceInput) {
  if (input.activeSpeechVoice)
    return input.activeSpeechVoice

  if (input.providerId === 'openai-compatible-audio-speech' && typeof input.providerConfig.voice === 'string' && input.providerConfig.voice.trim()) {
    return createFallbackVoice(input.providerConfig.voice.trim(), input.providerId)
  }

  if (input.activeSpeechVoiceId.trim())
    return createFallbackVoice(input.activeSpeechVoiceId.trim(), input.providerId)

  return undefined
}
