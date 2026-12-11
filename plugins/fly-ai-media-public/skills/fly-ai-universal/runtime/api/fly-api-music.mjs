import { assertAllowedFields, inputInvalid, requireText } from './input-validation.mjs'

export const musicModel = 'Suno V5.5'
const limits = { title: 80, lyrics: 5000, tags: 1000 }
export const musicProperties = {
  model: { type: 'string', enum: [musicModel], default: musicModel },
  ...Object.fromEntries(Object.entries(limits).map(([key, maxLength]) => [key, { type: 'string', minLength: 1, maxLength }])),
}

export const validateMusic = (input) => {
  assertAllowedFields(input, ['model', ...Object.keys(limits)])
  if (input.model !== undefined && input.model !== musicModel) inputInvalid(`Model must be ${musicModel}.`)
  for (const [field, maxLength] of Object.entries(limits)) {
    requireText(input[field], field)
    if (input[field].length > maxLength) inputInvalid(`${field} must be at most ${maxLength} characters.`)
  }
  const tags = input.tags.split(/[,，、\n]+/u).map(tag => tag.trim()).filter(Boolean).join(',')
  if (!tags) inputInvalid('At least one music style is required.')
  return { model: musicModel, title: input.title.trim(), lyrics: input.lyrics, tags }
}

export const buildMusicRequest = ({ title, lyrics, tags }) => ({ title, prompt: lyrics, tags })

export const onlyMusicTracks = (result) => ({
  ...result,
  ...(result.assets === undefined ? {} : {
    assets: result.assets.filter(asset => asset.mimeType?.startsWith('audio/')).map(asset => ({ ...asset, mediaType: 'audio' })),
  }),
})
