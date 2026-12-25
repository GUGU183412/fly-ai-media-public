import { referenceBytes } from './reference-bytes.mjs'

export const banana3Model = 'Banana 3'
export const banana3AspectRatios = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '21:9', '1:4', '4:1', '1:8', '8:1']
export const banana3Resolutions = ['1K 标准', '2K 高清', '4K 超清', '8K']
export const banana3MaxReferenceBytes = 15 * 1024 * 1024
export const banana3SvgMode = 'svg-layering'
export const banana3ThinkingLevels = ['minimal', 'medium', 'high']

export const isBanana3Svg = params => params?.model === banana3Model && params.banana3Mode === banana3SvgMode

export const getBanana3SvgOptions = params => isBanana3Svg(params)
  ? { banana3Mode: banana3SvgMode, thinkingLevel: params.thinkingLevel, systemPrompt: params.systemPrompt }
  : {}

export const getBanana3InputError = ({ model, promptText, mode, references = [], aspectRatio, resolution, enableWebSearch, enableImageSearch, banana3Mode, thinkingLevel, systemPrompt }) => {
  if (model !== banana3Model) return null
  if (typeof promptText !== 'string' || !promptText.trim()) return '请输入 Banana 3 图片提示词。'
  if (banana3Mode !== undefined && !['image', banana3SvgMode].includes(banana3Mode)) return 'Banana 3 不支持所选生成类型。'
  if (aspectRatio !== undefined && !(aspectRatio === 'original' && mode === 'image-to-image') && !banana3AspectRatios.includes(aspectRatio)) return 'Banana 3 不支持当前比例，请重新选择。'
  if (resolution !== undefined && (typeof resolution !== 'string' || !/^(1k|2k|4k|8k)(?:\s|$)/i.test(resolution))) return 'Banana 3 仅支持 1K、2K、4K、8K。'
  if (!['text-to-image', 'image-to-image', banana3SvgMode].includes(mode)) return 'Banana 3 不支持所选生成类型。'
  if (!Array.isArray(references) || references.length > 14) return 'Banana 3 最多支持 14 张参考图。'
  if (mode === 'image-to-image' && !references.length) return 'Banana 3 图像编辑至少需要 1 张参考图。'
  if (mode === 'text-to-image' && references.length) return '文生图不接受参考图，请使用图像编辑。'
  if (references.some(reference => !String(reference?.type ?? '').startsWith('image/'))) return 'Banana 3 仅支持图片参考素材。'
  if (references.some(reference => referenceBytes(reference) > banana3MaxReferenceBytes)) return 'Banana 3 每张参考图不能超过 15 MB。'
  if ([enableWebSearch, enableImageSearch].some(value => value !== undefined && typeof value !== 'boolean')) return 'Banana 3 的搜索设置必须是布尔值。'
  if (mode === banana3SvgMode) {
    if (enableWebSearch || enableImageSearch) return 'SVG 分层不支持联网搜索。'
    if (thinkingLevel !== undefined && !banana3ThinkingLevels.includes(thinkingLevel)) return '请选择有效的思考深度。'
    if (systemPrompt !== undefined && typeof systemPrompt !== 'string') return '系统提示词必须是文本。'
  }
  return null
}

export const assertBanana3Input = input => {
  const message = getBanana3InputError(input)
  if (message) throw Object.assign(new Error(message), { statusCode: 400 })
}
