import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { FlyError } from '../core/errors.mjs'

const mimeTypeByExtension = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.tiff', 'image/tiff'],
  ['.tif', 'image/tiff'],
  ['.heic', 'image/heic'],
  ['.heif', 'image/heif'],
  ['.bmp', 'image/bmp'],
  ['.mp4', 'video/mp4'],
  ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm'],
  ['.m4v', 'video/x-m4v'],
  ['.mp3', 'audio/mpeg'],
  ['.wav', 'audio/wav'],
  ['.m4a', 'audio/mp4'],
  ['.aac', 'audio/aac'],
  ['.ogg', 'audio/ogg'],
  ['.flac', 'audio/flac'],
])

const extensionByMimeType = new Map(
  [...mimeTypeByExtension.entries()].map(([extension, mimeType]) => [mimeType, extension]),
)

const safeSegment = (value, fallback) => {
  const normalized = String(value ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^[.-]+|[.-]+$/gu, '')
  return normalized || fallback
}

const parseDataUrl = (dataUrl) => {
  const match = /^data:([^;,]+);base64,([a-z0-9+/=\s]+)$/iu.exec(dataUrl ?? '')
  if (!match) {
    throw new FlyError('REFERENCE_SOURCE_INVALID', 'Reference data URL is invalid.', {
      statusCode: 400,
    })
  }
  return {
    mimeType: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], 'base64'),
  }
}

const writeAtomically = async (filePath, buffer) => {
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

const assertMediaType = (declaredMediaType, mimeType) => {
  if (
    !['image', 'video', 'audio'].includes(declaredMediaType) ||
    !mimeType.startsWith(`${declaredMediaType}/`)
  ) {
    throw new FlyError(
      'REFERENCE_MEDIA_INVALID',
      'Reference media type does not match its file content type.',
      { statusCode: 400 },
    )
  }
}

export const createReferenceStore = ({
  referenceAssetsDir,
  maxReferenceBytes = 250 * 1024 * 1024,
}) => ({
  async persist(taskId, sources = []) {
    const persisted = []

    for (const [index, source] of sources.entries()) {
      let buffer
      let mimeType
      let sourceName

      if (Buffer.isBuffer(source?.buffer)) {
        buffer = source.buffer
        mimeType = String(source.mimeType || '')
        sourceName = source.name || `reference-${index + 1}${extensionByMimeType.get(mimeType) || ''}`
      } else if (source?.path !== undefined) {
        if (typeof source.path !== 'string' || !path.isAbsolute(source.path)) {
          throw new FlyError(
            'REFERENCE_PATH_INVALID',
            'Reference path must be absolute.',
            { statusCode: 400 },
          )
        }
        const sourceStats = await stat(source.path).catch(() => null)
        if (!sourceStats?.isFile()) {
          throw new FlyError('REFERENCE_NOT_FOUND', 'Reference file was not found.', {
            statusCode: 404,
          })
        }
        if (sourceStats.size > maxReferenceBytes) {
          throw new FlyError('REFERENCE_TOO_LARGE', 'Reference file exceeds the size limit.', {
            statusCode: 413,
          })
        }
        sourceName = source.name || path.basename(source.path)
        mimeType = mimeTypeByExtension.get(path.extname(sourceName).toLowerCase()) || ''
        buffer = await readFile(source.path)
      } else if (source?.dataUrl !== undefined) {
        const parsed = parseDataUrl(source.dataUrl)
        buffer = parsed.buffer
        mimeType = parsed.mimeType
        sourceName = source.name || `reference-${index + 1}${extensionByMimeType.get(mimeType) || ''}`
      } else {
        throw new FlyError(
          'REFERENCE_SOURCE_INVALID',
          'Reference must contain a path or data URL.',
          { statusCode: 400 },
        )
      }

      if (buffer.byteLength > maxReferenceBytes) {
        throw new FlyError('REFERENCE_TOO_LARGE', 'Reference file exceeds the size limit.', {
          statusCode: 413,
        })
      }
      assertMediaType(source.mediaType, mimeType)

      const extension = extensionByMimeType.get(mimeType) || path.extname(sourceName).toLowerCase()
      const fileName = `${String(index + 1).padStart(2, '0')}-${safeSegment(
        path.basename(sourceName, path.extname(sourceName)),
        `reference-${index + 1}`,
      )}${extension}`
      const storedPath = path.join(
        referenceAssetsDir,
        safeSegment(taskId, 'task'),
        fileName,
      )
      await writeAtomically(storedPath, buffer)
      persisted.push({
        path: storedPath,
        name: fileName,
        mediaType: source.mediaType,
        mimeType,
        size: buffer.byteLength,
        ...(source.role === undefined ? {} : { role: source.role }),
      })
    }

    return persisted
  },
})
