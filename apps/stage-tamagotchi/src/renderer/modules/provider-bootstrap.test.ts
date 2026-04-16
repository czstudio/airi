import { describe, expect, it } from 'vitest'

import { configureDefaultProviders } from './provider-bootstrap'

function createMemoryStorage(initialState: Record<string, string> = {}) {
  const values = new Map(Object.entries(initialState))

  return {
    getItem(key: string) {
      return values.get(key) ?? null
    },
    setItem(key: string, value: string) {
      values.set(key, value)
    },
  }
}

describe('configureDefaultProviders', () => {
  it('seeds configured chat defaults for consciousness and vision', () => {
    const storage = createMemoryStorage()

    configureDefaultProviders(storage, {
      VITE_DEFAULT_CHAT_API_KEY: 'demo-key',
      VITE_DEFAULT_CHAT_BASE_URL: 'https://api.minimaxi.com/anthropic',
      VITE_DEFAULT_CHAT_MODEL: 'MiniMax-M2.7',
      VITE_DEFAULT_CHAT_PROVIDER: 'anthropic',
    })

    const credentials = JSON.parse(storage.getItem('settings/credentials/providers') || '{}')
    const addedProviders = JSON.parse(storage.getItem('settings/providers/added') || '{}')

    expect(credentials.anthropic).toMatchObject({
      apiKey: 'demo-key',
      baseUrl: 'https://api.minimaxi.com/anthropic/',
    })
    expect(addedProviders.anthropic).toBe(true)
    expect(storage.getItem('settings/consciousness/active-provider')).toBe('anthropic')
    expect(storage.getItem('settings/consciousness/active-model')).toBe('MiniMax-M2.7')
    expect(storage.getItem('settings/vision/active-provider')).toBe('anthropic')
    expect(storage.getItem('settings/vision/active-model')).toBe('MiniMax-M2.7')
  })

  it('seeds volcengine speech defaults', () => {
    const storage = createMemoryStorage()

    configureDefaultProviders(storage, {
      VITE_VOLCENGINE_ACCESS_TOKEN: 'token-demo',
      VITE_VOLCENGINE_APP_ID: '7443825793',
    })

    const credentials = JSON.parse(storage.getItem('settings/credentials/providers') || '{}')
    const addedProviders = JSON.parse(storage.getItem('settings/providers/added') || '{}')

    expect(credentials.volcengine).toMatchObject({
      apiKey: 'token-demo',
      baseUrl: 'https://unspeech.hyp3r.link/v1/',
      app: {
        appId: '7443825793',
      },
      user: {
        uid: 'airi-stage-tamagotchi',
      },
    })
    expect(addedProviders.volcengine).toBe(true)
    expect(storage.getItem('settings/speech/active-provider')).toBe('volcengine')
    expect(storage.getItem('settings/speech/active-model')).toBe('v1')
    expect(storage.getItem('settings/speech/voice')).toBe('zh_female_yuanqinvyou_moon_bigtts')
  })

  it('restores speech defaults when persisted speech state is stuck on speech-noop', () => {
    const storage = createMemoryStorage({
      'airi/provider-bootstrap/volcengine-defaults': JSON.stringify({
        appId: '7443825793',
        baseUrl: 'https://unspeech.hyp3r.link/v1/',
        model: 'v1',
        voiceId: 'zh_female_yuanqinvyou_moon_bigtts',
      }),
      'settings/speech/active-model': '',
      'settings/speech/active-provider': 'speech-noop',
      'settings/speech/voice': '',
    })

    configureDefaultProviders(storage, {
      VITE_VOLCENGINE_ACCESS_TOKEN: 'token-demo',
      VITE_VOLCENGINE_APP_ID: '7443825793',
    })

    expect(storage.getItem('settings/speech/active-provider')).toBe('volcengine')
    expect(storage.getItem('settings/speech/active-model')).toBe('v1')
    expect(storage.getItem('settings/speech/voice')).toBe('zh_female_yuanqinvyou_moon_bigtts')
  })
})
