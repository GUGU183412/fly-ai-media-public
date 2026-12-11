import { inputInvalid } from './input-validation.mjs'
import { banana3Model, banana3AspectRatios, banana3MaxReferenceBytes } from './workbench-037/banana3.mjs'
import { seedream55Model, seedream55AspectRatios, seedream55MaxReferenceBytes } from './workbench-037/seedream55.mjs'
import { happyWanModel, happyWanAspectRatios, happyWanResolutions, happyWanDurations } from './workbench-037/happywan.mjs'

const imageModels = ['Banana 2', 'Banana 2.1', 'Banana pro', 'G-2.0', 'Flare', 'Sunburst', banana3Model, seedream55Model]
const videoModels = ['Seedance 2.0 Mini', 'Seedance 2.0', 'MiniMax H3', 'MiniMax H3 QF', happyWanModel]
const imageResolutions = ['1K', '2K', '4K']
const videoResolutions = ['480p', '720p', '1080p']
const videoDurations = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
const videoAspectRatios = ['adaptive', '16:9', '4:3', '1:1', '3:4', '9:16', '21:9']

const imageAspectRatios = {
  'Banana 2': [
    '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5',
    '21:9', '1:4', '4:1', '1:8', '8:1',
  ],
  'Banana pro': [
    '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5',
    '21:9',
  ],
  'G-2.0': [
    '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5',
    '21:9', '9:21', '2:1', '1:2', '3:1', '1:3',
  ],
}

for (const model of ['Flare', 'Sunburst']) {
  imageAspectRatios[model] = ['1:1', '2:3', '3:2', '4:5', '5:4', '4:3', '3:4', '16:9', '9:16', '21:9', '9:21', '2:1', '1:2', '3:1', '1:3']
}
imageAspectRatios['Banana 2.1'] = [...imageAspectRatios['Banana 2']]
imageAspectRatios[banana3Model] = [...banana3AspectRatios, 'original']
imageAspectRatios[seedream55Model] = [...seedream55AspectRatios, 'original']
const videoSettings = {
  'Seedance 2.0 Mini': { resolutions: videoResolutions, durations: videoDurations, aspectRatios: videoAspectRatios, defaultResolution: '720p' },
  'Seedance 2.0': { resolutions: videoResolutions, durations: videoDurations, aspectRatios: videoAspectRatios, defaultResolution: '720p' },
  'MiniMax H3': { resolutions: ['768P', '2K'], durations: videoDurations.slice(1), aspectRatios: videoAspectRatios, defaultResolution: '768P' },
  'MiniMax H3 QF': { resolutions: videoResolutions, durations: videoDurations.slice(1), aspectRatios: ['adaptive', '1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'], defaultResolution: '720p' },
  [happyWanModel]: { resolutions: happyWanResolutions, durations: [...happyWanDurations, 'auto'], aspectRatios: happyWanAspectRatios, defaultResolution: '720p' },
}

const modelProfiles = {
  image: {
    'Banana 2': 'fast',
    'Banana 2.1': 'banana21',
    [banana3Model]: 'banana3',
    [seedream55Model]: 'seedream55',
    'Banana pro': 'quality',
    'G-2.0': 'design',
    Flare: 'flare',
    Sunburst: 'sunburst',
  },
  video: {
    'Seedance 2.0 Mini': 'fast',
    'Seedance 2.0': 'quality',
    'MiniMax H3': 'h3',
    'MiniMax H3 QF': 'h3qf',
    [happyWanModel]: 'happywan',
  },
}

const profileModels = {
  image: {
    fast: 'Banana 2',
    banana21: 'Banana 2.1',
    banana3: banana3Model,
    seedream55: seedream55Model,
    quality: 'Banana pro',
    design: 'G-2.0',
    flare: 'Flare',
    sunburst: 'Sunburst',
  },
  video: {
    fast: 'Seedance 2.0 Mini',
    quality: 'Seedance 2.0',
    h3: 'MiniMax H3',
    h3qf: 'MiniMax H3 QF',
    happywan: happyWanModel,
  },
}

const catalog = {
  image: {
    models: imageModels,
    defaultModel: 'Banana 2',
    counts: [1, 2, 4, 6],
    maxReferences: { 'Banana 2': 6, 'Banana 2.1': 14, 'Banana pro': 6, 'G-2.0': 6, Flare: 10, Sunburst: 10, [banana3Model]: 14, [seedream55Model]: 10 },
    maxReferenceBytes: { 'Banana 2.1': 10 * 1024 ** 2, Flare: 50 * 1024 ** 2, Sunburst: 50 * 1024 ** 2, [banana3Model]: banana3MaxReferenceBytes, [seedream55Model]: seedream55MaxReferenceBytes },
    maxPromptLength: { 'Banana 2.1': 20000, Flare: 20000, Sunburst: 20000 },
    resolutions: imageResolutions,
    modelResolutions: { [banana3Model]: [...imageResolutions, '8K'], [seedream55Model]: ['1K', '1.5K', '2K', '4K'] },
    aspectRatios: imageAspectRatios,
  },
  video: {
    models: videoModels,
    defaultModel: 'MiniMax H3',
    settings: videoSettings,
    resolutions: [...videoResolutions, '768P', '2K'],
    durations: videoDurations,
    aspectRatios: videoAspectRatios,
  },
  audio: {
    models: ['Index TTS2', 'QF Audio Clone'],
    defaultModel: 'Index TTS2',
    minimumVoiceSeconds: 5,
    recommendedVoiceSeconds: [10, 30],
  },
}

const assertCatalogValue = (value, allowed, label) => {
  if (!allowed.includes(value)) {
    inputInvalid(`${label} must be one of: ${allowed.join(', ')}.`)
  }
  return value
}

export const getPublicModelCatalog = () => structuredClone(catalog)

export const resolvePublicMediaModel = (kind, { model, profile } = {}) => {
  const config = catalog[kind]
  const legacyProfiles = profileModels[kind]
  if (!config || !legacyProfiles) inputInvalid(`Media kind ${kind} is not supported.`)

  const resolvedModel = model ?? legacyProfiles[profile] ?? config.defaultModel
  assertCatalogValue(resolvedModel, config.models, 'Model')
  if (profile !== undefined && legacyProfiles[profile] === undefined) {
    inputInvalid(`Profile is not supported.`)
  }
  const resolvedProfile = modelProfiles[kind][resolvedModel]
  if (profile !== undefined && resolvedProfile !== profile) {
    inputInvalid('Model and legacy profile select different FLY API choices.')
  }
  return { model: resolvedModel, profile: resolvedProfile }
}

export const validateCatalogValue = assertCatalogValue
