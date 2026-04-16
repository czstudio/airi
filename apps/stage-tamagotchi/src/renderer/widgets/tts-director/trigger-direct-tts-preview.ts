export interface TriggerDirectTtsPreviewOptions {
  beforeRequest?: () => Promise<void> | void
  onEmpty?: () => void
  onError?: (error: unknown) => void
  onSucceeded?: () => void
  onStarted?: () => void
  requestDirectTtsPreview: () => void
  text: string
}

export async function triggerDirectTtsPreview(options: TriggerDirectTtsPreviewOptions) {
  if (!options.text.trim()) {
    options.onEmpty?.()
    return false
  }

  try {
    await options.beforeRequest?.()
    options.requestDirectTtsPreview()
    options.onStarted?.()
    options.onSucceeded?.()
    return true
  }
  catch (error) {
    options.onError?.(error)
    return false
  }
}
