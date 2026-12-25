import { FlyError } from '../core/errors.mjs'

export const resolveFlyApiVideoMode = (references = []) => {
  const imageCount = references.filter((reference) => reference.mediaType === 'image').length
  const hasOtherMedia = references.some((reference) =>
    reference.mediaType === 'video' || reference.mediaType === 'audio')
  if (hasOtherMedia || imageCount > 2) return 'multimodal'
  return imageCount > 0 ? 'image' : 'text'
}

export const toFlyApiVideoResolution = (resolution) => {
  const value = String(resolution || '').toLowerCase()
  return ['480p', '720p', 'native1080p', 'native4k', '1080p', '2k', '4k'].includes(value)
    ? value
    : '720p'
}

export const buildFlyApiVideoRequest = (input, mode, references = []) => {
  const images = references.filter((reference) => reference.mediaType === 'image')
  const videos = references.filter((reference) => reference.mediaType === 'video')
  const audio = references.filter((reference) => reference.mediaType === 'audio')
  const body = {
    prompt: input.prompt,
    resolution: toFlyApiVideoResolution(input.resolution),
    ratio: input.aspectRatio || 'adaptive',
    duration: input.duration ?? 5,
    generateAudio: input.generateAudio ?? true,
    realPersonMode: true,
  }
  if (input.model === 'MiniMax H3') {
    body.resolution = input.resolution ?? '768P'
    body.duration = String(input.duration ?? 5)
    delete body.generateAudio
    delete body.realPersonMode
    if (mode === 'image') delete body.ratio
    else if (mode === 'text' && body.ratio === 'adaptive') body.ratio = '16:9'
  }
  if (mode === 'image') {
    body.firstFrameUrl = images[0]?.url
    if (images[1]?.url) body.lastFrameUrl = images[1].url
  } else if (mode === 'multimodal') {
    if (images.length) body.imageUrls = images.map((reference) => reference.url)
    if (videos.length) body.videoUrls = videos.map((reference) => reference.url)
    if (audio.length) body.audioUrls = audio.map((reference) => reference.url)
  }
  return body
}

export const resolveFlyApiVideoEndpoint = ({ endpoints, profile, mode }) => {
  const endpoint = endpoints.video?.[profile]?.[mode]
  if (!endpoint) {
    throw new FlyError(
      'CAPABILITY_PROFILE_UNAVAILABLE',
      'The selected FLY API video profile is unavailable.',
      { statusCode: 400 },
    )
  }
  return endpoint
}
