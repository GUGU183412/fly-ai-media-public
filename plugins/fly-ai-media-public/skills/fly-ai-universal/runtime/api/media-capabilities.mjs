import { seedance26Model, seedanceOptions, validateVideo26, g26Model, g26Schema, image26Request } from './workbench-040/models.mjs'
import { FlyError } from '../core/errors.mjs'
import { musicProperties, validateMusic } from './fly-api-music.mjs'
import { compileImagePreset, getImagePreset, getImagePresetDefaults, getImagePresetInputError, imagePresets, portraitDimensions } from './image-presets-runtime.mjs'
import { banana3Model, banana3SvgMode, bananaProperties, seedream55Model, seedreamProperties, happyWanModel, happyWanProperties,
  seedAudioModel, seedAudioProperties, newImageOptions, validateHappyWan, validateSeedAudio } from './workbench-037/models.mjs'
import {
  assertAllowedFields,
  inputInvalid,
  optionalInteger,
  requireText,
  validateReference,
  validateReferences,
} from './input-validation.mjs'
import {
  getPublicModelCatalog,
  resolvePublicMediaModel,
  validateCatalogValue,
} from './media-model-catalog.mjs'

const catalog = getPublicModelCatalog()
const imageModel = { type: 'string', enum: catalog.image.models, default: catalog.image.defaultModel, description: 'Sunburst denotes GPT image 2.5 Sunburst. Use GPT image 2.6 Sunburst for new creative work. Unqualified GPT image 2.5 is CLI-only.' }
const imageResolutions = model => catalog.image.modelResolutions[model] ?? catalog.image.resolutions
const imageSpecificProperties = { ...bananaProperties, gptImage26: g26Schema, seedream55: seedreamProperties }

const referenceSchema = (mediaTypes) => ({
  type: 'object',
  additionalProperties: false,
  properties: {
    path: { type: 'string' },
    dataUrl: { type: 'string' },
    mediaType: { type: 'string', enum: mediaTypes },
    role: { type: 'string' },
    name: { type: 'string' },
  },
  required: ['mediaType'],
})
const imageReferences = { type: 'array', maxItems: Math.max(...Object.values(catalog.image.maxReferences)), items: referenceSchema(['image']) }
const portraitProperties = Object.fromEntries(portraitDimensions.map(({ id, options }) => [id, { type: 'string', enum: options }]))

const taskOutputSchema = {
  type: 'object',
  properties: {
    taskId: { type: 'string' },
    assets: { type: 'array' },
  },
}

const capability = (name, title, description, category, properties, required = []) => ({
  name,
  version: '1.0.0',
  title,
  description,
  category,
  execution: 'async',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    properties,
    ...(required.length ? { required } : {}),
  },
  outputSchema: taskOutputSchema,
  api: 'FLY API',
})

const definitions = [
  capability(
    'fly.image.generate',
    'Generate image',
    'Generate images through FLY API.',
    'image',
    {
      prompt: { type: 'string', minLength: 1 },
      model: imageModel,
      count: { type: 'integer', enum: catalog.image.counts, default: 1 },
      aspectRatio: { type: 'string' },
      resolution: { type: 'string', enum: ['1K', '1.5K', '2K', '4K', '8K'] },
      presetId: { type: 'string', enum: imagePresets.map(({ id }) => id) },
      references: imageReferences,
      portrait: { type: 'object', properties: portraitProperties, additionalProperties: false },
      ...imageSpecificProperties,
    },
  ),
  capability(
    'fly.image.edit',
    'Edit image',
    'Edit reference images through FLY API.',
    'image',
    {
      prompt: { type: 'string', minLength: 1 },
      model: imageModel,
      references: {
        ...imageReferences,
        minItems: 1,
      },
      aspectRatio: { type: 'string' },
      resolution: { type: 'string' },
      ...imageSpecificProperties,
    },
    ['prompt', 'references'],
  ),
  ...['cutout', 'upscale'].map((operation) =>
    capability(
      `fly.image.${operation}`,
      `${operation[0].toUpperCase()}${operation.slice(1)} image`,
      `Process an image through FLY API ${operation}.`,
      'image',
      { source: referenceSchema(['image']) },
      ['source'],
    )),
  capability(
    'fly.image.erase',
    'Erase image region',
    'Erase a masked image region through FLY API.',
    'image',
    {
      source: referenceSchema(['image']),
      mask: referenceSchema(['image']),
      composite: referenceSchema(['image']),
    },
  ),
  capability(
    'fly.image.outpaint',
    'Outpaint image',
    'Expand an image canvas through FLY API.',
    'image',
    {
      source: referenceSchema(['image']),
      composite: referenceSchema(['image']),
      canvas: {
        type: 'object',
        additionalProperties: false,
        properties: {
          width: { type: 'integer', minimum: 1 },
          height: { type: 'integer', minimum: 1 },
          x: { type: 'integer' },
          y: { type: 'integer' },
        },
        required: ['width', 'height', 'x', 'y'],
      },
    },
  ),
  capability(
    'fly.video.generate',
    'Generate video',
    'Generate video through FLY API.',
    'video',
    {
      prompt: { type: 'string', minLength: 1 },
      model: { type: 'string', enum: catalog.video.models, default: catalog.video.defaultModel },
      references: {
        type: 'array',
        maxItems: 70,
        items: referenceSchema(['image', 'video', 'audio']),
      },
      aspectRatio: { type: 'string', enum: catalog.video.aspectRatios, default: 'adaptive' },
      resolution: { type: 'string', enum: catalog.video.resolutions, default: '768P' },
      duration: { enum: [...catalog.video.settings[happyWanModel].durations, -1], default: 5 },
      generateAudio: { type: 'boolean' },
      qfVideoMode: { type: 'string', enum: ['text-to-video', 'image-to-video', 'first-last-frame'] },
      happyWan: happyWanProperties, seedance26: seedanceOptions,
    },
  ),
  capability(
    'fly.audio.clone',
    'Clone voice',
    'Generate spoken audio from a voice reference through FLY API.',
    'audio',
    {
      text: { type: 'string', minLength: 1 },
      model: { type: 'string', enum: catalog.audio.models, default: catalog.audio.defaultModel },
      voice: referenceSchema(['audio']),
    },
    ['text', 'voice'],
  ),
  capability('fly.motion.clone', 'Transfer motion', 'H3 QF: one character image and one motion video up to 10 seconds. Original ratio, 720p.', 'video', {
    model: { type: 'string', enum: ['H3 QF'], default: 'H3 QF' },
    characterImage: referenceSchema(['image']), motionVideo: referenceSchema(['video']),
    duration: { type: 'integer', minimum: 1, default: 5 },
  }, ['characterImage', 'motionVideo']),
  capability('fly.music.generate', 'Generate music', 'Suno V6: description with optional instrumental, or custom lyrics. Suno V5.5: custom lyrics only.', 'audio',
    musicProperties),
  capability('fly.audio.generate', 'Generate spoken audio', 'Create spoken audio from language, speaker and delivery instructions.', 'audio', {
    prompt: { type: 'string', minLength: 1 }, model: { type: 'string', enum: [seedAudioModel], default: seedAudioModel },
    references: { type: 'array', maxItems: 6, items: referenceSchema(['image', 'audio']) }, seedAudio: seedAudioProperties,
  }, ['prompt']),
  {
    ...capability('fly.image.presets', 'List image presets', 'List local image presets and their input requirements. No media generation.', 'image', {}),
    execution: 'immediate',
    outputSchema: { type: 'object', properties: { presets: { type: 'array' }, portraitDimensions: { type: 'array' } } },
  },
]

const checkedPrompt = (value, model) => {
  const text = requireText(value, 'Prompt')
  const maximum = catalog.image.maxPromptLength[model] ?? (model === 'MiniMax H3' ? 20480 : Infinity)
  if ((model === g26Model ? Array.from(text).length : text.length) > maximum) inputInvalid(`Prompt exceeds ${maximum} characters for ${model}.`)
  return text
}

definitions.push(capability(
  'fly.image.decompose', 'Decompose image into layers',
  'Return a base image followed by transparent image layers through FLY API.', 'image',
  { source: referenceSchema(['image']), prompt: { type: 'string', maxLength: 2000 },
    resolution: { type: 'string', enum: ['auto', '1k', '1.5k', '2k'], default: '1k' },
    outputFormat: { type: 'string', enum: ['jpeg', 'png'], default: 'jpeg' } },
  ['source'],
))

// Advertise the same model-specific constraints that the local validator enforces.
definitions.find(item => item.name === 'fly.music.generate').inputSchema.oneOf = [
  { required: ['model', 'description'], properties: { model: { const: 'Suno V6' }, title: false, lyrics: false, tags: false } },
  { required: ['title', 'lyrics', 'tags'], properties: { description: false, instrumental: false } },
]
const videoSchema = definitions.find(item => item.name === 'fly.video.generate').inputSchema
videoSchema.properties.aspectRatio.enum = [...new Set(Object.values(catalog.video.settings).flatMap(item => item.aspectRatios))]
delete videoSchema.properties.resolution.default
videoSchema.allOf = Object.entries(catalog.video.settings).map(([model, config]) => ({
  if: { properties: { model: { const: model } }, required: ['model'] },
  then: {
    properties: {
      resolution: { enum: config.resolutions, default: config.defaultResolution },
      duration: { enum: config.durations },
      aspectRatio: { enum: config.aspectRatios },
      ...(!model.startsWith('MiniMax H3') ? { generateAudio: { type: 'boolean', default: true } } : {}),
      references: model === 'MiniMax H3 QF' ? { maxItems: 2, items: referenceSchema(['image']) } :
        model === seedance26Model ? { maxItems: 50 } : model === happyWanModel ? { minItems: 1, maxItems: 70 } : { maxItems: 15 },
    },
    required: model === seedance26Model ? [] : model === happyWanModel ? ['references'] : ['prompt'],
    ...(model.startsWith('MiniMax H3') ? { not: { required: ['generateAudio'] } } : {}),
  },
}))
videoSchema.allOf.push({ if: { not: { required: ['model'] } }, then: { required: ['prompt'], properties: { references: { maxItems: 15 } } } })
const imageConstraints = Object.entries(catalog.image.maxReferences).map(([model, maximum]) => ({
    if: { properties: { model: { const: model } }, required: ['model'] },
    then: { properties: { references: { maxItems: maximum, ...(model === seedream55Model ? { minItems: 1 } : {}) }, aspectRatio: { enum: catalog.image.aspectRatios[model] },
      resolution: { enum: imageResolutions(model) },
      ...(catalog.image.maxPromptLength[model] ? { prompt: { maxLength: catalog.image.maxPromptLength[model] } } : {}) } },
  }))
definitions.find(item => item.name === 'fly.image.edit').inputSchema.allOf = imageConstraints
const generateSchema = definitions.find(item => item.name === 'fly.image.generate').inputSchema
generateSchema.anyOf = [{ required: ['prompt'] }, { required: ['presetId'] }]
generateSchema.dependentRequired = { portrait: ['presetId'] }
generateSchema.allOf = [...imageConstraints, {
  if: { not: { required: ['presetId'] }, properties: { model: { const: banana3Model }, banana3Mode: { const: banana3SvgMode } }, required: ['model', 'banana3Mode'] },
  then: { required: ['prompt'] }, else: { dependentRequired: { references: ['presetId'] } },
}, { if: { properties: { model: { const: seedream55Model } }, required: ['model'] }, then: { required: ['presetId', 'references'] } }]

const imageOutputSpec = (input, model, defaults = {}) => {
  const aspectRatio = input.aspectRatio === undefined ? defaults.aspectRatio : input.aspectRatio
  const resolution = input.resolution === undefined ? defaults.resolution : input.resolution
  return {
    ...(aspectRatio === undefined ? {} : {
      aspectRatio: validateCatalogValue(requireText(aspectRatio, 'Aspect ratio'), catalog.image.aspectRatios[model], 'Aspect ratio'),
    }),
    ...(resolution === undefined ? {} : {
      resolution: validateCatalogValue(requireText(resolution, 'Resolution').replace(/\s+(标准|高清|超清)$/u, ''), imageResolutions(model), 'Resolution'),
    }),
  }
}

export const catalogImagePresets = (input) => {
  assertAllowedFields(input, [])
  return {
    presets: imagePresets.map(({ id, title, category, requirement, description, aspectRatio, resolution }) =>
      ({ id, title, category, requirement, description, aspectRatio, resolution })),
    portraitDimensions: structuredClone(portraitDimensions),
  }
}

export const buildImagePrompt = (input) => input.presetId === undefined ? input.prompt : checkedPrompt(compileImagePreset({
  selection: { id: input.presetId, portrait: input.portrait },
  text: input.prompt ?? '', imageCount: input.references?.length ?? 0, aspectRatio: input.aspectRatio ?? '1:1',
}), input.model)

function checkedImageOptions(input, result) {
  const out = newImageOptions(input, result)
  if (out.model !== g26Model) {
    if (input.gptImage26 !== undefined) inputInvalid('GPT image 2.6 options require GPT image 2.6 Sunburst.')
    return out
  }
  const gptImage26 = input.gptImage26 === undefined ? {} : input.gptImage26
  image26Request({ ...out, prompt: buildImagePrompt(out), gptImage26 }, out.references)
  return { ...out, gptImage26 }
}

const validators = {
  'fly.image.generate': (input) => {
    assertAllowedFields(input, ['prompt', 'model', 'profile', 'count', 'aspectRatio', 'resolution', 'presetId', 'references', 'portrait', ...Object.keys(imageSpecificProperties)])
    const selection = resolvePublicMediaModel('image', input)
    const count = optionalInteger(input.count, {
      fallback: 1,
      minimum: 1,
      maximum: 6,
      label: 'Count',
    })
    validateCatalogValue(count, catalog.image.counts, 'Count')
    if (input.presetId === undefined) {
      const svg = selection.model === banana3Model && input.banana3Mode === banana3SvgMode
      if ((!svg && input.references !== undefined) || input.portrait !== undefined) inputInvalid('Preset options require presetId. Use fly.image.edit for ordinary reference editing.')
      return checkedImageOptions(input, { prompt: checkedPrompt(input.prompt, selection.model), ...selection, count,
        ...(svg ? { references: validateReferences(input.references, { maximum: catalog.image.maxReferences[banana3Model], mediaTypes: ['image'] }) } : {}),
        ...imageOutputSpec(input, selection.model) })
    }
    if (input.banana3Mode === banana3SvgMode) inputInvalid('SVG layering cannot be combined with an image preset.')
    const preset = getImagePreset(input.presetId)
    if (!preset) inputInvalid('Image preset is unavailable. Query fly.image.presets first.')
    const references = validateReferences(input.references, { maximum: catalog.image.maxReferences[selection.model], mediaTypes: ['image'] })
    if (input.prompt !== undefined && typeof input.prompt !== 'string') inputInvalid('Prompt must be text.')
    const prompt = input.prompt?.trim() ?? ''
    const error = getImagePresetInputError(preset, prompt, references.length)
    if (error) inputInvalid(error)
    if (input.portrait !== undefined) {
      if (preset.id !== 'portrait_texture_adjustment') inputInvalid('Portrait settings are available only for portrait texture adjustment.')
      assertAllowedFields(input.portrait, Object.keys(portraitProperties))
      for (const [key, value] of Object.entries(input.portrait)) validateCatalogValue(value, portraitProperties[key].enum, key)
    }
    const result = {
      prompt, ...selection, count, presetId: preset.id, references,
      ...imageOutputSpec(input, selection.model, getImagePresetDefaults(preset, catalog.image.aspectRatios[selection.model], imageResolutions(selection.model))),
      ...(input.portrait === undefined ? {} : { portrait: structuredClone(input.portrait) }),
    }
    buildImagePrompt(result)
    return checkedImageOptions(input, result)
  },
  'fly.image.edit': (input) => {
    assertAllowedFields(input, ['prompt', 'model', 'profile', 'references', 'aspectRatio', 'resolution', ...Object.keys(imageSpecificProperties)])
    const selection = resolvePublicMediaModel('image', input)
    if (input.banana3Mode === banana3SvgMode) inputInvalid('Use fly.image.generate for SVG layering.')
    return checkedImageOptions(input, {
      prompt: checkedPrompt(input.prompt, selection.model),
      ...selection,
      references: validateReferences(input.references, {
        minimum: 1,
        maximum: catalog.image.maxReferences[selection.model],
        mediaTypes: ['image'],
      }),
      ...imageOutputSpec(input, selection.model),
    })
  },
  'fly.video.generate': (input) => {
    assertAllowedFields(input, ['prompt', 'model', 'profile', 'references', 'aspectRatio', 'resolution', 'duration', 'generateAudio', 'qfVideoMode', 'happyWan', 'seedance26'])
    const selection = resolvePublicMediaModel('video', input)
    if (selection.model === seedance26Model) return validateVideo26(input, selection)
    if (input.seedance26 !== undefined) inputInvalid('Seedance 2.6 options require Seedance 2.6.')
    if (selection.model === happyWanModel) return validateHappyWan(input, selection)
    if (input.happyWan !== undefined) inputInvalid('HappyWan options require HappyWan Standard.')
    const config = catalog.video.settings[selection.model]
    if (input.generateAudio !== undefined && typeof input.generateAudio !== 'boolean') inputInvalid('generateAudio must be a boolean.')
    if (selection.model.startsWith('MiniMax H3') && input.generateAudio !== undefined) inputInvalid('MiniMax H3 does not expose an audio toggle.')
    const references = validateReferences(input.references, { minimum: 0, maximum: 15, mediaTypes: ['image', 'video', 'audio'] })
    const counts = Object.fromEntries(['image', 'video', 'audio'].map(type => [type, references.filter(ref => ref.mediaType === type).length]))
    if (counts.image > 9 || counts.video > 3 || counts.audio > 3) inputInvalid('Video references allow up to 9 images, 3 videos, and 3 audio files.')
    let qfVideoMode
    let aspectRatio = input.aspectRatio ?? 'adaptive'
    if (selection.model === 'MiniMax H3 QF') {
      qfVideoMode = input.qfVideoMode ?? (counts.image === 0 ? 'text-to-video' : counts.image === 1 ? 'image-to-video' : 'first-last-frame')
      validateCatalogValue(qfVideoMode, ['text-to-video', 'image-to-video', 'first-last-frame'], 'Video mode')
      const expected = { 'text-to-video': 0, 'image-to-video': 1, 'first-last-frame': 2 }[qfVideoMode]
      if (references.length !== expected || counts.image !== expected) inputInvalid('QF video mode requires exactly 0, 1, or 2 image references respectively.')
      if (expected && aspectRatio !== 'adaptive') inputInvalid('QF image video uses adaptive aspect ratio.')
      if (!expected && aspectRatio === 'adaptive') aspectRatio = '16:9'
    } else if (input.qfVideoMode !== undefined) inputInvalid('qfVideoMode is supported only for MiniMax H3 QF.')
    return {
      prompt: checkedPrompt(input.prompt, selection.model), ...selection, references,
      duration: validateCatalogValue(input.duration ?? 5, config.durations, 'Duration'),
      aspectRatio: validateCatalogValue(aspectRatio, config.aspectRatios, 'Aspect ratio'),
      resolution: validateCatalogValue(input.resolution ?? config.defaultResolution, config.resolutions, 'Resolution'),
      ...(selection.model.startsWith('MiniMax H3') ? {} : { generateAudio: input.generateAudio ?? true }),
      ...(qfVideoMode ? { qfVideoMode } : {}),
    }
  },
  'fly.audio.clone': (input) => {
    assertAllowedFields(input, ['text', 'model', 'voice'])
    return {
      text: requireText(input.text, 'Text'),
      model: validateCatalogValue(input.model === 'QF Audio Clone' ? catalog.audio.defaultModel : input.model ?? catalog.audio.defaultModel, catalog.audio.models, 'Model'),
      voice: validateReference(input.voice, { label: 'Voice', mediaTypes: ['audio'] }),
    }
  },
  'fly.motion.clone': input => {
    assertAllowedFields(input, ['model', 'characterImage', 'motionVideo', 'duration'])
    if (input.model !== undefined && input.model !== 'H3 QF') inputInvalid('Motion transfer requires H3 QF.')
    if (input.duration !== undefined && (!Number.isSafeInteger(input.duration) || input.duration < 1)) inputInvalid('Duration must be a positive integer.')
    return {
      model: 'H3 QF', duration: input.duration ?? 5,
      characterImage: validateReference(input.characterImage, { label: 'Character', mediaTypes: ['image'] }),
      motionVideo: validateReference(input.motionVideo, { label: 'Motion', mediaTypes: ['video'] }),
    }
  },
  'fly.music.generate': validateMusic,
  'fly.audio.generate': validateSeedAudio,
  'fly.image.presets': catalogImagePresets,
  'fly.image.decompose': (input) => {
    assertAllowedFields(input, ['source', 'prompt', 'resolution', 'outputFormat'])
    if (input.prompt !== undefined && (typeof input.prompt !== 'string' || input.prompt.length > 2000)) inputInvalid('Layer prompt must be a string of at most 2000 characters.')
    return {
      source: validateReference(input.source, { mediaTypes: ['image'] }),
      ...(input.prompt?.trim() ? { prompt: input.prompt.trim() } : {}),
      resolution: validateCatalogValue(input.resolution ?? '1k', ['auto', '1k', '1.5k', '2k'], 'Resolution'),
      outputFormat: validateCatalogValue(input.outputFormat ?? 'jpeg', ['jpeg', 'png'], 'Output format'),
    }
  },
  'fly.image.cutout': (input) => validateSourceOperation(input),
  'fly.image.upscale': (input) => validateSourceOperation(input),
  'fly.image.erase': (input) => {
    assertAllowedFields(input, ['source', 'mask', 'composite'])
    if (input.composite) {
      return {
        composite: validateReference(input.composite, {
          label: 'Composite',
          mediaTypes: ['image'],
        }),
      }
    }
    return {
      source: validateReference(input.source, { label: 'Source', mediaTypes: ['image'] }),
      mask: validateReference(input.mask, { label: 'Mask', mediaTypes: ['image'] }),
    }
  },
  'fly.image.outpaint': (input) => {
    assertAllowedFields(input, ['source', 'canvas', 'composite'])
    if (input.composite) {
      return {
        composite: validateReference(input.composite, {
          label: 'Composite',
          mediaTypes: ['image'],
        }),
      }
    }
    const source = validateReference(input.source, { label: 'Source', mediaTypes: ['image'] })
    assertAllowedFields(input.canvas, ['width', 'height', 'x', 'y'])
    const { width, height, x, y } = input.canvas
    if (
      !Number.isInteger(width) ||
      width < 1 ||
      !Number.isInteger(height) ||
      height < 1 ||
      !Number.isInteger(x) ||
      !Number.isInteger(y)
    ) {
      inputInvalid('Canvas width, height, x, and y must be valid integers.')
    }
    return { source, canvas: { width, height, x, y } }
  },
}

function validateSourceOperation(input) {
  assertAllowedFields(input, ['source'])
  return {
    source: validateReference(input.source, { label: 'Source', mediaTypes: ['image'] }),
  }
}

export const getMediaCapabilities = () => structuredClone(definitions)

export const validateMediaInput = (capabilityName, input) => {
  const validator = validators[capabilityName]
  if (!validator) {
    throw new FlyError(
      'CAPABILITY_NOT_FOUND',
      `Capability ${capabilityName} is not available.`,
      { statusCode: 404 },
    )
  }
  return validator(input)
}
