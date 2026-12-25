import { FlyError } from '../core/errors.mjs'

const messageFrom = (result) => [
  result?.message,
  result?.msg,
  result?.errorMessage,
  ...(Array.isArray(result?.errorMessages) ? result.errorMessages : []),
]
  .filter((value) => typeof value === 'string' && value.trim())
  .join('; ')

export const classifyFlyApiError = ({ status, result, cause } = {}) => {
  const remoteMessage = messageFrom(result)
  const normalized = remoteMessage.toLowerCase()

  if (
    status === 401 ||
    status === 403 ||
    /invalid.*(?:key|token)|(?:api.?key|token).*invalid|unauthor|api.?key.*user.*not.*found/iu.test(remoteMessage)
  ) {
    return new FlyError('FLY_API_AUTH_FAILED', 'FLY API Key is invalid.', {
      statusCode: 401,
      cause,
    })
  }
  if (
    status === 402 ||
    /insufficient|balance|credit|quota.*exceed/iu.test(remoteMessage)
  ) {
    return new FlyError(
      'FLY_API_BALANCE_REQUIRED',
      'FLY API balance is insufficient.',
      { statusCode: 402, cause },
    )
  }
  if (status === 429) {
    return new FlyError(
      'FLY_API_RATE_LIMITED',
      'FLY API is rate limited. Try again later.',
      { statusCode: 429, retryable: true, cause },
    )
  }
  if (/source.*(?:file|image|video|audio).*(?:missing|not exist|invalid|expired)/iu.test(normalized)) {
    return new FlyError(
      'FLY_API_SOURCE_INVALID',
      'A FLY API reference is missing or expired.',
      { statusCode: 400, cause },
    )
  }
  if (!status || status === 408 || status >= 500) {
    return new FlyError(
      'FLY_API_UNAVAILABLE',
      'FLY API is temporarily unavailable.',
      { statusCode: 502, retryable: true, cause },
    )
  }
  return new FlyError(
    'FLY_API_REQUEST_FAILED',
    'FLY API rejected the request.',
    { statusCode: status >= 400 && status < 500 ? status : 400, cause },
  )
}
