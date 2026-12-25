import { referenceBytes } from '../workbench-037/reference-bytes.mjs'

export const seedance26Model = 'Seedance 2.6'
const base = 'https://www.runninghub.ai/openapi/v2/bytedance/seedance-2.6-global-token'
export const seedance26Endpoints = {
  'text-to-video': base + '/text-to-video',
  'image-to-video': base + '/image-to-video',
  'multimodal-video': base + '/multimodal-video',
}

function check(valid, message) {
  if (!valid) throw Object.assign(new Error(message), { statusCode: 400 })
}

export function buildSeedance26Body({
  mode,
  promptText, uploadedReferences = [], resolution = '720p', duration = 5,
  aspectRatio: ratio = 'adaptive', generateAudio = true,
  seedance26: {
    webSearch = false, realPersonMode = true, conversionSlots = ['all'], returnLastFrame = false,
    bitrateMode = 'standard', seed = -1, outputFormat = 'mp4', omniReferenceTaskType: task = 'auto',
  } = {},
}) {
  check(Object.hasOwn(seedance26Endpoints, mode), '不支持该视频模式。')
  check(Array.isArray(uploadedReferences), '请提供素材列表。')
  const frames = mode === 'image-to-video'
  const prompt = typeof promptText === 'string' ? promptText.trim() : ''
  check(prompt || frames, '请输入视频提示词。')
  check(Array.from(prompt).length <= 20480, '提示词不能超过 20480 个字符。')
  check(resolution === '720p', 'Seedance 2.6 目前仅支持 720p。')
  check(['string', 'number'].includes(typeof duration) && /^(-1|[4-9]|[12]\d|30)$/.test(String(duration)), '请选择智能时长或 4–30 秒。')
  check(['adaptive', '16:9', '4:3', '1:1', '3:4', '9:16', '21:9'].includes(ratio), '不支持该比例。')
  check([generateAudio, realPersonMode, returnLastFrame].every(v => typeof v === 'boolean'), '音频、真人模式和尾帧开关必须为布尔值。')
  check(['standard', 'high'].includes(bitrateMode) && ['mp4', 'mov'].includes(outputFormat), '不支持该画质或格式。')
  check(Number.isInteger(seed) && seed >= -1 && seed <= 2147483647, '种子超出范围。')
  const common = {
    ...(prompt ? { prompt } : {}), resolution, duration: String(duration), ratio, generateAudio,
    watermark: false, returnLastFrame, bitrateMode, seed, outputFormat,
  }
  if (mode === 'text-to-video') {
    check(!uploadedReferences.length && typeof webSearch === 'boolean', '文生视频不接受素材，联网搜索需为布尔值。')
    return { ...common, webSearch }
  }
  if (frames) {
    check(ratio === 'adaptive', '首尾帧模式只支持自适应比例。')
    check(uploadedReferences.length === 1 || uploadedReferences.length === 2, '请提供首帧，可选一张尾帧。')
    for (const ref of uploadedReferences) {
      check(String(ref?.type).startsWith('image/') && typeof ref.url === 'string' && ref.url.trim(), '首尾帧必须为图片。')
      check(ref.size == null || (Number.isSafeInteger(ref.size) && ref.size > 0 && ref.size <= 30 * 1024 ** 2), '首尾帧每张不能超过 30 MB。')
    }
    const urls = { firstFrameUrl: uploadedReferences[0].url }
    if (uploadedReferences[1]) urls.lastFrameUrl = uploadedReferences[1].url
    if (realPersonMode) check(Array.isArray(conversionSlots) && conversionSlots.length &&
      conversionSlots.every(s => s === 'all' || Object.hasOwn(urls, s)), '首尾帧槽位无效。')
    return { ...common, ...urls, realPersonMode, ...(realPersonMode ? { conversionSlots } : {}) }
  }
  check(['auto', 'reference', 'edit', 'extend'].includes(task), '不支持该多模态任务。')
  check(Array.isArray(uploadedReferences) && uploadedReferences.length, '多模态生成需要参考素材。')
  const groups = { image: [], video: [], audio: [] }
  const totals = { video: 0, audio: 0 }
  const slots = new Set(['all'])
  for (const ref of uploadedReferences) {
    const kind = String(ref?.type).split('/')[0]
    check(Object.hasOwn(groups, kind) && typeof ref.url === 'string' && ref.url.trim(), '参考素材无效。')
    check(ref.size == null || (Number.isSafeInteger(ref.size) && ref.size > 0 && ref.size <= 50 * 1024 ** 2), '每个素材不能超过 50 MB。')
    const count = groups[kind].push(ref.url)
    check(count <= (kind === 'image' ? 30 : 10), '最多支持 30 张图片、10 个视频和 10 段音频。')
    if (kind !== 'audio') slots.add(kind + count)
    if (kind === 'image' || ref.durationSeconds == null) continue
    const seconds = ref.durationSeconds
    const min = kind === 'video' && task === 'edit' ? 4 : 2
    check(Number.isFinite(seconds) && seconds >= min && seconds <= 30, `单个素材时长需为 ${min}–30 秒。`)
    totals[kind] += seconds
    check(totals[kind] <= 30, '视频和音频各自的总时长不能超过 30 秒。')
  }
  if (task === 'edit' || task === 'extend') {
    check(groups.video.length && ratio === 'adaptive', '编辑或延长需提供视频并使用自适应比例。')
    check(task !== 'edit' || String(duration) === '-1', '视频编辑需使用智能时长。')
  }
  if (realPersonMode) {
    check(Array.isArray(conversionSlots) && conversionSlots.length && conversionSlots.every(s => slots.has(s)), '真人素材槽位无效。')
  }
  return {
    ...common,
    imageUrls: groups.image, videoUrls: groups.video, audioUrls: groups.audio,
    realPersonMode, ...(realPersonMode ? { conversionSlots } : {}),
    omniReferenceTaskType: task,
  }
}

export function seedance26Mode(refs = [], params = {}) {
  const task = params.seedance26?.omniReferenceTaskType ?? 'auto'
  if (task !== 'auto' || refs.length > 2 || refs.some(r => !String(r?.type).startsWith('image/'))) return 'multimodal-video'
  return refs.length ? 'image-to-video' : 'text-to-video'
}

export function validateSeedance26(params, promptText, references = []) {
  if (params.model !== seedance26Model) return
  const mode = seedance26Mode(references, params)
  const seedance26 = params.seedance26 ?? {}
  check(typeof seedance26 === 'object' && !Array.isArray(seedance26), '视频参数无效。')
  const body = buildSeedance26Body({
    ...params, mode, seedance26, promptText,
    uploadedReferences: references.map(ref => ({
      type: ref?.type, url: ref?.dataUrl || ref?.persistedPath || ref?.url,
      durationSeconds: ref?.durationSeconds, size: ref && (referenceBytes(ref) || undefined),
    })),
  })
  return {
    mediaType: 'video', imageCount: 1, seedance26, aspectRatio: body.ratio,
    resolution: body.resolution, duration: Number(body.duration), generateAudio: body.generateAudio,
  }
}
