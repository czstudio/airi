import type { StageNarrationChannelEvent } from '@proj-airi/stage-ui/services/speech/stage-narration-channel'

export type DirectTtsOutcome
  = | { status: 'started' }
    | { status: 'timeout' }
    | { status: 'failed', reason: string }

export interface WaitForDirectTtsStartOptions {
  subscribe: (listener: (event: StageNarrationChannelEvent) => void) => () => void
  timeoutMs?: number
}

export async function waitForDirectTtsStart(options: WaitForDirectTtsStartOptions) {
  return await new Promise<DirectTtsOutcome>((resolve) => {
    let settled = false
    const cleanupFns: Array<() => void> = []
    const timer = globalThis.setTimeout(() => finish({ status: 'timeout' }), options.timeoutMs ?? 8000)

    function cleanup() {
      globalThis.clearTimeout(timer)
      cleanupFns.splice(0).forEach(fn => fn())
    }

    function finish(result: DirectTtsOutcome) {
      if (settled)
        return
      settled = true
      cleanup()
      resolve(result)
    }

    cleanupFns.push(options.subscribe((event) => {
      if (event.type === 'playback-started' && event.ownerId === 'direct-tts')
        finish({ status: 'started' })
      if (event.type === 'playback-interrupted' && event.ownerId === 'direct-tts')
        finish({ reason: 'playback-interrupted', status: 'failed' })
      if (event.type === 'playback-failed' && event.ownerId === 'direct-tts')
        finish({ reason: event.reason, status: 'failed' })
    }))
  })
}
