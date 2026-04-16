import { describe, expect, it, vi } from 'vitest'

import { applyDesktopRuntimeSwitches } from './runtime-switches'

describe('applyDesktopRuntimeSwitches', () => {
  it('always enables autoplay without requiring a direct user gesture', () => {
    const appendSwitch = vi.fn()

    applyDesktopRuntimeSwitches({
      appLike: {
        commandLine: {
          appendSwitch,
        },
      },
      isLinux: false,
      env: {},
    })

    expect(appendSwitch).toHaveBeenCalledWith('autoplay-policy', 'no-user-gesture-required')
  })

  it('keeps Linux WebGPU switches in place', () => {
    const appendSwitch = vi.fn()

    applyDesktopRuntimeSwitches({
      appLike: {
        commandLine: {
          appendSwitch,
        },
      },
      isLinux: true,
      env: {
        XDG_SESSION_TYPE: 'wayland',
      },
    })

    expect(appendSwitch).toHaveBeenCalledWith('enable-features', 'SharedArrayBuffer')
    expect(appendSwitch).toHaveBeenCalledWith('enable-unsafe-webgpu')
    expect(appendSwitch).toHaveBeenCalledWith('enable-features', 'Vulkan')
    expect(appendSwitch).toHaveBeenCalledWith('enable-features', 'GlobalShortcutsPortal')
    expect(appendSwitch).toHaveBeenCalledWith('enable-features', 'UseOzonePlatform')
    expect(appendSwitch).toHaveBeenCalledWith('enable-features', 'WaylandWindowDecorations')
  })
})
