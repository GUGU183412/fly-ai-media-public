import { FlyError } from '../core/errors.mjs'

export const toFlyApiImageResolution = (resolution) => {
  const value = String(resolution || '').toLowerCase()
  if (['1k', '2k', '4k'].includes(value)) return value
  return value.includes('4k') ? '4k' : value.includes('1k') ? '1k' : '2k'
}

export const buildFlyApiImageRequest = (input, imageUrls = []) => ({
  prompt: input.prompt,
  resolution: toFlyApiImageResolution(input.resolution),
  aspectRatio: input.aspectRatio || '1:1',
  ...(imageUrls.length ? { imageUrls } : {}),
})

export const resolveFlyApiImageEndpoint = ({ endpoints, profile, editing }) => {
  const endpoint = endpoints.image?.[profile]?.[editing ? 'edit' : 'generate']
  if (!endpoint) {
    throw new FlyError(
      'CAPABILITY_PROFILE_UNAVAILABLE',
      'The selected FLY API image profile is unavailable.',
      { statusCode: 400 },
    )
  }
  return endpoint
}
