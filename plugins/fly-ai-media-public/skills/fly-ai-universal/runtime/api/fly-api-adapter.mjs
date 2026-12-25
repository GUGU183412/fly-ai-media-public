import { seedance26Model, video26Request, g26Model, image26Request } from './workbench-040/models.mjs'
import { FlyError } from '../core/errors.mjs'
import sharp from 'sharp'
import { composeImageOperation } from '../media/image-compositor.mjs'
import { inspectMedia } from '../media/media-inspection.mjs'
import { createReferenceStore } from '../storage/reference-store.mjs'
import { buildFlyApiAudioCloneRequest } from './fly-api-audio.mjs'
import { createFlyApiClient } from './fly-api-client.mjs'
import { flyApiEndpoints } from './fly-api-endpoints.mjs'
import {
  buildFlyApiImageRequest,
  resolveFlyApiImageEndpoint,
} from './fly-api-image.mjs'
import { buildMotionRequest } from './fly-api-motion.mjs'
import { buildMusicRequest, musicEndpoint, onlyMusicTracks } from './fly-api-music.mjs'
import { buildFlyApiImageOperationRequest } from './fly-api-image-operations.mjs'
import { buildQfVideoRequest } from './fly-api-qf-video.mjs'
import { createFlyApiUploader } from './fly-api-upload.mjs'
import {
  buildFlyApiVideoRequest,
  resolveFlyApiVideoEndpoint,
  resolveFlyApiVideoMode,
} from './fly-api-video.mjs'
import { buildImagePrompt, getMediaCapabilities, validateMediaInput } from './media-capabilities.mjs'
import { getPublicModelCatalog } from './media-model-catalog.mjs'
import { banana3SvgMode, happyWanModel, seedAudioModel, buildHappyWan, buildSeedAudio,
  newImageRequest, checkPreparedHappyWan, checkPreparedSeedAudio } from './workbench-037/models.mjs'
import { normalizeNewModelResult } from './workbench-037/results.mjs'

const implementedCapabilityNames = new Set([
  'fly.image.generate',
  'fly.image.edit',
  'fly.image.presets',
  'fly.video.generate',
  'fly.motion.clone',
  'fly.audio.clone',
  'fly.audio.generate',
  'fly.music.generate',
  'fly.image.decompose',
  'fly.image.cutout',
  'fly.image.upscale',
  'fly.image.erase',
  'fly.image.outpaint',
])
const capabilityDefinitions = getMediaCapabilities()
  .filter((definition) => implementedCapabilityNames.has(definition.name))
const imageReferenceLimits = getPublicModelCatalog().image.maxReferenceBytes

const encodeTaskIds = (taskIds) => taskIds.length === 1
  ? taskIds[0]
  : `group:${Buffer.from(JSON.stringify(taskIds)).toString('base64url')}`

const decodeTaskIds = (value) => {
  const taskId = String(value)
  if (!taskId.startsWith('group:')) return [taskId]
  try {
    const decoded = JSON.parse(Buffer.from(taskId.slice(6), 'base64url').toString('utf8'))
    if (
      Array.isArray(decoded) &&
      decoded.length > 0 &&
      decoded.every((item) => typeof item === 'string' && item)
    ) {
      return decoded
    }
  } catch {
    // Normalize malformed group identifiers below.
  }
  throw new FlyError('FLY_API_TASK_ID_INVALID', 'FLY API task identifier is invalid.', {
    statusCode: 400,
  })
}

const aggregateResults = (results) => {
  const assets = results.flatMap((result) => result.assets ?? [])
  if (results.some((result) => result.status === 'failed')) {
    return {
      status: 'failed',
      assets,
      error: results.find((result) => result.error)?.error,
    }
  }
  if (results.every((result) => result.status === 'cancelled')) {
    return { status: 'cancelled', assets }
  }
  if (results.every((result) => result.status === 'succeeded')) {
    return { status: 'succeeded', assets }
  }
  if (results.some((result) => result.status === 'running')) {
    return { status: 'running', assets }
  }
  return { status: 'queued', assets }
}

const isPreparedReference = (reference) =>
  reference &&
  typeof reference.path === 'string' &&
  typeof reference.mimeType === 'string' &&
  Number.isFinite(reference.size)

const toValidatableReference = (reference) => ({
  path: reference.path,
  mediaType: reference.mediaType,
  ...(reference.role === undefined ? {} : { role: reference.role }),
  ...(reference.name === undefined ? {} : { name: reference.name }),
})

const validatePreparedReferencesInput = (capability, input) => {
  const validated = validateMediaInput(capability, {
    ...input,
    references: input.references.map(toValidatableReference),
  })
  return { ...validated, references: input.references }
}

const validatePreparedMedia = async (input, references, inspectMediaImpl) => {
  if (input.model === seedance26Model) {
    const inspected = []
    for (const ref of references) {
      if (ref.mediaType === 'image') inspected.push(ref)
      else {
        const { durationSeconds } = await inspectMediaImpl({ mediaPath: ref.path })
        if (!Number.isFinite(durationSeconds)) throw new FlyError('REFERENCE_DURATION_INVALID', 'Unknown media duration.')
        inspected.push({ ...ref, durationSeconds })
      }
    }
    video26Request(input, inspected)
    return
  }
  const imageLimit = imageReferenceLimits[input.model]
  if (imageLimit && references.some(ref => ref.size > imageLimit)) {
    throw new FlyError('REFERENCE_TOO_LARGE', `Each image reference must be at most ${imageLimit / 1024 ** 2} MB.`)
  }
  if (input.model === happyWanModel || input.model === seedAudioModel) {
    const check = refs => input.model === happyWanModel
      ? checkPreparedHappyWan(refs, input.happyWan.taskType) : checkPreparedSeedAudio(refs)
    check(references)
    const inspected = []
    for (const ref of references) {
      if (ref.mediaType !== 'image') {
        const metadata = await inspectMediaImpl({ mediaPath: ref.path })
        if (input.model === happyWanModel && ref.mediaType === 'video' &&
            !(metadata.framesPerSecond >= 24 && metadata.framesPerSecond <= 60)) {
          throw new FlyError('REFERENCE_FRAME_RATE_INVALID', 'HappyWan reference video requires a verifiable 24–60 fps frame rate.')
        }
        inspected.push({ ...ref, durationSeconds: metadata.durationSeconds })
      } else if (input.model === seedAudioModel) {
        const size = await sharp(ref.path).metadata().catch(() => { throw new FlyError('REFERENCE_MEDIA_INVALID', 'Reference image could not be inspected.') })
        const { width: pixelWidth, height: pixelHeight } = size.autoOrient ?? size
        if (!Number.isInteger(pixelWidth) || !Number.isInteger(pixelHeight)) throw new FlyError('REFERENCE_MEDIA_INVALID', 'Reference image dimensions could not be read.')
        inspected.push({ ...ref, pixelWidth, pixelHeight })
      } else inspected.push(ref)
    }
    check(inspected)
    return
  }
  if (input.model !== 'MiniMax H3') return
  const limits = { image: 30, video: 50, audio: 15 }
  for (const ref of references) {
    if (ref.size >= limits[ref.mediaType] * 1024 * 1024) throw new FlyError('REFERENCE_TOO_LARGE', 'A video generation reference exceeds the selected model size limit.')
    if (ref.mediaType !== 'image') {
      const metadata = await inspectMediaImpl({ mediaPath: ref.path })
      if (metadata.durationSeconds < 2 || metadata.durationSeconds > 15) throw new FlyError('REFERENCE_DURATION_INVALID', 'Video and audio references must be 2–15 seconds.')
    }
  }
}

export const createFlyApiAdapter = ({
  endpoints = flyApiEndpoints,
  fetchImpl = fetch,
  delayImpl,
  retryLimit,
  musicSubmitTimeoutMs,
  inspectMediaImpl = inspectMedia,
} = {}) => {
  const client = createFlyApiClient({
    queryUrl: endpoints.query,
    cancelUrl: endpoints.cancel,
    fetchImpl,
    ...(delayImpl ? { delayImpl } : {}),
    ...(retryLimit === undefined ? {} : { retryLimit }),
  })
  const uploader = createFlyApiUploader({
    uploadUrl: endpoints.upload,
    fetchImpl,
    ...(delayImpl ? { delayImpl } : {}),
    ...(retryLimit === undefined ? {} : { retryLimit }),
  })

  return {
    id: 'fly-api',
    requiresCredential: true,

    listCapabilities: () => structuredClone(capabilityDefinitions),
    runImmediate: ({ capability, input }) => validateMediaInput(capability, input),

    sanitizeInput(input) {
      const visit = (value) => {
        if (Array.isArray(value)) return value.map(visit)
        if (!value || typeof value !== 'object') return value
        return Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => key !== 'dataUrl')
            .map(([key, item]) => [key, visit(item)]),
        )
      }
      return visit(input)
    },

    async prepareInput({ taskId, capability, input, paths }) {
      if (capability === 'fly.music.generate' || (capability === 'fly.image.generate' && input?.presetId === undefined && input?.banana3Mode !== banana3SvgMode)) {
        return validateMediaInput(capability, input)
      }
      if (
        capability === 'fly.image.edit' &&
        input.references?.every(isPreparedReference)
      ) return input
      if (capability === 'fly.audio.clone' && isPreparedReference(input.voice)) return input
      if (
        ['fly.image.cutout', 'fly.image.upscale', 'fly.image.decompose'].includes(capability) &&
        isPreparedReference(input.source)
      ) return input
      if (
        ['fly.image.erase', 'fly.image.outpaint'].includes(capability) &&
        isPreparedReference(input.composite)
      ) return input

      const validated = validateMediaInput(capability, input)
      const referenceStore = createReferenceStore({
        referenceAssetsDir: paths.referenceAssetsDir,
        ...(imageReferenceLimits[validated.model] ? { maxReferenceBytes: imageReferenceLimits[validated.model] } : {}),
      })
      if (capability === 'fly.audio.clone') {
        const [voice] = await referenceStore.persist(taskId, [validated.voice])
        return { ...validated, voice }
      }
      if (capability === 'fly.motion.clone') {
        const [characterImage, motionVideo] = await referenceStore.persist(taskId, [validated.characterImage, validated.motionVideo])
        return { ...validated, characterImage, motionVideo }
      }
      if (['fly.image.cutout', 'fly.image.upscale', 'fly.image.decompose'].includes(capability)) {
        const [source] = await referenceStore.persist(taskId, [validated.source])
        return { ...validated, source }
      }
      if (['fly.image.erase', 'fly.image.outpaint'].includes(capability)) {
        if (validated.composite) {
          const [composite] = await referenceStore.persist(taskId, [validated.composite])
          return { composite }
        }
        const operation = capability.slice('fly.image.'.length)
        const localReferences = await referenceStore.persist(
          `${taskId}-sources`,
          operation === 'erase'
            ? [validated.source, validated.mask]
            : [validated.source],
        )
        const buffer = await composeImageOperation({
          operation,
          sourcePath: localReferences[0].path,
          ...(operation === 'erase' ? { maskPath: localReferences[1].path } : {}),
          ...(operation === 'outpaint' ? { canvas: validated.canvas } : {}),
        })
        const [composite] = await referenceStore.persist(taskId, [{
          buffer,
          mimeType: 'image/png',
          mediaType: 'image',
          name: `${operation}-composite.png`,
        }])
        return { composite }
      }
      const references = await referenceStore.persist(taskId, validated.references)
      // New models inspect persisted input at submission, including after a retry. Do not decode it twice.
      if (![happyWanModel, seedAudioModel, seedance26Model].includes(validated.model)) await validatePreparedMedia(validated, references, inspectMediaImpl)
      return { ...validated, references }
    },

    async submit({ capability, input, flyApiKey, idempotencyKey }) {
      if (!implementedCapabilityNames.has(capability) || capability === 'fly.image.presets') {
        throw new FlyError('CAPABILITY_NOT_FOUND', `Capability ${capability} is not available.`, {
          statusCode: 404,
        })
      }

      if (capability === 'fly.motion.clone') {
        const { characterImage, motionVideo } = input
        const validated = validateMediaInput(capability, {
          ...input,
          characterImage: isPreparedReference(characterImage) ? toValidatableReference(characterImage) : characterImage,
          motionVideo: isPreparedReference(motionVideo) ? toValidatableReference(motionVideo) : motionVideo,
        })
        if (![characterImage, motionVideo].every(isPreparedReference)) {
          throw new FlyError('INPUT_INVALID', 'Prepare the character and motion files first.')
        }
        const { durationSeconds } = await inspectMediaImpl({ mediaPath: motionVideo.path })
        if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 10) {
          throw new FlyError('REFERENCE_DURATION_INVALID', 'Motion video must be readable and no longer than 10 seconds.')
        }
        const uploaded = await uploader.upload(flyApiKey, [characterImage, motionVideo])
        return client.create({ url: endpoints.motion, flyApiKey, idempotencyKey,
          body: buildMotionRequest(uploaded, validated.duration) })
      }

      if (capability === 'fly.music.generate') {
        const validated = validateMediaInput(capability, input)
        return onlyMusicTracks(await client.createOnce({
          url: musicEndpoint(endpoints, validated), flyApiKey, idempotencyKey, body: buildMusicRequest(validated),
          timeoutMs: musicSubmitTimeoutMs,
        }))
      }

      if (capability === 'fly.video.generate' || capability === 'fly.audio.generate') {
        const validated = input.references?.every(isPreparedReference)
          ? validatePreparedReferencesInput(capability, input)
          : validateMediaInput(capability, input)
        await validatePreparedMedia(validated, validated.references, inspectMediaImpl)
        const uploaded = await uploader.upload(flyApiKey, validated.references)
        if (validated.model === seedance26Model) {
          const { mode, body } = video26Request(validated, uploaded)
          return normalizeNewModelResult(await client.create({ url: endpoints.video.seedance26[mode], flyApiKey, idempotencyKey, body }), validated)
        }
        if (validated.model === happyWanModel || capability === 'fly.audio.generate') {
          const audio = capability === 'fly.audio.generate'
          return normalizeNewModelResult(await client.create({
            url: audio ? endpoints.audio.generate : endpoints.video.happywan.reference,
            flyApiKey, idempotencyKey, body: audio ? buildSeedAudio(validated, uploaded) : buildHappyWan(validated, uploaded),
          }), validated)
        }
        const mode = validated.model === 'MiniMax H3 QF'
          ? { 'text-to-video': 'text', 'image-to-video': 'image', 'first-last-frame': 'frames' }[validated.qfVideoMode]
          : resolveFlyApiVideoMode(uploaded)
        const created = await client.create({
          url: resolveFlyApiVideoEndpoint({
            endpoints,
            profile: validated.profile,
            mode,
          }),
          flyApiKey,
          idempotencyKey,
          body: validated.model === 'MiniMax H3 QF' ? buildQfVideoRequest(validated, uploaded) : buildFlyApiVideoRequest(validated, mode, uploaded),
        })
        return created
      }

      if (capability === 'fly.audio.clone') {
        const validated = isPreparedReference(input.voice)
          ? input
          : validateMediaInput(capability, input)
        const [voice] = await uploader.upload(flyApiKey, [validated.voice])
        return client.create({
          url: endpoints.audio.clone,
          flyApiKey,
          idempotencyKey,
          body: buildFlyApiAudioCloneRequest({
            text: validated.text,
            voiceUrl: voice.url,
          }),
        })
      }

      if (capability.startsWith('fly.image.') && ![
        'fly.image.generate',
        'fly.image.edit',
      ].includes(capability)) {
        const operation = capability.slice('fly.image.'.length)
        const reference = ['erase', 'outpaint'].includes(operation)
          ? input.composite
          : input.source
        const validated = isPreparedReference(reference)
          ? input
          : validateMediaInput(capability, input)
        const preparedReference = ['erase', 'outpaint'].includes(operation)
          ? validated.composite
          : validated.source
        if (!preparedReference) {
          throw new FlyError(
            'IMAGE_COMPOSITE_REQUIRED',
            'This FLY API operation requires a precomposed PNG input.',
            { statusCode: 400 },
          )
        }
        const [uploaded] = await uploader.upload(flyApiKey, [preparedReference])
        const config = endpoints.operations?.[operation]
        return client.create({
          url: config?.url,
          flyApiKey,
          idempotencyKey,
          body: operation === 'decompose'
            ? { imageUrl: uploaded.url, resolution: validated.resolution ?? '1k', outputFormat: validated.outputFormat ?? 'jpeg', ...(validated.prompt ? { prompt: validated.prompt } : {}) }
            : buildFlyApiImageOperationRequest({ config, imageUrl: uploaded.url }),
        })
      }

      const validated = input.references?.every(isPreparedReference)
        ? validatePreparedReferencesInput(capability, input)
        : validateMediaInput(capability, input)
      await validatePreparedMedia(validated, validated.references ?? [], inspectMediaImpl)
      const editing = (validated.references?.length ?? 0) > 0
      const uploaded = editing
        ? await uploader.upload(flyApiKey, validated.references)
        : []
      const prompt = buildImagePrompt(validated)
      const g26 = validated.model === g26Model ? image26Request({ ...validated, prompt }, uploaded) : null
      const newRequest = g26 ? { url: endpoints.image.g26[g26.mode], body: g26.body } : newImageRequest({ ...validated, prompt }, uploaded, endpoints)
      const url = newRequest?.url ?? resolveFlyApiImageEndpoint({
        endpoints,
        profile: validated.profile,
        editing,
      })
      const count = validated.count ?? 1
      const taskIds = []
      const results = []

      for (let index = 0; index < count; index += 1) {
        const created = await client.create({
          url,
          flyApiKey,
          retry: !(validated.banana3Mode === banana3SvgMode || validated.enableWebSearch || validated.enableImageSearch),
          idempotencyKey: idempotencyKey ? `${idempotencyKey}:image:${index}` : undefined,
          body: newRequest?.body ?? buildFlyApiImageRequest(
            { ...validated, prompt },
            uploaded.map((reference) => reference.url),
          ),
        })
        taskIds.push(created.flyApiTaskId)
        results.push(normalizeNewModelResult(created, validated))
      }

      return {
        flyApiTaskId: encodeTaskIds(taskIds),
        ...aggregateResults(results),
      }
    },

    async poll({ flyApiTaskId, flyApiKey, capability, input }) {
      const results = await Promise.all(
        decodeTaskIds(flyApiTaskId).map((taskId) =>
          client.poll({ flyApiKey, flyApiTaskId: taskId }).then(result => normalizeNewModelResult(result, input))),
      )
      const result = aggregateResults(results)
      return capability === 'fly.music.generate' ? onlyMusicTracks(result) : result
    },

    async cancel({ flyApiTaskId, flyApiKey }) {
      const results = await Promise.all(
        decodeTaskIds(flyApiTaskId).map((taskId) =>
          client.cancel({ flyApiKey, flyApiTaskId: taskId })),
      )
      return aggregateResults(results)
    },
  }
}
