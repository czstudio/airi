import type { StageNarrationChannelEvent } from '@proj-airi/stage-ui/services/speech/stage-narration-channel'

import { describe, expect, it } from 'vitest'

import { waitForDirectTtsStart } from './wait-for-direct-tts-start'

describe('waitForDirectTtsStart', () => {
  it('resolves when direct tts playback starts', async () => {
    const listeners: Array<(event: StageNarrationChannelEvent) => void> = []

    const started = waitForDirectTtsStart({
      subscribe: (listener) => {
        listeners.push(listener)
        return () => {}
      },
      timeoutMs: 20,
    })

    listeners[0]?.({ type: 'playback-started', ownerId: 'direct-tts' })

    await expect(started).resolves.toEqual({ status: 'started' })
  })

  it('resolves false when direct tts playback is interrupted', async () => {
    await expect(waitForDirectTtsStart({
      subscribe: (listener) => {
        globalThis.setTimeout(() => {
          listener({ type: 'playback-interrupted', ownerId: 'direct-tts' })
        }, 0)
        return () => {}
      },
      timeoutMs: 20,
    })).resolves.toEqual({ reason: 'playback-interrupted', status: 'failed' })
  })

  it('returns the explicit playback failure reason from the stage', async () => {
    await expect(waitForDirectTtsStart({
      subscribe: (listener) => {
        globalThis.setTimeout(() => {
          listener({ type: 'playback-failed', ownerId: 'direct-tts', reason: 'Speech provider returned no audio.' })
        }, 0)
        return () => {}
      },
      timeoutMs: 20,
    })).resolves.toEqual({ reason: 'Speech provider returned no audio.', status: 'failed' })
  })

  it('returns timeout when the stage never replies', async () => {
    await expect(waitForDirectTtsStart({
      subscribe: () => () => {},
      timeoutMs: 5,
    })).resolves.toEqual({ status: 'timeout' })
  })
})
