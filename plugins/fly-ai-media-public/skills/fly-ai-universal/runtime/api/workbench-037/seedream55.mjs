import { referenceBytes } from './reference-bytes.mjs'

export const seedream55Model = 'Seedream 5.5'
export const seedream55AspectRatios = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3']
export const seedream55Resolutions = ['1K 标准', '1.5K', '2K 高清', '4K 超清']
export const seedream55MaxReferenceBytes = 30 * 1024 * 1024
const pixelBudgets = { '1K': 1024 ** 2, '1.5K': 1536 ** 2, '2K': 2048 ** 2, '4K': 8294400 }
const resolutionTier = resolution => typeof resolution === 'string' ? resolution.split(/\s/)[0].toUpperCase() : ''

function getLegacySizeError(options) {
  if (options?.sizeMode !== 'pixels') return null
  const { width, height } = options
  if (![width, height].every(value => Number.isInteger(value) && value >= 240 && value <= 11520)) {
    return '宽、高均需为 240–11520 的整数。'
  }
  if (width * height < 921600 || width * height > 8294400) return '总像素需在 921,600–8,294,400 之间。'
  if (Math.max(width, height) > 16 * Math.min(width, height)) return '长边最多为短边的 16 倍。'
  return null
}

export function getSeedream55InputError({ model, mode, promptText, references = [], aspectRatio, resolution, seedream55 = {} }) {
  if (model !== seedream55Model) return null
  if (!Array.isArray(references) || references.length < 1 || references.length > 10) return 'Seedream 5.5 需要 1–10 张参考图。'
  if (mode !== 'image-to-image') return 'Seedream 5.5 当前仅支持图生图。'
  if (typeof promptText !== 'string' || !promptText.trim()) return '请输入要编辑的内容。'
  if (references.some(reference => !String(reference?.type ?? '').startsWith('image/'))) return 'Seedream 5.5 仅支持图片参考素材。'
  if (references.some(reference => referenceBytes(reference) > seedream55MaxReferenceBytes)) return 'Seedream 5.5 每张参考图不能超过 30 MB。'
  if (!seedream55 || typeof seedream55 !== 'object' || Array.isArray(seedream55)) return 'Seedream 5.5 参数无效。'
  const { sizeMode = 'preset', outputFormat = 'png', background = 'auto' } = seedream55
  if (!['preset', 'pixels'].includes(sizeMode)) return '请选择有效的尺寸模式。'
  const sizeError = getLegacySizeError(seedream55)
  if (sizeError) return sizeError
  if (sizeMode === 'preset' && resolution !== undefined && !Object.hasOwn(pixelBudgets, resolutionTier(resolution))) return 'Seedream 5.5 支持 1K、1.5K、2K、4K。'
  if (aspectRatio !== undefined && aspectRatio !== 'original' && !seedream55AspectRatios.includes(aspectRatio)) return 'Seedream 5.5 不支持当前比例，请重新选择。'
  if (!['png', 'jpeg'].includes(outputFormat)) return '请选择 PNG 或 JPEG。'
  if (!['auto', 'transparent', 'opaque'].includes(background)) return '请选择有效的背景设置。'
  if (background === 'transparent' && outputFormat === 'jpeg') return '透明背景需要 PNG 格式。'
  return null
}

export function assertSeedream55Input(input) {
  const message = getSeedream55InputError(input)
  if (message) throw Object.assign(new Error(message), { statusCode: 400 })
}

function getOutputSize(aspectRatio, tier, options) {
  // Older jobs can replay their saved dimensions. New ratio requests encode size in pixels.
  if (options.sizeMode === 'pixels') return { width: options.width, height: options.height }
  if ((!aspectRatio || aspectRatio === 'original') && tier !== '4K') return { resolution: tier }
  const [x, y] = (aspectRatio && aspectRatio !== 'original' ? aspectRatio : '1:1').split(':').map(Number)
  const scale = Math.floor(Math.sqrt(pixelBudgets[tier] / (x * y)) / 8) * 8
  return { width: x * scale, height: y * scale }
}

export function buildSeedream55Request({ mode, promptText, references, aspectRatio, resolution = '2K', seedream55 = {} }) {
  assertSeedream55Input({ model: seedream55Model, mode, promptText, references, aspectRatio, resolution, seedream55 })
  const { outputFormat = 'png', background = 'auto' } = seedream55
  return {
    prompt: promptText,
    imageUrls: references.map(reference => reference.url),
    ...getOutputSize(aspectRatio, resolutionTier(resolution), seedream55),
    outputFormat,
    background,
    watermark: 'false',
    optimizePromptMode: 'standard',
  }
}
