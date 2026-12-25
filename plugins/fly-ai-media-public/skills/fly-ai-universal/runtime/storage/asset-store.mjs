import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { FlyError } from '../core/errors.mjs'
import { writeVersionedJson } from './json-store.mjs'
import { sanitizeSvgResult, svgMimeType, svgMaxBytes } from '../api/workbench-037/svg-result.mjs'

const extensionByMimeType = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  [svgMimeType]: '.svg',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/aac': '.aac',
  'audio/ogg': '.ogg',
  'audio/flac': '.flac',
  'audio/opus': '.opus',
  'audio/webm': '.webm',
  'audio/pcm': '.pcm',
}

const parseDataUrl = (dataUrl) => {
  const match = /^data:([^;,]+);base64,(.+)$/u.exec(dataUrl)
  if (!match) {
    throw new FlyError('ASSET_SOURCE_INVALID', 'FLY API returned an invalid data URL.')
  }
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  }
}

const resolveAssetBytes = async (source, fetchImpl, maximum, timeoutMs) => {
  if (Buffer.isBuffer(source.buffer)) {
    return { buffer: source.buffer, mimeType: source.mimeType }
  }
  if (typeof source.dataUrl === 'string') {
    return parseDataUrl(source.dataUrl)
  }
  if (typeof source.url === 'string') {
    const controller = new AbortController()
    let timer, reader
    const retryableDownload = () => new FlyError('ASSET_DOWNLOAD_FAILED', 'FLY API asset download did not complete.', { retryable: true, statusCode: 502 })
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = retryableDownload()
        reject(error)
        controller.abort(error)
        void reader?.cancel().catch(() => {})
      }, timeoutMs)
    })
    try {
      const response = await Promise.race([fetchImpl(source.url, { signal: controller.signal }), deadline])
      if (!response.ok || !response.body) throw retryableDownload()
      const tooLarge = () => new FlyError('ASSET_TOO_LARGE', `FLY API asset exceeds the ${maximum} byte limit.`)
      if (Number(response.headers.get('content-length')) > maximum) throw tooLarge()
      reader = response.body.getReader()
      const chunks = []
      let size = 0
      while (true) {
        const { done, value } = await Promise.race([reader.read(), deadline])
        if (done) break
        size += value.byteLength
        if (size > maximum) throw tooLarge()
        chunks.push(Buffer.from(value))
      }
      if (!size) throw retryableDownload()
      return {
        buffer: Buffer.concat(chunks, size),
        mimeType: (source.mimeType || response.headers.get('content-type') || '').split(';')[0].trim(),
      }
    } catch (error) {
      throw error instanceof FlyError ? error : retryableDownload()
    } finally {
      clearTimeout(timer)
      controller.abort()
      if (reader) void reader.cancel().catch(() => {})
    }
  }
  throw new FlyError('ASSET_SOURCE_INVALID', 'FLY API returned an unsupported asset source.')
}

const writeBinaryAtomically = async (filePath, buffer) => {
  await mkdir(path.dirname(filePath), { recursive: true })
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporaryPath, buffer)
    await rename(temporaryPath, filePath)
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined)
    throw error
  }
}

export const createAssetStore = ({
  generatedAssetsDir,
  historyDir,
  maxAssetBytes = 100 * 1024 * 1024,
  downloadTimeoutMs = 60_000,
  fetchImpl = fetch,
}) => ({
  async persist(taskId, sources = [], { previous = {}, onAsset } = {}) {
    const assets = []

    for (const [index, source] of sources.entries()) {
      // Cache by stable remote track identity (or URL without rotating query/fragment), never by a signed URL on disk.
      const key = onAsset ? createHash('sha256').update(`${source.resultId ?? source.url?.split(/[?#]/u)[0] ?? index}`).digest('hex') : undefined
      const saved = previous[key]
      if (saved && saved.taskId === taskId && path.dirname(saved.path) === path.join(generatedAssetsDir, taskId)) {
        const existing = await stat(saved.path).catch(() => null)
        if (existing?.isFile() && existing.size === saved.size && existing.size <= maxAssetBytes &&
            createHash('sha256').update(await readFile(saved.path)).digest('hex') === saved.sha256) {
          assets.push(saved)
          continue
        }
      }
      const limit = source.mimeType === svgMimeType ? Math.min(maxAssetBytes, svgMaxBytes) : maxAssetBytes
      let { buffer, mimeType } = await resolveAssetBytes(source, fetchImpl, limit, downloadTimeoutMs)
      if (mimeType === svgMimeType) {
        try { buffer = sanitizeSvgResult(buffer) } catch { throw new FlyError('INVALID_SVG_RESULT', 'FLY API did not return a valid SVG file.') }
      }
      if (buffer.byteLength > maxAssetBytes) {
        throw new FlyError(
          'ASSET_TOO_LARGE',
          `FLY API asset exceeds the ${maxAssetBytes} byte limit.`,
        )
      }

      const sha256 = createHash('sha256').update(buffer).digest('hex')
      const assetId = `asset-${index + 1}-${sha256.slice(0, 12)}`
      const extension = extensionByMimeType[mimeType] ?? '.bin'
      const filePath = path.join(generatedAssetsDir, taskId, `${assetId}${extension}`)
      await writeBinaryAtomically(filePath, buffer)

      const asset = {
        id: assetId,
        taskId,
        api: 'FLY API',
        mediaType: source.mediaType || mimeType.split('/')[0] || 'file',
        mimeType,
        path: filePath,
        size: buffer.byteLength,
        sha256,
        createdAt: new Date().toISOString(),
      }
      await writeVersionedJson(path.join(historyDir, `${assetId}.json`), asset, {
        schemaVersion: 1,
      })
      assets.push(asset)
      if (onAsset) await onAsset(key, asset)
    }

    return assets
  },
})
