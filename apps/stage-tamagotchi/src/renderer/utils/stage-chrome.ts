export function shouldShowStageChrome(options: {
  immersiveStageMode: boolean
  ttsActive: boolean
}) {
  return !options.immersiveStageMode && !options.ttsActive
}
