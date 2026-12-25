import { redactSecrets, toFlyError } from './errors.mjs'

export const successResult = ({
  taskId,
  status,
  assets = [],
  output,
  warnings = [],
} = {}) => ({
  ok: true,
  ...(taskId === undefined ? {} : { taskId }),
  ...(status === undefined ? {} : { status }),
  assets,
  ...(output === undefined ? {} : { output }),
  warnings,
})

export const failureResult = (error, secrets = []) => {
  const normalized = toFlyError(error)

  return {
    ok: false,
    error: {
      code: normalized.code,
      message: redactSecrets(normalized.message, secrets),
      retryable: normalized.retryable,
      ...(normalized.details === undefined
        ? {}
        : { details: redactSecrets(normalized.details, secrets) }),
    },
  }
}
