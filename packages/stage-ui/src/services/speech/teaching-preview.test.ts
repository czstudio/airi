import { describe, expect, it } from 'vitest'

import { buildDirectTtsScenePreviewRequest, buildDirectTtsSegments, buildScenePreviewSegments } from './teaching-preview'

describe('teaching preview helpers', () => {
  it('maps a direct tts request into a scene preview request', () => {
    expect(buildDirectTtsScenePreviewRequest({
      text: '你好，欢迎来到 AIRI。',
      emotion: 'happy',
      intensity: 0.88,
      muted: false,
      id: 'direct-tts-1',
      requestedAt: 42,
    })).toMatchObject({
      text: '你好，欢迎来到 AIRI。',
      emotion: 'happy',
      intensity: 0.88,
      muted: false,
      id: 'direct-tts-1',
      requestedAt: 42,
      prompt: '',
    })
  })

  it('builds direct tts segments as one continuous utterance', () => {
    const segments = buildDirectTtsSegments(buildDirectTtsScenePreviewRequest({
      text: '请开始朗读这一段。\n然后换一个更可爱的语气。',
      emotion: 'curious',
      intensity: 0.82,
      muted: false,
    }))

    expect(segments).toMatchObject([
      { type: 'special' },
      { type: 'literal', value: '请开始朗读这一段。\n然后换一个更可爱的语气。' },
      { type: 'flush' },
    ])
  })

  it('keeps teaching preview segmented line by line', () => {
    const segments = buildScenePreviewSegments({
      text: '第一句。\n第二句。',
      emotion: 'curious',
      intensity: 0.82,
      muted: true,
    })

    expect(segments).toMatchObject([
      { type: 'special' },
      { type: 'literal', value: '第一句。' },
      { type: 'flush' },
      { type: 'literal', value: '第二句。' },
      { type: 'flush' },
    ])
  })
})
