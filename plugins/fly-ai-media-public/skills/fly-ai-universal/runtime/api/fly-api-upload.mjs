import { readFile } from 'node:fs/promises'
import { FlyError } from '../core/errors.mjs'

const readJson = async (response) => {
  try {
    return await response.json()
  } catch {
    return null
  }
}

const uploadError = (response) => {
  const retryable = response.status >= 500 || response.status === 408 || response.status === 429
  const publicMessage = retryable
    ? 'FLY API reference upload is temporarily unavailable.'
    : 'FLY API rejected the reference upload.'
  return new FlyError('FLY_API_UPLOAD_FAILED', publicMessage, {
    retryable,
    statusCode: retryable ? 502 : 400,
    details: { status: response.status },
  })
}

export const createFlyApiUploader = ({
  uploadUrl,
  fetchImpl = fetch,
  delayImpl = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  retryLimit = 2,
  retryBaseDelayMs = 250,
}) => ({
  async upload(flyApiKey, references = []) {
    const uploaded = []

    for (const reference of references) {
      const buffer = Buffer.isBuffer(reference.buffer)
        ? reference.buffer
        : await readFile(reference.path)
      let completed
      let lastError

      for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
        if (attempt > 0) await delayImpl(retryBaseDelayMs * attempt)
        try {
          const formData = new FormData()
          formData.append(
            'file',
            new Blob([buffer], { type: reference.mimeType }),
            reference.name || 'reference',
          )
          const response = await fetchImpl(uploadUrl, {
            method: 'POST',
            headers: { Authorization: `Bearer ${flyApiKey}` },
            body: formData,
          })
          const result = await readJson(response)
          const downloadUrl = result?.data?.download_url
          if (!response.ok || result?.code !== 0 || typeof downloadUrl !== 'string') {
            throw uploadError(response)
          }
          completed = {
            url: downloadUrl,
            mediaType: reference.mediaType,
            mimeType: reference.mimeType,
          }
          break
        } catch (error) {
          lastError = error instanceof FlyError
            ? error
            : new FlyError(
              'FLY_API_UPLOAD_FAILED',
              'FLY API reference upload is temporarily unavailable.',
              { retryable: true, statusCode: 502, cause: error },
            )
          if (!lastError.retryable || attempt >= retryLimit) throw lastError
        }
      }

      if (!completed) throw lastError
      uploaded.push(completed)
    }

    return uploaded
  },
})
