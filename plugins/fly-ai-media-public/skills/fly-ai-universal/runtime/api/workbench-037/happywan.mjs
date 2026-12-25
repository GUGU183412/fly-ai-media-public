import { referenceBytes } from './reference-bytes.mjs'

export const happyWanModel = 'HappyWan Standard'
export const happyWanMode = 'reference-to-video'
export const happyWanTaskTypes = ['reference', 'edit', 'extend']
export const happyWanAspectRatios = ['adaptive', '16:9', '9:16', '4:3', '3:4', '1:1', '21:9']
export const happyWanResolutions = ['480p', '720p', '1080p']
export const happyWanDurations = Array.from({ length: 44 }, (_, index) => index + 2)
export const happyWanReferenceLimits = { image: 50, video: 10, audio: 10 }
export const happyWanTotalReferenceBytes = 200 * 1024 * 1024
const fileMegabytes = { image: 30, video: 200, audio: 15 }
const mediaKind = type => /^([a-z]+)\/.+/i.exec(String(type ?? ''))?.[1].toLowerCase()
export const getHappyWanReferenceMaxBytes = type => (fileMegabytes[mediaKind(type)] ?? 0) * 1024 * 1024

export const getHappyWanReferenceError = (references, taskType = 'reference', { required = true } = {}) => {
  const counts = { image: 0, video: 0, audio: 0 }
  const durations = { video: 0, audio: 0 }
  const labels = { image: '参考图', video: '参考视频', audio: '参考音频' }
  let totalBytes = 0
  for (const reference of references) {
    const kind = mediaKind(reference?.type)
    if (!Object.hasOwn(counts, kind)) return '仅支持图片、视频和音频参考素材。'
    if (++counts[kind] > happyWanReferenceLimits[kind]) return `${labels[kind]}最多 ${happyWanReferenceLimits[kind]} 个。`
    const bytes = referenceBytes(reference)
    if (!Number.isFinite(bytes) || bytes < 0) return '参考素材的文件大小无效。'
    if (bytes > getHappyWanReferenceMaxBytes(reference.type)) return `单个${labels[kind]}不能超过 ${fileMegabytes[kind]} MB。`
    totalBytes += bytes
    if (kind !== 'image' && reference.durationSeconds !== undefined) {
      const seconds = reference.durationSeconds
      if (!Number.isFinite(seconds) || seconds < 2 || seconds > 45) return `每段${labels[kind]}需为 2–45 秒。`
      durations[kind] += seconds
      if (durations[kind] > 45) return `${labels[kind]}合计不能超过 45 秒。`
    }
  }
  if (totalBytes > happyWanTotalReferenceBytes) return '本次参考素材合计不能超过 200 MB。'
  if (required && taskType !== 'reference' && !counts.video) return '视频编辑和延长需要添加参考视频。'
  if (required && !references.length) return '请添加至少一张参考图、一段视频或一段音频。'
  return null
}

const invalid = message => { throw Object.assign(new Error(message), { statusCode: 400, source: 'input' }) }

export const normalizeHappyWanParams = ({ happyWan = {}, aspectRatio, resolution = '720p', duration = 5, generateAudio = true } = {}) => {
  const { taskType = 'reference', autoDuration = false, returnLastFrame = false, outputFormat = 'mp4' } = happyWan ?? {}
  if (!happyWanTaskTypes.includes(taskType)) invalid('请选择参考生成、视频编辑或视频延长。')
  if (!happyWanAspectRatios.includes(aspectRatio ?? 'adaptive')) invalid('HappyWan 不支持当前视频比例。')
  if (!happyWanResolutions.includes(resolution)) invalid('HappyWan 支持 480p、720p 和 1080p。')
  const numericDuration = duration === 'auto' ? 5 : Number(duration)
  if (!happyWanDurations.includes(numericDuration)) invalid('HappyWan 时长需为 2–45 秒的整数，或使用智能时长。')
  if (!['mp4', 'mov'].includes(outputFormat)) invalid('HappyWan 支持 MP4 和 MOV。')
  if ([autoDuration, returnLastFrame, generateAudio].some(value => typeof value !== 'boolean')) invalid('HappyWan 开关参数需为布尔值。')
  return {
    model: happyWanModel, mediaType: 'video', imageCount: 1,
    aspectRatio: taskType === 'reference' ? aspectRatio ?? 'adaptive' : 'adaptive',
    resolution, duration: numericDuration, generateAudio,
    happyWan: { taskType, autoDuration: taskType === 'edit' || autoDuration || duration === 'auto', returnLastFrame, outputFormat },
  }
}

export const validateHappyWanInput = ({ promptText, references = [], ...params } = {}) => {
  const normalized = normalizeHappyWanParams(params)
  if (promptText != null && (typeof promptText !== 'string' || promptText.length > 20000)) invalid('HappyWan 提示词不能超过 20,000 字符。')
  if (!Array.isArray(references)) invalid('参考素材格式不正确。')
  const error = getHappyWanReferenceError(references, normalized.happyWan.taskType)
  if (error) invalid(error)
  return normalized
}
