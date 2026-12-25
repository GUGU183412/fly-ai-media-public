import { assertAllowedFields, inputInvalid, requireText } from './input-validation.mjs'

export const musicModel = 'Suno V5.5'
export const musicV6 = 'Suno V6'
const limits = { title: 80, lyrics: 5000, tags: 1000 }
export const musicProperties = {
  model: { type: 'string', enum: [musicV6, musicModel], description: 'Choose Suno V6 for new requests. Legacy structured requests without model use V5.5.' },
  description: { type: 'string', minLength: 1, maxLength: 3000 },
  instrumental: { type: 'boolean' },
  ...Object.fromEntries(Object.entries(limits).map(([key, maxLength]) => [key, { type: 'string', minLength: 1, maxLength }])),
}

export const validateMusic = (input) => {
  if (input.model === musicV6 && input.description !== undefined) {
    assertAllowedFields(input, ['model', 'description', 'instrumental'])
    const description = requireText(input.description, 'Description')
    if (description.length > 3000) inputInvalid('Description must be at most 3000 characters.')
    if (input.instrumental !== undefined && typeof input.instrumental !== 'boolean') inputInvalid('Instrumental must be boolean.')
    return { model: musicV6, description, ...(input.instrumental === undefined ? {} : { instrumental: input.instrumental }) }
  }
  assertAllowedFields(input, ['model', ...Object.keys(limits)])
  if (input.model !== undefined && ![musicModel, musicV6].includes(input.model)) inputInvalid('Unsupported music model.')
  for (const [field, maxLength] of Object.entries(limits)) {
    requireText(input[field], field)
    if (input[field].length > maxLength) inputInvalid(`${field} must be at most ${maxLength} characters.`)
  }
  const tags = input.tags.split(/[,，、\n]+/u).map(tag => tag.trim()).filter(Boolean).join(',')
  if (!tags) inputInvalid('At least one music style is required.')
  return { model: input.model ?? musicModel, title: input.title.trim(), lyrics: input.lyrics, tags }
}

export const buildMusicRequest = ({ model, title, lyrics, tags, description, instrumental }) =>
  description !== undefined
    ? { description, ...(instrumental === undefined ? {} : { make_instrumental: String(instrumental) }) }
    : { title, prompt: lyrics, tags, ...(model === musicV6 ? { autoLyrics: 'false' } : {}) }

export const musicEndpoint = (endpoints, input) => input.model !== musicV6 ? endpoints.music
  : input.description !== undefined ? endpoints.musicV6Single : endpoints.musicV6Custom

export const onlyMusicTracks = (result) => ({
  ...result,
  ...(result.assets === undefined ? {} : {
    assets: result.assets.filter(asset => asset.mimeType?.startsWith('audio/')).map(asset => ({ ...asset, mediaType: 'audio' })),
  }),
})
