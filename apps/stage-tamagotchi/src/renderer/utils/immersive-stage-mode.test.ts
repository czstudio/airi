import { describe, expect, it } from 'vitest'

import { shouldExitImmersiveStageModeOnKey, shouldShowImmersiveExitHandle } from './immersive-stage-mode'

describe('shouldExitImmersiveStageModeOnKey', () => {
  it('returns true for Escape', () => {
    expect(shouldExitImmersiveStageModeOnKey('Escape')).toBe(true)
  })

  it('returns false for unrelated keys', () => {
    expect(shouldExitImmersiveStageModeOnKey('Enter')).toBe(false)
  })

  it('shows the immersive exit handle only while immersive mode is enabled and tts is idle', () => {
    expect(shouldShowImmersiveExitHandle({
      immersiveStageMode: true,
      ttsActive: false,
    })).toBe(true)

    expect(shouldShowImmersiveExitHandle({
      immersiveStageMode: true,
      ttsActive: true,
    })).toBe(false)

    expect(shouldShowImmersiveExitHandle({
      immersiveStageMode: false,
      ttsActive: false,
    })).toBe(false)
  })
})
