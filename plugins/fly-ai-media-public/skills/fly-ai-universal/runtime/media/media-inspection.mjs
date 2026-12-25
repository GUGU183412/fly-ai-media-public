import { spawn } from 'node:child_process'
import ffmpegPath from 'ffmpeg-static'
import { FlyError } from '../core/errors.mjs'

// Inspect audio/video references locally before paid requests.
export const inspectMedia = ({ mediaPath, spawnImpl = spawn, binaryPath = ffmpegPath, timeoutMs = 30_000 }) =>
  new Promise((resolve, reject) => {
    let child
    try {
      child = spawnImpl(binaryPath, ['-hide_banner', '-i', mediaPath], { shell: false, windowsHide: true })
    } catch {
      reject(new FlyError('MEDIA_DECODER_UNAVAILABLE', 'The bundled media decoder could not start.'))
      return
    }
    let finished = false
    let data = Buffer.alloc(0)
    const finish = (error, value) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve(value)
    }
    const timer = setTimeout(() => {
      child.kill?.()
      finish(new FlyError('MEDIA_INSPECTION_TIMEOUT', 'Media inspection timed out.'))
    }, timeoutMs)
    child.stderr?.on('data', chunk => {
      if (data.length < 65536) data = Buffer.concat([data, Buffer.from(chunk)]).subarray(0, 65536)
    })
    child.once('error', () => finish(new FlyError('MEDIA_DECODER_UNAVAILABLE', 'The bundled media decoder could not start.')))
    child.once('close', () => {
      const output = data.toString('utf8')
      const match = /Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/u.exec(output)
      const durationSeconds = match && Number(match[1]) * 3600 + Number(match?.[2] ?? 0) * 60 + Number(match?.[3] ?? 0)
      if (!match || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        finish(new FlyError('REFERENCE_MEDIA_INVALID', 'Reference media duration could not be read.'))
      } else {
        const fps = /\b(\d+(?:\.\d+)?)\s+fps\b/u.exec(output)
        finish(null, { durationSeconds, ...(fps ? { framesPerSecond: Number(fps[1]) } : {}) })
      }
    })
  })
