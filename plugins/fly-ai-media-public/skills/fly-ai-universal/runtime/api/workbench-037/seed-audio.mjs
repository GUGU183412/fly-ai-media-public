import { referenceBytes } from './reference-bytes.mjs'

export const seedAudioModel = 'Seed Audio 1.5'
export const seedAudioMode = 'audio-generation'
export const seedAudioFormats = ['wav', 'mp3', 'pcm', 'ogg_opus']
export const seedAudioSampleRates = ['8000', '16000', '24000', '32000', '44100', '48000']
export const seedAudioControls = { speechRate: [-50, 100], loudnessRate: [-50, 100], pitchRate: [-12, 12] }
export const seedAudioMaxAudioCount = 6
const mb = 1024 * 1024
const audioMime = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/vnd.wave'])
const imageMime = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/x-ms-bmp', 'image/tiff', 'image/gif', 'image/heic', 'image/heif'])
export const seedAudioReferenceMaxBytes = type => audioMime.has(type) ? 15 * mb : imageMime.has(type) ? 10 * mb - 1 : 0
export const isRawPcmAudio = url => /\.pcm(?:$|[?#])/i.test(String(url ?? ''))

export function getSeedAudioReferenceError(references = []) {
  let audioCount = 0, imageCount = 0, totalDuration = 0
  for (const reference of references) {
    const type = String(reference?.type ?? '').toLowerCase()
    const isAudio = audioMime.has(type)
    if (!isAudio && !imageMime.has(type)) return '参考素材仅支持 WAV、MP3 或图片，不支持视频。'
    const size = referenceBytes(reference)
    if (!Number.isFinite(size) || size < 0 || size > seedAudioReferenceMaxBytes(type)) return isAudio ? '每条参考音频不能超过 15 MB。' : '参考图必须小于 10 MB。'
    if (isAudio) {
      audioCount++
      if (reference.durationSeconds !== undefined) {
        const duration = reference.durationSeconds
        if (!Number.isFinite(duration) || duration < 2 || duration > 30) return '每条参考音频需为 2–30 秒。'
        totalDuration += duration
      }
    } else {
      imageCount++
      const { pixelWidth: w, pixelHeight: h } = reference
      if (w !== undefined && h !== undefined && (!(w >= 300 && w <= 6000 && h >= 300 && h <= 6000) || w / h < 0.4 || w / h > 2.5)) return '参考图宽高需为 300–6000 像素，宽高比为 0.4–2.5。'
    }
  }
  if (audioCount && imageCount) return '参考音频和参考图只能选一种，请先移除另一种素材。'
  if (imageCount > 1) return '最多添加 1 张参考图。'
  if (audioCount > seedAudioMaxAudioCount || totalDuration > 180) return '最多添加 6 条参考音频，总时长不超过 180 秒。'
  return null
}

const invalid = message => { throw Object.assign(new Error(message), { statusCode: 400, source: 'input' }) }
export function normalizeSeedAudioOptions(options = {}) {
  const { outputFormat = 'wav', sampleRate = '44100', speechRate = 0, loudnessRate = 0, pitchRate = 0 } = options ?? {}
  if (!seedAudioFormats.includes(outputFormat) || !seedAudioSampleRates.includes(sampleRate)) invalid('请选择有效的音频格式和采样率。')
  const controls = { speechRate, loudnessRate, pitchRate }
  for (const [key, [min, max]] of Object.entries(seedAudioControls)) {
    if (!Number.isInteger(controls[key]) || controls[key] < min || controls[key] > max) invalid('语速、音量或音调超出支持范围。')
  }
  return { outputFormat, sampleRate: outputFormat === 'ogg_opus' ? '48000' : sampleRate, ...controls }
}

export function validateSeedAudioInput({ promptText, references = [], seedAudio } = {}) {
  if (typeof promptText !== 'string' || !promptText.trim()) invalid('请描述你想生成的配音。')
  if (!Array.isArray(references)) invalid('参考素材格式不正确。')
  const error = getSeedAudioReferenceError(references)
  if (error) invalid(error)
  return normalizeSeedAudioOptions(seedAudio)
}

export function getSeedAudioResults(results, fallbackFormat = 'wav') {
  const formats = new Map(Object.entries({ wav: 'wav', wave: 'wav', 'x-wav': 'wav', mpeg: 'mp3', mp3: 'mp3', pcm: 'pcm', l16: 'pcm', ogg: 'ogg', opus: 'ogg', ogg_opus: 'ogg' }))
  const seen = new Set()
  const audio = []
  for (const item of Array.isArray(results) ? results : []) {
    if (typeof item?.url !== 'string' || !item.url || seen.has(item.url)) continue
    const declared = String(item.outputType ?? '').trim().toLowerCase().split(';')[0]
    const pathFormat = item.url.split(/[?#]/)[0].match(/\.([a-z0-9_]+)$/i)?.[1]?.toLowerCase()
    const outputType = formats.get(declared === 'application/ogg' ? 'ogg' : declared.replace(/^audio\//, '')) ??
      ((!declared || declared === 'audio' || declared === 'application/octet-stream') ? formats.get(pathFormat) : undefined) ??
      (!pathFormat && (!declared || declared === 'audio' || declared === 'application/octet-stream') ? formats.get(fallbackFormat) : undefined)
    if (!outputType) continue
    seen.add(item.url)
    audio.push({ ...item, outputType })
  }
  return audio
}
