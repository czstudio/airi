import { describe, expect, it, vi } from 'vitest'

import { createSpeechPipelineRuntime } from './pipeline-runtime'

describe('createSpeechPipelineRuntime', () => {
  it('relays host playback lifecycle events to runtime listeners', async () => {
    const startListeners: Array<(event: any) => void> = []
    const endListeners: Array<(event: any) => void> = []
    const interruptListeners: Array<(event: any) => void> = []

    const runtime = createSpeechPipelineRuntime()
    const onPlaybackStart = vi.fn()
    const onPlaybackEnd = vi.fn()
    const onPlaybackInterrupt = vi.fn()

    runtime.onPlaybackStart(onPlaybackStart)
    runtime.onPlaybackEnd(onPlaybackEnd)
    runtime.onPlaybackInterrupt(onPlaybackInterrupt)

    await runtime.registerHost({
      openIntent: vi.fn(),
      on(event: string, listener: (payload: any) => void) {
        if (event === 'onPlaybackStart')
          startListeners.push(listener)
        if (event === 'onPlaybackEnd')
          endListeners.push(listener)
        if (event === 'onPlaybackInterrupt')
          interruptListeners.push(listener)
        return () => {}
      },
    } as any)

    const playbackStartEvent = {
      item: {
        id: 'playback-1',
        intentId: 'intent-1',
        streamId: 'stream-1',
        segmentId: 'segment-1',
        text: 'hello',
        special: null,
        audio: null,
        priority: 0,
        createdAt: 1,
      },
      startedAt: 2,
    }
    const playbackEndEvent = {
      ...playbackStartEvent,
      endedAt: 3,
    }
    const playbackInterruptEvent = {
      ...playbackStartEvent,
      reason: 'replace',
      interruptedAt: 4,
    }

    startListeners[0]?.(playbackStartEvent)
    endListeners[0]?.(playbackEndEvent)
    interruptListeners[0]?.(playbackInterruptEvent)

    expect(onPlaybackStart).toHaveBeenCalledWith(playbackStartEvent)
    expect(onPlaybackEnd).toHaveBeenCalledWith(playbackEndEvent)
    expect(onPlaybackInterrupt).toHaveBeenCalledWith(playbackInterruptEvent)
  })
})
