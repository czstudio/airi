type ConsoleMethodName = 'debug' | 'error' | 'info' | 'log' | 'warn'

interface ConsoleLike {
  debug: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  log: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
}

function isIgnorableConsoleError(error: unknown) {
  if (!(error instanceof Error))
    return false

  const code = (error as NodeJS.ErrnoException).code
  return code === 'EIO' || code === 'EPIPE'
}

export function installSafeRendererConsole(consoleLike: ConsoleLike = console) {
  const methods: ConsoleMethodName[] = ['debug', 'error', 'info', 'log', 'warn']

  for (const method of methods) {
    const original = consoleLike[method].bind(consoleLike)
    consoleLike[method] = (...args: unknown[]) => {
      try {
        original(...args)
      }
      catch (error) {
        if (!isIgnorableConsoleError(error))
          throw error
      }
    }
  }
}
