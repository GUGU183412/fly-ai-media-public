import { referenceBytes } from '../workbench-037/reference-bytes.mjs'

export const sunburst26EditEndpoint = 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2.6-official-token/sunburst/edit'

function check(valid, message) {
  if (!valid) throw Object.assign(new Error(message), { statusCode: 400 })
}

function validateSize(size, frames) {
  if (size === 'auto') return
  const match = typeof size === 'string' && /^([1-9]\d{0,3})x([1-9]\d{0,3})$/.exec(size)
  check(match, '尺寸应为 auto 或宽x高。')
  const [, w, h] = match.map(Number)
  check(w % 16 === 0 && h % 16 === 0 && Math.max(w, h) <= 3840 && Math.max(w, h) <= 3 * Math.min(w, h),
    '宽高须为 16 的倍数，最长边不超过 3840，宽高比在 1:3 到 3:1 之间。')
  if (frames) {
    check(!['1024x1024', '1536x1024', '1024x1536'].includes(size) && w * h * frames <= 8294400,
      'GIF 尺寸或帧数超限，请选择 auto 或 512x512。')
  } else {
    check(w * h >= 655360 && w * h <= 8294400, '静图总像素需在 655360 到 8294400 之间。')
  }
}

export function buildG26OutputOptions({
  size = 'auto', background = 'auto', quality = 'auto', outputFormat = 'png',
  complexity, outputCompression, frameCount, frameDurationMs,
} = {}, textMode = false) {
  check((textMode && outputFormat === 'svg') || ['png', 'jpeg', 'webp', 'gif'].includes(outputFormat), '不支持该输出格式。')
  check(['auto', 'low', 'medium', 'high', 'xhigh', 'max'].includes(quality), '不支持该质量档位。')
  check(['auto', 'transparent', 'opaque'].includes(background), '不支持该背景模式。')
  check(background !== 'transparent' || ['png', 'webp'].includes(outputFormat), '透明背景仅支持 PNG 或 WebP。')
  const body = { size, background, quality, outputFormat }
  if (complexity != null) {
    check(['low', 'medium', 'high'].includes(complexity), '不支持该规划强度。')
    body.complexity = complexity
  }
  if (outputCompression != null) {
    check(['jpeg', 'webp'].includes(outputFormat) && Number.isInteger(outputCompression) &&
      outputCompression >= 0 && outputCompression <= 100, '压缩率仅适用于 JPEG 或 WebP，范围为 0–100。')
    body.outputCompression = outputCompression
  }
  const gif = outputFormat === 'gif'
  if (frameCount != null) {
    check(gif && Number.isInteger(frameCount) && frameCount >= 2 && frameCount <= 16, 'GIF 帧数需为 2–16。')
    body.frameCount = frameCount
  }
  if (frameDurationMs != null) {
    check(gif && Number.isInteger(frameDurationMs) && frameDurationMs >= 20 && frameDurationMs <= 2000,
      'GIF 每帧时长需为 20–2000 毫秒。')
    body.frameDurationMs = Math.round(frameDurationMs / 10) * 10
  }
  validateSize(size, gif ? (frameCount ?? 9) : 0)
  return body
}

// Inputs are uploaded assets. The upload layer supplies URLs and image metadata.
export function buildSunburst26EditBody({ promptText, references, mask, markup, options }) {
  const prompt = typeof promptText === 'string' ? promptText.trim() : ''
  const length = Array.from(prompt).length
  check(length >= 2 && length <= 32000, '图片编辑指令需为 2–32000 个字符。')
  check(Array.isArray(references) && references.length >= 1 && references.length <= 16, '图生图需要 1–16 张参考图。')
  const imageUrls = Array.from(references, ref => {
    check(typeof ref?.type === 'string' && ref.type.startsWith('image/') && typeof ref.url === 'string' && ref.url.trim(), '请提供有效的参考图片。')
    check(ref.size == null || (Number.isSafeInteger(ref.size) && ref.size > 0 && ref.size <= 50 * 1024 ** 2),
      '每张参考图不能超过 50 MB。')
    return ref.url
  })
  const body = { prompt, imageUrls, ...buildG26OutputOptions(options) }
  const first = references[0]
  for (const [key, asset, label, limit] of [
    ['maskUrl', mask, '蒙版', 4 * 1024 ** 2 - 1],
    ['markupUrl', markup, '标注图', 25 * 1024 ** 2],
  ]) {
    if (asset == null) continue
    check(asset.type === 'image/png' && asset.hasAlpha === true && typeof asset.url === 'string' && asset.url.trim(),
      label + '须为带透明通道的 PNG。')
    check(Number.isSafeInteger(asset.size) && asset.size > 0 && asset.size <= limit,
      key === 'maskUrl' ? '蒙版需小于 4 MB。' : '标注图不能超过 25 MB。')
    check(['width', 'height'].every(k => Number.isInteger(first[k]) && first[k] > 0 && first[k] === asset[k]),
      label + '尺寸须与首张参考图一致。')
    body[key] = asset.url
  }
  return body
}

export const g26Model = 'GPT image 2.6 Sunburst'
export const g26Endpoints = {
  'text-to-image': 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2.6-official-token/sunburst/text-to-image',
  'image-to-image': sunburst26EditEndpoint,
}
export const isG26Svg = params => params?.model === g26Model && params.gptImage26?.outputFormat === 'svg'

export function findG26Gif(params, results = []) {
  if (params?.model !== g26Model || params.gptImage26?.outputFormat !== 'gif') return
  return results?.find(item => item?.url && (/^(image\/)?gif$/i.test(item.outputType) || /\.gif(?:[?#]|$)/i.test(item.url)))
}

export const g26Schema = {
  type: 'object', additionalProperties: false,
  description: 'GPT image 2.6 Sunburst. 0 images for generation, 1–16 for editing. SVG and moderation are text-only. GIF size is per frame.',
  properties: {
    size: { type: 'string', pattern: '^(auto|[1-9][0-9]{0,3}x[1-9][0-9]{0,3})$' },
    maskUrl: { type: 'string', format: 'uri', description: 'Editing only. HTTPS PNG with alpha, same dimensions as first reference, under 4 MB.' },
    markupUrl: { type: 'string', format: 'uri', description: 'Editing only. HTTPS transparent PNG, same dimensions as first reference, up to 25 MB.' },
    quality: { type: 'string', enum: ['auto', 'low', 'medium', 'high', 'xhigh', 'max'] },
    outputFormat: { type: 'string', enum: ['png', 'jpeg', 'webp', 'gif', 'svg'] },
    background: { type: 'string', enum: ['auto', 'transparent', 'opaque'] },
    complexity: { type: 'string', enum: ['low', 'medium', 'high'] },
    moderation: { type: 'string', enum: ['auto', 'low'] },
    svgModel: { type: 'string', enum: ['gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-6-astra', 'gpt-6-luna'] },
    svgReasoningEffort: { type: 'string', enum: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] },
    frameCount: { type: 'integer', minimum: 2, maximum: 16 },
    frameDurationMs: { type: 'integer', minimum: 20, maximum: 2000 },
    outputCompression: { type: 'integer', minimum: 0, maximum: 100 },
  },
}

// Fit the selected ratio into a single-frame or animation pixel budget.
export function g26Size(ratio, resolution, options = {}) {
  if (options.size != null) return options.size
  if (!ratio || ['auto', 'original', 'adaptive'].includes(ratio)) return 'auto'
  const match = /^(\d{1,3}):(\d{1,3})$/.exec(ratio)
  const aspect = match && Number(match[1]) / Number(match[2])
  check(aspect >= 1/3 && aspect <= 3, '请选择 1:3 至 3:1 之间的比例。')
  const tier = String(resolution ?? '1K').split(' ')[0].toUpperCase()
  check(['1K', '2K', '4K'].includes(tier), '请选择 1K、2K 或 4K。')
  const gif = options.outputFormat === 'gif'
  const budget = 8294400 / (gif ? options.frameCount ?? 9 : 1)
  const pixels = Math.min(budget, { '1K': 1024 ** 2, '2K': 2048 ** 2, '4K': 8294400 }[tier])
  const r = Math.max(aspect, 1 / aspect)
  let long = Math.min(3840, Math.floor(Math.sqrt(pixels * r) / 16) * 16)
  const short = Math.min(Math.floor(budget / long / 16), Math.round(long / r / 16)) * 16
  long = Math.min(long, 3 * short)
  const size = aspect >= 1 ? long + 'x' + short : short + 'x' + long
  return gif && size === '1024x1024' ? '960x960' : size
}

export function buildG26Request({ mode, promptText, references = [], aspectRatio, resolution, gptImage26 = {} }) {
  check(gptImage26 && typeof gptImage26 === 'object' && !Array.isArray(gptImage26), '图片参数无效。')
  check(Object.keys(gptImage26).every(key => Object.hasOwn(g26Schema.properties, key)), '存在不支持的图片参数。')
  const text = mode === 'text-to-image'
  check(text || mode === 'image-to-image', '仅支持文生图和图生图。')
  check(Array.isArray(references) && (!text || !references.length), '文生图不接受参考图。')
  const options = { ...gptImage26, size: g26Size(aspectRatio, resolution, gptImage26) }
  const { svgModel, svgReasoningEffort, moderation } = options
  const overlays = {}
  for (const key of ['maskUrl', 'markupUrl']) {
    const url = options[key]
    if (url == null) continue
    check(!text && typeof url === 'string' && URL.canParse(url) && new URL(url).protocol === 'https:',
      '蒙版和标注图仅可用于图生图，请提供 HTTPS 图片链接。')
    overlays[key] = url
  }
  if (!text) {
    check(svgModel == null && svgReasoningEffort == null && moderation == null, '图生图不支持文生图专属参数。')
    return { ...buildSunburst26EditBody({ promptText, references, options }), ...overlays }
  }
  const prompt = typeof promptText === 'string' ? promptText.trim() : ''
  const length = Array.from(prompt).length
  check(length >= 2 && length <= 32000, '提示词需为 2–32000 个字符。')
  const body = { prompt, ...buildG26OutputOptions(options, true) }
  for (const key of ['moderation', 'svgModel', 'svgReasoningEffort']) {
    if (options[key] == null) continue
    check(g26Schema.properties[key].enum.includes(options[key]), '文生图参数无效。')
    check(key === 'moderation' || (body.outputFormat === 'svg' && svgModel), 'SVG 推理需选择 SVG 格式和模型。')
    body[key] = options[key]
  }
  return body
}

export function validateG26(params, promptText, images) {
  if (params.model !== g26Model) return
  check(Array.isArray(images), '参考图必须为列表。')
  check(images.length <= 16, '最多支持 16 张参考图。')
  const references = images.map(image => ({
    type: image?.type, url: image?.dataUrl || image?.persistedPath || image?.url,
    size: image ? referenceBytes(image) || undefined : undefined,
  }))
  buildG26Request({ ...params, mode: references.length ? 'image-to-image' : 'text-to-image', promptText, references })
}
