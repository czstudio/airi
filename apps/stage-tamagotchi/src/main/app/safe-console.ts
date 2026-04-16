import process from 'node:process'

type ConsoleMethodName = 'debug' | 'error' | 'info' | 'log' | 'warn'

interface ConsoleLike {
  debug: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  log: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
}

function isIgnorableStreamWriteError(error: unknown) {
  if (!(error instanceof Error))
    return false

  const code = (error as NodeJS.ErrnoException).code
  return code === 'EIO' || code === 'EPIPE'
}

export function createSafeConsole(consoleLike: ConsoleLike): ConsoleLike {
  const wrapped = { ...consoleLike }
  const methods: ConsoleMethodName[] = ['debug', 'error', 'info', 'log', 'warn']

  for (const method of methods) {
    const original = consoleLike[method].bind(consoleLike)
    wrapped[method] = (...args: unknown[]) => {
      try {
        original(...args)
      }
      catch (error) {
        if (!isIgnorableStreamWriteError(error))
          throw error
      }
    }
  }

  return wrapped
}

export function installSafeConsoleOutput(consoleLike: ConsoleLike = console) {
  const safeConsole = createSafeConsole(consoleLike)
  const methods: ConsoleMethodName[] = ['debug', 'error', 'info', 'log', 'warn']

  for (const method of methods)
    consoleLike[method] = safeConsole[method]

  const streamErrorHandler = (error: unknown) => {
    if (!isIgnorableStreamWriteError(error))
      throw error
  }

  process.stdout?.on?.('error', streamErrorHandler)
  process.stderr?.on?.('error', streamErrorHandler)
}
