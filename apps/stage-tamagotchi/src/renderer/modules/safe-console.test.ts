import { describe, expect, it, vi } from 'vitest'

import { installSafeRendererConsole } from './safe-console'

describe('installSafeRendererConsole', () => {
  it('swallows renderer console EIO writes', () => {
    const consoleLike = {
      debug: vi.fn<(...args: unknown[]) => void>(),
      error: vi.fn<(...args: unknown[]) => void>(() => {
        const error = new Error('renderer pipe closed') as NodeJS.ErrnoException
        error.code = 'EIO'
        throw error
      }),
      info: vi.fn<(...args: unknown[]) => void>(),
      log: vi.fn<(...args: unknown[]) => void>(),
      warn: vi.fn<(...args: unknown[]) => void>(),
    }

    installSafeRendererConsole(consoleLike)

    expect(() => consoleLike.error('hello')).not.toThrow()
  })
})
