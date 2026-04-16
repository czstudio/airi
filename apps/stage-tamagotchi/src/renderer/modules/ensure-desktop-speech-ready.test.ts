import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { ensureDesktopSpeechReady } from './ensure-desktop-speech-ready'

describe('ensureDesktopSpeechReady', () => {
  it('hydrates speech defaults when the current provider is speech-noop', async () => {
    const loadVoicesForProvider = vi.fn().mockResolvedValue([])
    const activeSpeechProvider = ref('speech-noop')
    const activeSpeechModel = ref('')
    const activeSpeechVoiceId = ref('')

    await ensureDesktopSpeechReady({
      activeSpeechModel,
      activeSpeechProvider,
      activeSpeechVoiceId,
      loadVoicesForProvider,
    })

    expect(activeSpeechProvider.value).toBe('volcengine')
    expect(activeSpeechModel.value).toBe('v1')
    expect(activeSpeechVoiceId.value).toBe('zh_female_yuanqinvyou_moon_bigtts')
    expect(loadVoicesForProvider).toHaveBeenCalledOnce()
    expect(loadVoicesForProvider).toHaveBeenCalledWith('volcengine')
  })

  it('preserves an already configured speech runtime', async () => {
    const loadVoicesForProvider = vi.fn().mockResolvedValue([])
    const activeSpeechProvider = ref('volcengine')
    const activeSpeechModel = ref('v1')
    const activeSpeechVoiceId = ref('custom-voice')

    await ensureDesktopSpeechReady({
      activeSpeechModel,
      activeSpeechProvider,
      activeSpeechVoiceId,
      loadVoicesForProvider,
    })

    expect(activeSpeechProvider.value).toBe('volcengine')
    expect(activeSpeechModel.value).toBe('v1')
    expect(activeSpeechVoiceId.value).toBe('custom-voice')
    expect(loadVoicesForProvider).toHaveBeenCalledOnce()
    expect(loadVoicesForProvider).toHaveBeenCalledWith('volcengine')
  })
})
