import { assertAllowedFields, inputInvalid, validateReferences } from '../input-validation.mjs'
import { buildG26Request, g26Model, g26Schema } from './gpt-image-26.mjs'
import { buildSeedance26Body, seedance26Mode, seedance26Model } from './seedance26.mjs'

export { g26Model, g26Schema, seedance26Model }
const bool = { type: 'boolean' }
export const seedanceOptions = {
  type: 'object', additionalProperties: false, properties: {
    webSearch: bool, realPersonMode: bool, returnLastFrame: bool,
    conversionSlots: { type: 'array', items: { type: 'string' }, minItems: 1 },
    bitrateMode: { enum: ['standard', 'high'] }, seed: { type: 'integer', minimum: -1, maximum: 2147483647 },
    outputFormat: { enum: ['mp4', 'mov'] }, omniReferenceTaskType: { enum: ['auto', 'reference', 'edit', 'extend'] },
  },
}
const refs = items => items.map(item => ({ ...item, type: item.mimeType ?? item.mediaType + '/reference', url: item.url ?? 'local' }))
function validate(fn) {
  try { return fn() } catch (error) { inputInvalid(error.message) }
}
export function image26Request(input, items = []) {
  const mode = items.length ? 'image-to-image' : 'text-to-image'
  const body = validate(() => buildG26Request({ ...input, mode, promptText: input.prompt, references: refs(items) }))
  return { mode, body }
}
export function video26Request(input, items) {
  const uploadedReferences = refs(items)
  const mode = seedance26Mode(uploadedReferences, input)
  if (mode !== 'text-to-video' && input.seedance26?.webSearch !== undefined) inputInvalid('Web search requires text mode.')
  if (mode === 'text-to-video' && (input.seedance26?.conversionSlots !== undefined || input.seedance26?.realPersonMode !== undefined)) inputInvalid('Person options require visual references.')
  const body = validate(() => buildSeedance26Body({ ...input, mode, promptText: input.prompt, uploadedReferences }))
  return { mode, body }
}
export function validateVideo26(input, selection) {
  if (input.happyWan !== undefined || input.qfVideoMode !== undefined) inputInvalid('Incompatible video options.')
  const seedance26 = input.seedance26 === undefined ? {} : input.seedance26
  assertAllowedFields(seedance26, Object.keys(seedanceOptions.properties))
  if (input.prompt !== undefined && typeof input.prompt !== 'string') inputInvalid('Prompt must be text.')
  if (input.duration !== undefined && !Number.isInteger(input.duration)) inputInvalid('Use -1 or 4–30 seconds.')
  const references = validateReferences(input.references, { minimum: 0, maximum: 50 })
  const { body } = video26Request({ ...input, seedance26 }, references)
  return { ...selection, seedance26, references, ...(body.prompt ? { prompt: body.prompt } : {}),
    resolution: body.resolution, aspectRatio: body.ratio, duration: Number(body.duration), generateAudio: body.generateAudio }
}
