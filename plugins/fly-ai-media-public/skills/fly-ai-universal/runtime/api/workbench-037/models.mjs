import { FlyError } from '../../core/errors.mjs'
import { assertAllowedFields, inputInvalid, requireText, validateReferences } from '../input-validation.mjs'
import { assertBanana3Input, banana3Model, banana3SvgMode, banana3ThinkingLevels } from './banana3.mjs'
import { buildBanana3Request, banana3Endpoints } from './banana3-request.mjs'
import { buildSeedream55Request, assertSeedream55Input, seedream55Model } from './seedream55.mjs'
import { getHappyWanReferenceError, happyWanModel, happyWanTaskTypes, validateHappyWanInput } from './happywan.mjs'
import { getSeedAudioReferenceError, seedAudioModel, seedAudioFormats, seedAudioSampleRates, seedAudioControls, validateSeedAudioInput } from './seed-audio.mjs'

export { banana3Model, banana3SvgMode, happyWanModel, seedAudioModel, seedream55Model }
const bool = { type: 'boolean' }
const optionsSchema = properties => ({ type: 'object', additionalProperties: false, properties })
export const bananaProperties = {
  banana3Mode: { type: 'string', enum: ['image', banana3SvgMode] },
  enableWebSearch: { ...bool, default: false, description: 'Only enable with explicit user request.' },
  enableImageSearch: { ...bool, default: false, description: 'Only enable with explicit user request.' },
  thinkingLevel: { type: 'string', enum: banana3ThinkingLevels, default: 'medium' },
  systemPrompt: { type: 'string' },
}
export const seedreamProperties = optionsSchema({
  outputFormat: { type: 'string', enum: ['png', 'jpeg'], default: 'png' },
  background: { type: 'string', enum: ['auto', 'transparent', 'opaque'], default: 'auto' },
})
export const happyWanProperties = optionsSchema({
  taskType: { type: 'string', enum: happyWanTaskTypes, default: 'reference' },
  autoDuration: bool, returnLastFrame: bool,
  outputFormat: { type: 'string', enum: ['mp4', 'mov'], default: 'mp4' },
})
export const seedAudioProperties = optionsSchema({
  outputFormat: { type: 'string', enum: seedAudioFormats, default: 'wav' },
  sampleRate: { type: 'string', enum: seedAudioSampleRates, default: '44100' },
  ...Object.fromEntries(Object.entries(seedAudioControls).map(([key, [minimum, maximum]]) => [key, { type: 'integer', minimum, maximum, default: 0 }])),
})
const ownFields = (input, schema) => Object.fromEntries(Object.keys(schema).filter(key => input[key] !== undefined).map(key => [key, input[key]]))
const validateOptions = (value, schema) => {
  const options = value === undefined ? {} : value
  assertAllowedFields(options, Object.keys(schema.properties))
  return options
}
const validate = (fn) => {
  try { return fn() } catch (e) { if (e instanceof FlyError) throw e; inputInvalid(e.message) }
}
export const asWorkbenchRefs = refs => refs.map(ref => ({ ...ref, type: ref.mimeType ?? `${ref.mediaType}/placeholder` }))
export const newImageOptions = (input, out) => {
  const banana = ownFields(input, bananaProperties)
  if (out.model !== banana3Model && Object.keys(banana).length) inputInvalid('Banana 3 options require Banana 3.')
  if (out.model !== seedream55Model && input.seedream55 !== undefined) inputInvalid('Seedream 5.5 options require Seedream 5.5.')
  const svg = banana.banana3Mode === banana3SvgMode
  const refs = asWorkbenchRefs(out.references ?? [])
  const mode = svg ? banana3SvgMode : refs.length ? 'image-to-image' : 'text-to-image'
  if (out.model === banana3Model) {
    if (!svg && (banana.thinkingLevel !== undefined || banana.systemPrompt !== undefined)) inputInvalid('Thinking level and system prompt require SVG layering.')
    if (svg && (out.count ?? 1) !== 1) inputInvalid('SVG layering returns one SVG per request.')
    if (svg && (banana.enableWebSearch !== undefined || banana.enableImageSearch !== undefined)) inputInvalid('SVG layering does not accept search options.')
    validate(() => assertBanana3Input({ ...out, ...banana, promptText: out.presetId && !out.prompt ? 'preset' : out.prompt, mode, references: refs }))
    return { ...out, ...banana }
  }
  if (out.model === seedream55Model) {
    const seedream55 = validateOptions(input.seedream55, seedreamProperties)
    validate(() => assertSeedream55Input({ ...out, seedream55, promptText: out.presetId && !out.prompt ? 'preset' : out.prompt, mode, references: refs }))
    return { ...out, seedream55 }
  }
  return out
}

export const validateHappyWan = (input, selection) => {
  if (input.qfVideoMode !== undefined) inputInvalid('QF mode is not supported by HappyWan Standard.')
  if (input.duration !== undefined && input.duration !== 'auto' && !Number.isInteger(input.duration)) inputInvalid('HappyWan duration must be an integer or auto.')
  const references = validateReferences(input.references, { minimum: 1, maximum: 70, mediaTypes: ['image', 'video', 'audio'] })
  const options = validateOptions(input.happyWan, happyWanProperties)
  // The Workbench validator accepts metadata from persisted files. Here actual bytes and durations are checked before upload.
  const normalized = validate(() => validateHappyWanInput({ ...input, happyWan: options, promptText: input.prompt, references: asWorkbenchRefs(references) }))
  return { ...selection, references, ...(input.prompt == null ? {} : { prompt: input.prompt }), aspectRatio: normalized.aspectRatio,
    resolution: normalized.resolution, duration: normalized.duration, generateAudio: normalized.generateAudio, happyWan: normalized.happyWan }
}

export const validateSeedAudio = input => {
  assertAllowedFields(input, ['prompt', 'model', 'references', 'seedAudio'])
  if (input.model !== undefined && input.model !== seedAudioModel) inputInvalid(`Model must be ${seedAudioModel}.`)
  const prompt = requireText(input.prompt, 'Prompt')
  const references = validateReferences(input.references, { maximum: 6, mediaTypes: ['image', 'audio'] })
  const imageCount = references.filter(ref => ref.mediaType === 'image').length
  if (imageCount && references.length !== 1) inputInvalid('Use one image or up to six audio references; do not mix them.')
  const seedAudio = validateOptions(input.seedAudio, seedAudioProperties)
  return { model: seedAudioModel, prompt, references, seedAudio: validate(() => validateSeedAudioInput({ promptText: prompt, seedAudio })) }
}

export const checkPreparedHappyWan = (references, type) => {
  const error = getHappyWanReferenceError(asWorkbenchRefs(references), type)
  if (error) inputInvalid(error)
}
export const checkPreparedSeedAudio = references => {
  const error = getSeedAudioReferenceError(asWorkbenchRefs(references))
  if (error) inputInvalid(error)
}

export const newImageRequest = (input, uploaded, endpoints) => {
  const references = asWorkbenchRefs(uploaded)
  const mode = input.banana3Mode === banana3SvgMode ? banana3SvgMode : references.length ? 'image-to-image' : 'text-to-image'
  if (input.model === banana3Model) {
    const url = endpoints.image?.banana3?.[mode]
    const { aspectRatio = mode === banana3SvgMode ? '1:1' : undefined, resolution = mode === banana3SvgMode ? '1K' : '2K' } = input
    return { url, body: validate(() => buildBanana3Request({ ...input, mode, promptText: input.prompt, references, aspectRatio, resolution })) }
  }
  if (input.model === seedream55Model) {
    return { url: endpoints.image?.seedream55?.edit, body: validate(() => buildSeedream55Request({ ...input, mode, promptText: input.prompt, references })) }
  }
  return undefined
}

export { banana3Endpoints }
export const buildHappyWan = (input, refs) => ({
  ...(input.prompt?.trim() ? { prompt: input.prompt.trim() } : {}),
  ...Object.fromEntries(['image', 'video', 'audio'].map(type => [`${type}Urls`, refs.filter(ref => ref.mediaType === type).map(ref => ref.url)])),
  referenceTaskType: input.happyWan.taskType, aspectRatio: input.aspectRatio, resolution: input.resolution,
  duration: input.happyWan.autoDuration ? 'auto' : String(input.duration), audio: input.generateAudio,
  returnLastFrame: input.happyWan.returnLastFrame, outputFormat: input.happyWan.outputFormat, watermark: false,
})

export const buildSeedAudio = (input, refs) => ({
  prompt: input.prompt,
  ...(refs[0]?.mediaType === 'image' ? { imageUrl: refs[0].url } : refs.length ? { audioUrls: refs.map(ref => ref.url) } : {}),
  ...input.seedAudio,
})
