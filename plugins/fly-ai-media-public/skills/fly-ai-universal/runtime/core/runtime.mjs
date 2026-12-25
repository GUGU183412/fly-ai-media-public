import { access, mkdir } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { assertFlyApiAdapter } from '../api/fly-api-contract.mjs'
import { createAssetStore } from '../storage/asset-store.mjs'
import { createRuntimePaths } from '../storage/paths.mjs'
import { loadConfiguration } from './config.mjs'
import { createCapabilityRegistry } from './capability-registry.mjs'
import { FlyError } from './errors.mjs'
import { failureResult, successResult } from './results.mjs'
import { registerSystemCapabilities } from './system-capabilities.mjs'
import { createTaskEngine } from './task-engine.mjs'
import { createTaskStore } from './task-store.mjs'

const terminalStatuses = new Set(['succeeded', 'failed', 'cancelled'])

const taskResult = (task) => {
  let output = task.intermediateAssets === undefined
    ? task.output
    : { ...(task.output ?? {}), intermediateAssets: task.intermediateAssets }
  if (task.error) output = { ...(output ?? {}), error: task.error }
  else if (task.capability === 'fly.music.generate' && task.musicSubmissionStarted && !task.flyApiTaskId) output = { code: 'MUSIC_SUBMISSION_UNCONFIRMED' }
  return successResult({
    taskId: task.id,
    status: task.status,
    assets: task.assets ?? [],
    ...(output === undefined ? {} : { output }),
  })
}

const ensureWritable = async (directoryPath) => {
  await mkdir(directoryPath, { recursive: true })
  await access(directoryPath, constants.W_OK)
  return true
}

export const createFlyRuntime = async ({
  dataRoot,
  mediaRoot,
  flyApi,
  env = process.env,
  localConfig,
  fetchImpl = fetch,
} = {}) => {
  const adapter = assertFlyApiAdapter(flyApi)
  const basePaths = createRuntimePaths({
    env: {
      ...env,
      ...(dataRoot ? { FLY_AI_DATA_DIR: dataRoot } : {}),
    },
    mediaRoot,
  })
  const configuration = await loadConfiguration({
    env: {
      ...env,
      ...(dataRoot ? { FLY_AI_DATA_DIR: dataRoot } : {}),
      ...(mediaRoot ? { FLY_AI_MEDIA_DIR: mediaRoot } : {}),
    },
    localConfig,
    paths: basePaths,
  })
  const paths = configuration.paths
  const registry = createCapabilityRegistry()
  const taskEngine = createTaskEngine({
    taskStore: createTaskStore({ tasksDir: paths.tasksDir }),
  })
  const assetStore = createAssetStore({
    generatedAssetsDir: paths.generatedAssetsDir,
    historyDir: paths.historyDir,
    fetchImpl,
  })

  registerSystemCapabilities(registry, {
    runtimeVersion: '0.1.0',
    paths,
    configuration,
    checkWritable: ensureWritable,
  })

  for (const capability of adapter.listCapabilities()) {
    registry.register(capability, async ({ input, traceId, idempotencyKey }) =>
      capability.execution === 'immediate' && adapter.runImmediate
        ? adapter.runImmediate({ capability: capability.name, input })
        : adapter.submit({
          capability: capability.name,
          input,
          flyApiKey: configuration.credentials.flyApiKey,
          traceId,
          idempotencyKey,
        }),
    )
  }

  const MUSIC = 'fly.music.generate'
  const unconfirmedMusic = (taskId) => new FlyError('MUSIC_SUBMISSION_UNCONFIRMED',
    'FLY API music submission has no confirmed remote task ID. Do not submit again until the original request is reconciled.',
    { statusCode: 502, details: { taskId } })

  const completeTask = async (task, apiResult) => {
    let activeTask = task
    if (activeTask.status === 'queued') {
      activeTask = await taskEngine.transition(activeTask.id, 'running')
    }
    let assets
    if (activeTask.capability === MUSIC) {
      const sources = apiResult.assets ?? []
      if (sources.length < (activeTask.musicExpectedTracks ?? 0)) {
        return taskEngine.transition(activeTask.id, 'running', {
          output: { downloadPending: true, code: 'MUSIC_TRACKS_INCOMPLETE' },
        })
      }
      if (!sources.length) {
        return taskEngine.transition(activeTask.id, 'failed', {
          error: { code: 'MUSIC_NO_AUDIO', message: 'FLY API music task returned no playable audio.', retryable: false },
        })
      }
      if (activeTask.musicExpectedTracks === undefined) {
        activeTask = await taskEngine.transition(activeTask.id, 'running', { musicExpectedTracks: sources.length })
      }
      const progress = { ...activeTask.musicDownloads }
      try {
        assets = await assetStore.persist(activeTask.id, sources, {
          previous: progress,
          async onAsset(key, asset) {
            progress[key] = asset
            await taskEngine.transition(activeTask.id, 'running', { musicDownloads: progress })
          },
        })
      } catch (error) {
        if (!(error instanceof FlyError) || !error.retryable) throw error
        // Keep the original task and completed tracks recoverable, including an immediate remote success.
        return taskEngine.transition(activeTask.id, 'running', {
          output: { downloadPending: true, code: error.code, savedTracks: Object.values(progress).length },
        })
      }
    } else {
      try {
        assets = await assetStore.persist(activeTask.id, apiResult.assets ?? [])
      } catch (error) {
        if (activeTask.input?.banana3Mode !== 'svg-layering' || !['INVALID_SVG_RESULT', 'ASSET_TOO_LARGE'].includes(error?.code)) throw error
        return taskEngine.transition(activeTask.id, 'failed', { error: failureResult(error, configuration.credentialValues).error })
      }
    }
    return taskEngine.transition(activeTask.id, 'succeeded', {
      assets,
      output: apiResult.output,
      ...(activeTask.capability === MUSIC ? { musicDownloads: undefined } : {}),
    })
  }

  const assertMediaReady = async () => {
    if (!paths.mediaRoot) {
      throw new FlyError(
        'MEDIA_ROOT_MISSING',
        'Run node scripts/fly-ai.mjs onboard before generating FLY AI media.',
        { statusCode: 400 },
      )
    }
    try {
      await ensureWritable(paths.mediaRoot)
    } catch (error) {
      throw new FlyError(
        error?.code === 'EACCES'
          ? 'MEDIA_ROOT_NOT_WRITABLE'
          : 'MEDIA_ROOT_UNAVAILABLE',
        'The configured FLY AI media directory is unavailable. Run node scripts/fly-ai.mjs media-dir configure.',
        { statusCode: 400, cause: error },
      )
    }
  }

  return {
    listCapabilities: () => registry.list(),

    async run(capabilityName, input, { idempotencyKey } = {}) {
      try {
        const capability = registry.get(capabilityName)
        if (!capability) {
          throw new FlyError(
            'CAPABILITY_NOT_FOUND',
            `Capability ${capabilityName} is not available.`,
            { statusCode: 404 },
          )
        }

        if (capability.execution === 'immediate') {
          const output = await capability.executor({ input })
          return successResult({ output })
        }

        await assertMediaReady()
        if (capabilityName === MUSIC && !String(idempotencyKey ?? '').trim()) {
          throw new FlyError('MUSIC_IDEMPOTENCY_REQUIRED', 'Music submission requires an idempotency key.', { statusCode: 400 })
        }
        const storedInput = typeof adapter.sanitizeInput === 'function'
          ? adapter.sanitizeInput(input)
          : input
        let task = await taskEngine.create({
          capability: capabilityName,
          input: storedInput,
          idempotencyKey,
        })
        if (task.flyApiTaskId || terminalStatuses.has(task.status)) return taskResult(task)
        if (adapter.requiresCredential !== false && !configuration.credentials.flyApiKey) {
          throw new FlyError(
            'FLY_API_KEY_MISSING',
            'Run node scripts/fly-ai.mjs configure before using paid FLY API capabilities.',
            { statusCode: 401 },
          )
        }

        const submissionInput = typeof adapter.prepareInput === 'function'
          ? await adapter.prepareInput({
            taskId: task.id,
            capability: capabilityName,
            input,
            paths,
          })
          : input
        if (capabilityName !== MUSIC && (submissionInput !== input || storedInput !== input)) {
          task = await taskEngine.transition(task.id, task.status, {
            input: submissionInput,
          })
        }

        if (capabilityName === MUSIC) {
          const claim = await taskEngine.claimMusicSubmission(task.id)
          task = claim.task
          if (task.flyApiTaskId || terminalStatuses.has(task.status)) return taskResult(task)
          if (!claim.claimed) throw unconfirmedMusic(task.id)
        }
        let apiResult
        try {
          apiResult = await capability.executor({
            input: submissionInput,
            traceId: randomUUID(),
            idempotencyKey: task.idempotencyHash ?? task.id,
          })
        } catch (error) {
          if (capabilityName === MUSIC && error?.code === 'MUSIC_SUBMISSION_UNCONFIRMED') throw unconfirmedMusic(task.id)
          if (capabilityName === MUSIC) {
            await taskEngine.transition(task.id, 'failed', { error: failureResult(error, configuration.credentialValues).error })
          }
          throw error
        }
        task = await taskEngine.recordSubmission(task.id, {
          flyApiTaskId: apiResult.flyApiTaskId,
          adapterState: apiResult.adapterState,
        })
        task = await taskEngine.transition(task.id, 'queued')
        if (apiResult.status === 'succeeded') {
          task = await completeTask(task, apiResult)
        } else if (['failed', 'cancelled'].includes(apiResult.status)) {
          task = await taskEngine.transition(task.id, apiResult.status, { error: apiResult.error })
        }
        return taskResult(task)
      } catch (error) {
        return failureResult(error, configuration.credentialValues)
      }
    },

    async getTask(taskId) {
      try {
        return taskResult(await taskEngine.get(taskId))
      } catch (error) {
        return failureResult(error, configuration.credentialValues)
      }
    },

    async pollTask(taskId) {
      try {
        let task = await taskEngine.get(taskId)
        if (terminalStatuses.has(task.status)) return taskResult(task)
        if (task.capability === MUSIC && !task.flyApiTaskId) throw unconfirmedMusic(task.id)

        const apiResult = await adapter.poll({
          capability: task.capability,
          flyApiTaskId: task.flyApiTaskId,
          adapterState: task.adapterState,
          input: task.input,
          flyApiKey: configuration.credentials.flyApiKey,
          traceId: randomUUID(),
        })
        if (apiResult.flyApiTaskId && apiResult.flyApiTaskId !== task.flyApiTaskId) {
          task = await taskEngine.advanceSubmission(task.id, {
            expectedFlyApiTaskId: task.flyApiTaskId,
            flyApiTaskId: apiResult.flyApiTaskId,
            adapterState: apiResult.adapterState,
          })
          const intermediateAssets = await assetStore.persist(
            task.id,
            apiResult.intermediateAssets ?? [],
          )
          task = await taskEngine.transition(task.id, task.status, { intermediateAssets })
        }
        if (task.cancellationRequested && apiResult.flyApiTaskId) {
          await adapter.cancel({
            flyApiTaskId: task.flyApiTaskId,
            adapterState: task.adapterState,
            input: task.input,
            flyApiKey: configuration.credentials.flyApiKey,
            traceId: randomUUID(),
          })
          task = await taskEngine.transition(task.id, 'cancelled')
          return taskResult(task)
        }
        if (apiResult.status === 'succeeded') {
          task = await completeTask(task, apiResult)
        } else if (apiResult.status === 'running' && task.status === 'queued') {
          task = await taskEngine.transition(task.id, 'running')
        } else if (apiResult.status === 'failed') {
          if (
            task.capability !== MUSIC && apiResult.error?.code === 'FLY_API_SOURCE_INVALID' &&
            Number(task.recoveryCount || 0) < 1
          ) {
            const recovered = await adapter.submit({
              capability: task.capability,
              input: task.input,
              flyApiKey: configuration.credentials.flyApiKey,
              traceId: randomUUID(),
              idempotencyKey: `${task.idempotencyHash ?? task.id}:recovery:${Number(task.recoveryCount || 0) + 1}`,
            })
            task = await taskEngine.replaceSubmission(task.id, {
              flyApiTaskId: recovered.flyApiTaskId,
              reason: 'source-reference',
              maximumRecoveries: 1,
            })
            if (recovered.status === 'succeeded') {
              task = await completeTask(task, recovered)
            }
          } else {
            task = await taskEngine.transition(task.id, 'failed', {
              error: apiResult.error,
            })
          }
        } else if (apiResult.status === 'cancelled') {
          task = await taskEngine.transition(task.id, 'cancelled')
        }
        return taskResult(task)
      } catch (error) {
        return failureResult(error, configuration.credentialValues)
      }
    },

    async cancelTask(taskId) {
      try {
        let task = await taskEngine.get(taskId)
        if (terminalStatuses.has(task.status)) return taskResult(task)
        if (task.capability === MUSIC && !task.flyApiTaskId) {
          if (task.musicSubmissionStarted) throw unconfirmedMusic(task.id)
          return taskResult(await taskEngine.transition(taskId, 'cancelled'))
        }

        task = await taskEngine.requestCancellation(taskId)

        await adapter.cancel({
          flyApiTaskId: task.flyApiTaskId,
          adapterState: task.adapterState,
          input: task.input,
          flyApiKey: configuration.credentials.flyApiKey,
          traceId: randomUUID(),
        })
        return taskResult(await taskEngine.transition(task.id, 'cancelled'))
      } catch (error) {
        return failureResult(error, configuration.credentialValues)
      }
    },
  }
}
