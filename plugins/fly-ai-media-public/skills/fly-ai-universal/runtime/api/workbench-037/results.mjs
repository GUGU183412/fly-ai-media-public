import { banana3SvgMode, happyWanModel, seedAudioModel } from './models.mjs'
import { getSeedAudioResults } from './seed-audio.mjs'
import { svgMimeType } from './svg-result.mjs'

const missing = (result, message) => ({ ...result, status: 'failed', assets: [],
  error: { code: 'FLY_API_OUTPUT_MISSING', message, retryable: false } })

export const normalizeNewModelResult = (result, input) => {
  if (!input || result.status !== 'succeeded') return result
  if (input.gptImage26?.outputFormat === 'gif') {
    const gif = result.assets?.find(asset => asset.mimeType === 'image/gif')
    return gif ? { ...result, assets: [gif] } : missing(result, 'FLY API did not return a GIF.')
  }
  if (input.banana3Mode === banana3SvgMode || input.gptImage26?.outputFormat === 'svg') {
    const items = result.assets ?? []
    const vector = items.find(asset => asset.mimeType === svgMimeType) ??
      items.find(asset => ['text/plain', 'application/octet-stream'].includes(asset.mimeType))
    if (!vector) return missing(result, 'FLY API did not return an SVG file.')
    return { ...result, assets: [{ ...vector, mediaType: 'image', mimeType: svgMimeType }] }
  }
  if (input.model === happyWanModel || input.model === 'Seedance 2.6') {
    const options = input.seedance26 ?? input.happyWan ?? {}
    const video = result.assets?.find(asset => asset.mimeType.startsWith('video/') || asset.mediaType === 'video')
    const frame = result.assets?.find(asset => asset.mimeType.startsWith('image/'))
    if (!video) return missing(result, 'FLY API did not return the requested video.')
    if (options.returnLastFrame && !frame) return missing(result, 'FLY API did not return the requested last frame.')
    const expectedMime = options.outputFormat === 'mov' ? 'video/quicktime' : 'video/mp4'
    return { ...result, assets: [{ ...video, mediaType: 'video', mimeType: video.mimeType.startsWith('video/') ? video.mimeType : expectedMime },
      ...(options.returnLastFrame ? [{ ...frame, mediaType: 'image' }] : [])] }
  }
  if (input.model === seedAudioModel) {
    const types = { mp3: 'audio/mpeg', wav: 'audio/wav', pcm: 'audio/pcm', ogg: 'audio/ogg' }
    const audio = getSeedAudioResults((result.assets ?? []).map(asset => ({ ...asset, outputType: asset.mimeType })), input.seedAudio.outputFormat)
      .map(asset => ({ ...asset, mediaType: 'audio', mimeType: types[asset.outputType] }))
    return audio.length ? { ...result, assets: audio } : missing(result, 'FLY API did not return the requested audio.')
  }
  return result
}
