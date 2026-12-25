import { assertBanana3Input, banana3Model, banana3SvgMode } from './banana3.mjs'

const endpoint = 'https://www.runninghub.ai/openapi/v2/google/nano-banana-3'
export const banana3Endpoints = {
  'text-to-image': `${endpoint}/text-to-image`,
  'image-to-image': `${endpoint}/edit`,
  [banana3SvgMode]: `${endpoint}/svg-layering`,
}

export function buildBanana3Request({ mode, promptText, references = [], aspectRatio, resolution = '1K', enableWebSearch, enableImageSearch, thinkingLevel, systemPrompt }) {
  assertBanana3Input({ model: banana3Model, mode, promptText, references, aspectRatio, resolution, enableWebSearch, enableImageSearch, thinkingLevel, systemPrompt })
  const svg = mode === banana3SvgMode
  return {
    prompt: promptText,
    resolution: resolution.split(/\s/)[0].toUpperCase(),
    ...(aspectRatio && aspectRatio !== 'original' ? { aspectRatio } : {}),
    ...((mode === 'image-to-image' || svg) && references.length ? { imageUrls: references.map(reference => reference.url) } : {}),
    ...(svg ? { thinkingLevel: thinkingLevel ?? 'medium', ...(systemPrompt?.trim() ? { systemPrompt: systemPrompt.trim() } : {}) } : {}),
    ...(enableWebSearch ? { enableWebSearch: true } : {}),
    ...(enableImageSearch ? { enableImageSearch: true } : {}),
  }
}
