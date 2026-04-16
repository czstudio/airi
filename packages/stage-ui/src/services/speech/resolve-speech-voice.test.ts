import { describe, expect, it } from 'vitest'

import { resolveSpeechVoice } from './resolve-speech-voice'

describe('resolveSpeechVoice', () => {
  it('returns the active speech voice when already resolved', () => {
    const voice = resolveSpeechVoice({
      activeSpeechVoice: {
        id: 'voice-a',
        name: 'Voice A',
        provider: 'volcengine',
        languages: [{ code: 'zh-CN', title: 'Chinese' }],
      },
      activeSpeechVoiceId: '',
      providerConfig: {},
      providerId: 'volcengine',
    })

    expect(voice?.id).toBe('voice-a')
  })

  it('falls back to activeSpeechVoiceId for volcengine-like providers', () => {
    const voice = resolveSpeechVoice({
      activeSpeechVoice: undefined,
      activeSpeechVoiceId: 'zh_female_yuanqinvyou_moon_bigtts',
      providerConfig: {},
      providerId: 'volcengine',
    })

    expect(voice?.id).toBe('zh_female_yuanqinvyou_moon_bigtts')
    expect(voice?.provider).toBe('volcengine')
  })

  it('falls back to providerConfig.voice for openai-compatible speech', () => {
    const voice = resolveSpeechVoice({
      activeSpeechVoice: undefined,
      activeSpeechVoiceId: '',
      providerConfig: {
        voice: 'alloy',
      },
      providerId: 'openai-compatible-audio-speech',
    })

    expect(voice?.id).toBe('alloy')
  })
})
