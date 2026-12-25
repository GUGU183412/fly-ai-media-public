import { FlyError } from '../core/errors.mjs'
import { classifyFlyApiError } from './fly-api-errors.mjs'
import { normalizeFlyApiStatus } from './fly-api-status.mjs'
import { svgMimeType, svgMaxBytes, findBanana3SvgResult } from './workbench-037/svg-result.mjs'

const mediaTypeFromMime = (mimeType) => {
  const mediaType = String(mimeType ?? '').split('/')[0]
  return ['image', 'video', 'audio'].includes(mediaType) ? mediaType : 'file'
}

const normalizeOutputMimeType = (value, url) => {
  const outputType = String(value ?? '').toLowerCase().split(';')[0].trim()
  const trailingExtension = /\.([a-z0-9]+)$/u.exec(String(url ?? '').split(/[?#]/u)[0].toLowerCase())?.[1]
  const types = {
    mp3: 'audio/mpeg', mpeg: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
    aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac', opus: 'audio/opus',
    mp4: 'video/mp4', mov: 'video/quicktime', png: 'image/png',
    gif: 'image/gif', jpeg: 'image/jpeg', jpg: 'image/jpeg', webp: 'image/webp', svg: svgMimeType, 'svg+xml': svgMimeType,
    pcm: 'audio/pcm', l16: 'audio/pcm', ogg_opus: 'audio/ogg', txt: 'text/plain',
  }
  const lookup = (name) => Object.hasOwn(types, name) ? types[name] : undefined
  if (/^(image|video|audio)\//u.test(outputType)) {
    const alias = lookup(outputType.split('/')[1])
    return alias?.split('/')[0] === outputType.split('/')[0] ? alias : outputType
  }
  return lookup(outputType) ?? lookup(trailingExtension) ?? (outputType.includes('/') ? outputType : 'application/octet-stream')
}

const normalizeAssets = (results) => {
  if (!Array.isArray(results)) return []
  const assets = []
  for (const result of results) {
    const url = result?.url || result?.downloadUrl || result?.fileUrl
    if (typeof url !== 'string' || !url) {
      if (typeof result?.text === 'string' && Buffer.byteLength(result.text) <= svgMaxBytes) {
        const inline = findBanana3SvgResult([result])?.text
        if (inline) assets.push({ mediaType: 'image', mimeType: svgMimeType, buffer: Buffer.from(inline) })
      }
      continue
    }
    const mimeType = normalizeOutputMimeType(
      result?.mimeType || result?.outputType,
      url,
    )
    assets.push({
      url,
      mimeType,
      mediaType: result?.mediaType || mediaTypeFromMime(mimeType),
      ...((typeof result?.id === 'string' || typeof result?.id === 'number') ? { resultId: String(result.id) } : {}),
    })
  }
  return assets
}

const normalizeTask = (result, fallbackTaskId) => {
  const taskId = result?.taskId ?? fallbackTaskId
  if (taskId === undefined || taskId === null || taskId === '') {
    throw new FlyError(
      'FLY_API_RESPONSE_INVALID',
      'FLY API did not return a task identifier.',
      { statusCode: 502, retryable: true },
    )
  }
  const status = normalizeFlyApiStatus(result?.status)
  const taskError = status === 'failed'
    ? classifyFlyApiError({ status: 400, result })
    : undefined
  return {
    flyApiTaskId: String(taskId),
    status,
    assets: normalizeAssets(result?.results),
    ...(taskError ? {
      error: {
        code: taskError.code,
        message: taskError.message,
        retryable: taskError.retryable,
      },
    } : {}),
  }
}

const readJson = async (response) => {
  try {
    return await response.json()
  } catch (cause) {
    throw classifyFlyApiError({ status: response.status, cause })
  }
}

export const createFlyApiClient = ({
  queryUrl,
  cancelUrl,
  fetchImpl = fetch,
  delayImpl = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  retryLimit = 2,
  retryBaseDelayMs = 250,
}) => {
  const request = async ({ url, flyApiKey, body, operation, idempotencyKey, attempts = retryLimit }) => {
    let lastError
    for (let attempt = 0; attempt <= attempts; attempt += 1) {
      if (attempt > 0) await delayImpl(retryBaseDelayMs * attempt)
      try {
        const response = await fetchImpl(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${flyApiKey}`,
            ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
          },
          body: JSON.stringify(body),
        })
        const result = await readJson(response)
        if (!response.ok || result?.errorCode || (result?.code && result.code !== 0)) {
          throw classifyFlyApiError({ status: response.status, result })
        }
        return operation(result)
      } catch (error) {
        lastError = error instanceof FlyError
          ? error
          : classifyFlyApiError({ cause: error })
        if (!lastError.retryable || attempt >= attempts) throw lastError
      }
    }
    throw lastError
  }

  return {
    async createOnce({ url, flyApiKey, body, idempotencyKey, timeoutMs = 60_000 }) {
      const controller = new AbortController()
      const unconfirmed = () => new FlyError('MUSIC_SUBMISSION_UNCONFIRMED',
        'FLY API music submission was not confirmed. Check the original task before starting a new one.', { statusCode: 502 })
      let timer
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = unconfirmed()
          reject(error)
          controller.abort(error)
        }, timeoutMs)
      })
      try {
        let response, result
        try {
          response = await Promise.race([fetchImpl(url, {
            method: 'POST', signal: controller.signal,
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${flyApiKey}`, ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
            body: JSON.stringify(body),
          }), deadline])
          result = await Promise.race([response.json(), deadline])
        } catch { throw unconfirmed() }
        if (response.status === 408 || response.status >= 500) throw unconfirmed()
        if (!response.ok || result?.errorCode || (result?.code && result.code !== 0)) {
          const error = classifyFlyApiError({ status: response.status, result })
          throw new FlyError(error.code, error.message, { statusCode: error.statusCode, retryable: false })
        }
        try { return normalizeTask(result) } catch { throw unconfirmed() }
      } finally {
        clearTimeout(timer)
        controller.abort()
      }
    },

    create({ url, flyApiKey, body, idempotencyKey, retry = true }) {
      return request({
        url,
        flyApiKey,
        body,
        idempotencyKey,
        attempts: retry ? retryLimit : 0,
        operation: (result) => normalizeTask(result),
      })
    },

    poll({ flyApiKey, flyApiTaskId }) {
      return request({
        url: queryUrl,
        flyApiKey,
        body: { taskId: String(flyApiTaskId) },
        operation: (result) => normalizeTask(result, flyApiTaskId),
      })
    },

    cancel({ flyApiKey, flyApiTaskId }) {
      return request({
        url: cancelUrl,
        flyApiKey,
        body: {
          apiKey: flyApiKey,
          taskId: String(flyApiTaskId),
        },
        operation: () => ({
          flyApiTaskId: String(flyApiTaskId),
          status: 'cancelled',
          assets: [],
        }),
      })
    },
  }
}
