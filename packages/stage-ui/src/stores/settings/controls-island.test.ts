import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useSettingsControlsIsland } from './controls-island'

describe('useSettingsControlsIsland', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('tracks immersive stage mode and resets it with the rest of the chrome settings', () => {
    const store = useSettingsControlsIsland()

    store.immersiveStageMode = true

    expect(store.immersiveStageMode).toBe(true)

    store.resetState()

    expect(store.immersiveStageMode).toBe(false)
  })
})
