import { describe, expect, it, vi } from 'vitest'

import { triggerDirectTtsPreview } from './trigger-direct-tts-preview'

describe('triggerDirectTtsPreview', () => {
  it('rejects empty text without creating a direct TTS request', async () => {
    const requestDirectTtsPreview = vi.fn()
    const onEmpty = vi.fn()
    const onStarted = vi.fn()

    const handled = await triggerDirectTtsPreview({
      text: '  \n  ',
      requestDirectTtsPreview,
      onEmpty,
      onStarted,
    })

    expect(handled).toBe(false)
    expect(onEmpty).toHaveBeenCalledOnce()
    expect(onStarted).not.toHaveBeenCalled()
    expect(requestDirectTtsPreview).not.toHaveBeenCalled()
  })

  it('creates a direct TTS request when the text is not empty', async () => {
    const requestDirectTtsPreview = vi.fn()
    const onEmpty = vi.fn()
    const onStarted = vi.fn()

    const handled = await triggerDirectTtsPreview({
      text: '给我讲一段可爱的中文旁白。',
      requestDirectTtsPreview,
      onEmpty,
      onStarted,
    })

    expect(handled).toBe(true)
    expect(onEmpty).not.toHaveBeenCalled()
    expect(onStarted).toHaveBeenCalledOnce()
    expect(requestDirectTtsPreview).toHaveBeenCalledOnce()
  })

  it('waits for speech preflight before creating the direct TTS request', async () => {
    const lifecycle: string[] = []

    const handled = await triggerDirectTtsPreview({
      text: '先把发声上下文准备好。',
      beforeRequest: async () => {
        lifecycle.push('before')
      },
      requestDirectTtsPreview: () => {
        lifecycle.push('request')
      },
      onStarted: () => {
        lifecycle.push('started')
      },
    })

    expect(handled).toBe(true)
    expect(lifecycle).toEqual(['before', 'request', 'started'])
  })

  it('runs the success callback after the direct TTS request is accepted', async () => {
    const lifecycle: string[] = []

    const handled = await triggerDirectTtsPreview({
      text: '开始后默认关掉这个窗口。',
      requestDirectTtsPreview: () => {
        lifecycle.push('request')
      },
      onStarted: () => {
        lifecycle.push('started')
      },
      onSucceeded: () => {
        lifecycle.push('close')
      },
    })

    expect(handled).toBe(true)
    expect(lifecycle).toEqual(['request', 'started', 'close'])
  })
})
