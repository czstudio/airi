import { describe, expect, it } from 'vitest'

import {
  extractActEmotion,
  resolveVolcengineNarrationConfig,
} from './volcengine-narration'

describe('resolveVolcengineNarrationConfig', () => {
  it('maps AIRI ACT tokens into Volcengine emotion overrides and ssml defaults', () => {
    const config = resolveVolcengineNarrationConfig({
      providerConfig: {
        app: { appId: '7443825793' },
        audio: { encoding: 'wav' },
      },
      special: '<|ACT:{"emotion":{"name":"curious","intensity":0.78}}|>',
      useSsml: true,
    })

    expect(config).toEqual({
      app: { appId: '7443825793' },
      audio: {
        encoding: 'wav',
        enableEmotion: true,
        emotion: 'happy',
        emotionScale: 4,
        explicitLanguage: 'zh',
        loudnessRatio: 1.04,
        speedRatio: 0.97,
      },
      request: {
        textType: 'ssml',
      },
    })
  })

  it('preserves explicit provider tuning while still overriding the per-segment emotion', () => {
    const config = resolveVolcengineNarrationConfig({
      providerConfig: {
        audio: {
          speedRatio: 1.08,
          loudnessRatio: 0.91,
          explicitLanguage: 'crosslingual',
        },
        request: {
          textType: 'plain',
        },
      },
      special: '<|ACT:{"emotion":"surprised","intensity":1}|>',
      useSsml: true,
    })

    expect(config).toEqual({
      audio: {
        speedRatio: 1.08,
        loudnessRatio: 0.91,
        explicitLanguage: 'crosslingual',
        enableEmotion: true,
        emotion: 'surprised',
        emotionScale: 5,
      },
      request: {
        textType: 'plain',
      },
    })
  })

  it('falls back to narration defaults when there is no ACT token', () => {
    const config = resolveVolcengineNarrationConfig({
      providerConfig: undefined,
      playbackRate: 1,
      special: null,
      useSsml: false,
    })

    expect(config).toEqual({
      audio: {
        explicitLanguage: 'zh',
        loudnessRatio: 1,
        speedRatio: 0.96,
      },
    })
  })

  it('applies the user playback rate on top of the resolved narration speed', () => {
    const config = resolveVolcengineNarrationConfig({
      providerConfig: {
        audio: {
          speedRatio: 1.08,
        },
      },
      playbackRate: 1.25,
      special: '<|ACT:{"emotion":{"name":"happy","intensity":0.72}}|>',
      useSsml: false,
    })

    expect(config).toEqual({
      audio: {
        enableEmotion: true,
        emotion: 'happy',
        emotionScale: 4,
        explicitLanguage: 'zh',
        loudnessRatio: 1.06,
        speedRatio: 1.35,
      },
    })
  })
})

describe('extractActEmotion', () => {
  it('parses both string and object emotion payloads', () => {
    expect(extractActEmotion('<|ACT:{"emotion":"happy","intensity":0.62}|>')).toEqual({
      name: 'happy',
      intensity: 0.62,
    })

    expect(extractActEmotion('<|ACT:{"emotion":{"name":"think","intensity":0.68}}|>')).toEqual({
      name: 'think',
      intensity: 0.68,
    })
  })
})
