import { describe, expect, it } from 'vitest'

import { shouldShowStageChrome } from './stage-chrome'

describe('shouldShowStageChrome', () => {
  it('hides stage chrome while tts is active', () => {
    expect(shouldShowStageChrome({
      immersiveStageMode: false,
      ttsActive: true,
    })).toBe(false)
  })

  it('hides stage chrome in immersive mode even when tts is idle', () => {
    expect(shouldShowStageChrome({
      immersiveStageMode: true,
      ttsActive: false,
    })).toBe(false)
  })

  it('shows stage chrome only when immersive mode is off and tts is idle', () => {
    expect(shouldShowStageChrome({
      immersiveStageMode: false,
      ttsActive: false,
    })).toBe(true)
  })
})
