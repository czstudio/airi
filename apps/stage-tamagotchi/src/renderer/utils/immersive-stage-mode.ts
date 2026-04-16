export function shouldExitImmersiveStageModeOnKey(key: string) {
  return key === 'Escape'
}

export function shouldShowImmersiveExitHandle(options: {
  immersiveStageMode: boolean
  ttsActive: boolean
}) {
  return options.immersiveStageMode && !options.ttsActive
}
