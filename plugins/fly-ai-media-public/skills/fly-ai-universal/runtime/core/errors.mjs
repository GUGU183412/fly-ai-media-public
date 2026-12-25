const sensitiveKeyPattern = /authorization|api.?key|token|secret|password/iu

export class FlyError extends Error {
  constructor(code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined)
    this.name = 'FlyError'
    this.code = code
    this.retryable = Boolean(options.retryable)
    this.statusCode = Number(options.statusCode || 500)
    this.details = options.details
  }
}

export const toFlyError = (error) => {
  if (error instanceof FlyError) return error

  return new FlyError(
    'INTERNAL_ERROR',
    error instanceof Error && error.message ? error.message : 'An unexpected error occurred.',
    { cause: error },
  )
}

export const redactSecrets = (value, secrets = []) => {
  const secretValues = secrets.filter((secret) => typeof secret === 'string' && secret.length > 0)

  const visit = (current, key = '') => {
    if (sensitiveKeyPattern.test(key)) return '[REDACTED]'

    if (typeof current === 'string') {
      return secretValues.reduce(
        (redacted, secret) => redacted.replaceAll(secret, '[REDACTED]'),
        current,
      )
    }

    if (Array.isArray(current)) {
      return current.map((item) => visit(item))
    }

    if (current && typeof current === 'object') {
      return Object.fromEntries(
        Object.entries(current).map(([entryKey, entryValue]) => [
          entryKey,
          visit(entryValue, entryKey),
        ]),
      )
    }

    return current
  }

  return visit(value)
}
