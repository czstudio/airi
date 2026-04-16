import { afterEach, describe, expect, it, vi } from 'vitest'

import { createSafeConsole, installSafeConsoleOutput } from './safe-console'

describe('safe-console', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('swallows EIO console write failures', () => {
    const consoleLike = {
      debug: vi.fn(),
      error: vi.fn(() => {
        const error = new Error('broken pipe') as NodeJS.ErrnoException
        error.code = 'EIO'
        throw error
      }),
      info: vi.fn(),
      log: vi.fn(),
      warn: vi.fn(),
    }

    const safeConsole = createSafeConsole(consoleLike)

    expect(() => safeConsole.error('hello')).not.toThrow()
  })

  it('rethrows non-ignorable console failures', () => {
    const consoleLike = {
      debug: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      log: vi.fn(() => {
        throw new Error('unexpected')
      }),
      warn: vi.fn(),
    }

    const safeConsole = createSafeConsole(consoleLike)

    expect(() => safeConsole.log('hello')).toThrow('unexpected')
  })

  it('installs stdout and stderr guards', () => {
    const stdoutOn = vi.spyOn(process.stdout, 'on')
    const stderrOn = vi.spyOn(process.stderr, 'on')

    installSafeConsoleOutput({
      debug: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      log: vi.fn(),
      warn: vi.fn(),
    })

    expect(stdoutOn).toHaveBeenCalledWith('error', expect.any(Function))
    expect(stderrOn).toHaveBeenCalledWith('error', expect.any(Function))
  })
})
