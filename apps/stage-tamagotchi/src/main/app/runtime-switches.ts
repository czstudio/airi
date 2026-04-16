export interface ApplyDesktopRuntimeSwitchesOptions {
  appLike: {
    commandLine: {
      appendSwitch: (name: string, value?: string) => void
    }
  }
  env: Record<string, string | undefined>
  isLinux: boolean
}

export function applyDesktopRuntimeSwitches(options: ApplyDesktopRuntimeSwitchesOptions) {
  options.appLike.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

  if (!options.isLinux)
    return

  options.appLike.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer')
  options.appLike.commandLine.appendSwitch('enable-unsafe-webgpu')
  options.appLike.commandLine.appendSwitch('enable-features', 'Vulkan')

  if (options.env.XDG_SESSION_TYPE === 'wayland') {
    options.appLike.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal')
    options.appLike.commandLine.appendSwitch('enable-features', 'UseOzonePlatform')
    options.appLike.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations')
  }
}
