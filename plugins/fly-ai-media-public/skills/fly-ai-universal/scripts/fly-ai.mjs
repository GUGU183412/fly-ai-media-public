import { readFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { routed } from '../runtime/core/route.mjs'
import { createBatchEngine } from '../runtime/core/batch-engine.mjs'
import { createBatchStore } from '../runtime/core/batch-store.mjs'
import { saveFlyApiCredential, saveMediaRoot } from '../runtime/core/config.mjs'
import { FlyError } from '../runtime/core/errors.mjs'

import { failureResult, successResult } from '../runtime/core/results.mjs'
import { createRuntimePaths } from '../runtime/storage/paths.mjs'
import { readSecretFromTerminal } from './read-secret.mjs'
import { readLineFromTerminal } from './read-line.mjs'

const commandError = (code, message) =>
  new FlyError(code, message, { statusCode: 400 })

const terminalTaskStatuses = new Set(['succeeded', 'failed', 'cancelled'])
const defaultDelay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds))

const requireValue = (argv, index, flag) => {
  const value = argv[index]
  if (!value || value.startsWith('--')) {
    throw commandError('COMMAND_ARGUMENT_REQUIRED', `${flag} requires a value.`)
  }
  return value
}

const parseRunArguments = async (argv, readTextFile) => {
  const capability = argv[1]
  if (!capability) {
    throw commandError('COMMAND_ARGUMENT_REQUIRED', 'run requires a capability name.')
  }

  let inputSource
  let inputText
  let idempotencyKey
  let wait = false

  for (let index = 2; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--input' || flag === '--input-json') {
      if (inputSource) {
        throw commandError(
          'COMMAND_INPUT_INVALID',
          'Use exactly one of --input or --input-json.',
        )
      }
      inputSource = flag
      inputText = requireValue(argv, index + 1, flag)
      index += 1
    } else if (flag === '--idempotency-key') {
      idempotencyKey = requireValue(argv, index + 1, flag)
      index += 1
    } else if (flag === '--wait') {
      wait = true
    } else {
      throw commandError('COMMAND_FLAG_UNKNOWN', `Unknown flag: ${flag}.`)
    }
  }

  if (!inputSource) {
    throw commandError(
      'COMMAND_INPUT_INVALID',
      'run requires --input <file> or --input-json <json>.',
    )
  }

  try {
    const source =
      inputSource === '--input' ? await readTextFile(inputText) : inputText
    return {
      capability,
      input: JSON.parse(source),
      options: { ...(idempotencyKey ? { idempotencyKey } : {}) },
      wait,
    }
  } catch (error) {
    if (error instanceof FlyError) throw error
    throw commandError('COMMAND_INPUT_INVALID', 'Command input must be valid JSON.')
  }
}

const parseBatchRunArguments = async (argv, readTextFile) => {
  let inputSource
  let inputText
  let idempotencyKey

  for (let index = 2; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--input' || flag === '--input-json') {
      if (inputSource) {
        throw commandError(
          'COMMAND_INPUT_INVALID',
          'Use exactly one of --input or --input-json.',
        )
      }
      inputSource = flag
      inputText = requireValue(argv, index + 1, flag)
      index += 1
    } else if (flag === '--idempotency-key') {
      idempotencyKey = requireValue(argv, index + 1, flag)
      index += 1
    } else {
      throw commandError('COMMAND_FLAG_UNKNOWN', `Unknown flag: ${flag}.`)
    }
  }

  if (!inputSource || !idempotencyKey) {
    throw commandError(
      'COMMAND_INPUT_INVALID',
      'batch run requires one input source and --idempotency-key <key>.',
    )
  }

  try {
    const source =
      inputSource === '--input' ? await readTextFile(inputText) : inputText
    const input = JSON.parse(source)
    return {
      jobs: input.jobs,
      idempotencyKey,
    }
  } catch (error) {
    if (error instanceof FlyError) throw error
    throw commandError('COMMAND_INPUT_INVALID', 'Command input must be valid JSON.')
  }
}

const waitForTask = async ({
  initialResult,
  runtime,
  delayImpl = defaultDelay,
  pollIntervalMs = 1_500,
  waitPollLimit = 30,
}) => {
  let result = initialResult
  for (
    let attempt = 0;
    result.ok &&
    !terminalTaskStatuses.has(result.status) &&
    attempt < waitPollLimit;
    attempt += 1
  ) {
    await delayImpl(pollIntervalMs)
    result = await runtime.pollTask(result.taskId)
  }
  return result
}

const getRuntime = async (dependencies) => {
  if (dependencies.runtime) return dependencies.runtime
  const env = dependencies.env ?? process.env
  const paths = createRuntimePaths({env})
  let loaded
  async function loadDirect(){
    try {
      const {createFlyRuntime} = await import('../runtime/core/runtime.mjs')
      const {createFlyApiAdapter} = await import('../runtime/api/fly-api-adapter.mjs')
      const options = dependencies.fetchImpl ? {fetchImpl: dependencies.fetchImpl} : {}
      return createFlyRuntime({env, flyApi: dependencies.flyApi ?? createFlyApiAdapter(options), ...options})
    } catch(e) {
      if (e.code==='ERR_MODULE_NOT_FOUND') throw commandError('DIRECT_DEPENDENCIES','Run npm ci --omit=dev --no-audit in fly-ai-universal for direct mode.')
      throw e
    }
  }
  const direct=()=>loaded??=loadDirect()
  return dependencies.flyApi ? direct() : routed({env,paths,direct,mode:dependencies.route})
}

const getBatchEngine = async (dependencies) => {
  if (dependencies.batchEngine) return dependencies.batchEngine
  const env = dependencies.env ?? process.env
  const runtime = await getRuntime(dependencies)
  const paths = createRuntimePaths({ env })
  return createBatchEngine({
    runtime,
    activeLimit: (dependencies.route || env.FLY_AI_ROUTE || 'auto').toLowerCase()==='direct' ? 15 : 4,
    batchStore: createBatchStore({ batchesDir: paths.batchesDir }),
  })
}

export const runCli = async (argv, dependencies = {}) => {
  const readTextFile = dependencies.readTextFile ?? ((filePath) => readFile(filePath, 'utf8'))

  try {
    if(argv[0]==='--route'){
      dependencies={...dependencies,route:requireValue(argv,1,'--route')}
      argv=argv.slice(2)
    }
    if(argv[0]==='route' && argv[1]==='status'){
      const runtime=await getRuntime(dependencies)
      return {result:successResult({output:await runtime.probe()}),exitCode:0}
    }
    if (argv[0] === 'onboard' && argv.length === 1) {
      const env = dependencies.env ?? process.env
      const paths = createRuntimePaths({ env })
      const readSecret = dependencies.readSecret ?? readSecretFromTerminal
      const output = await saveFlyApiCredential({
        credentialsFile: paths.credentialsFile,
        flyApiKey: await readSecret('Enter FLY API Key: '),
      })
      return {
        result: successResult({
          output: {
            ...output,
            flyApiKeyConfigured: true,
            credentialReady: true,
          },
        }),
        exitCode: 0,
      }
    }

    if (
      argv[0] === 'media-dir' &&
      argv[1] === 'configure' &&
      (
        argv.length === 2 ||
        (argv.length === 4 && argv[2] === '--path')
      )
    ) {
      const env = dependencies.env ?? process.env
      const paths = createRuntimePaths({ env })
      const readLine = dependencies.readLine ?? readLineFromTerminal
      const selectedPath = argv.length === 4
        ? requireValue(argv, 3, '--path')
        : await readLine('Choose FLY AI media directory: ')
      const output = await saveMediaRoot({
        configFile: paths.configFile,
        mediaRoot: selectedPath,
        platform: dependencies.platform ?? process.platform,
      })
      return { result: successResult({ output }), exitCode: 0 }
    }

    if (argv[0] === 'configure' && argv.length === 1) {
      const env = dependencies.env ?? process.env
      const paths = createRuntimePaths({ env })
      const readSecret = dependencies.readSecret ?? readSecretFromTerminal
      const output = await saveFlyApiCredential({
        credentialsFile: paths.credentialsFile,
        flyApiKey: await readSecret('Enter FLY API Key: '),
      })
      return {
        result: successResult({ output }),
        exitCode: 0,
      }
    }

    if (argv[0] === 'capabilities' && argv[1] === 'list' && argv.length === 2) {
      const runtime = await getRuntime(dependencies)
      return {
        result: successResult({
          output: { capabilities: runtime.listCapabilities() },
        }),
        exitCode: 0,
      }
    }

    if (argv[0] === 'system' && ['health', 'config-check'].includes(argv[1])) {
      const runtime = await getRuntime(dependencies)
      const result = await runtime.run(`fly.system.${argv[1]}`, {})
      return { result, exitCode: result.ok ? 0 : 1 }
    }

    if (argv[0] === 'run') {
      const parsed = await parseRunArguments(argv, readTextFile)
      const runtime = await getRuntime(dependencies)
      let result = await runtime.run(parsed.capability, parsed.input, parsed.options)
      if (parsed.wait) {
        result = await waitForTask({
          initialResult: result,
          runtime,
          delayImpl: dependencies.delayImpl,
          pollIntervalMs: dependencies.pollIntervalMs,
          waitPollLimit: dependencies.waitPollLimit,
        })
      }
      const terminalFailure = ['failed', 'cancelled'].includes(result.status)
      return { result, exitCode: result.ok && !terminalFailure ? 0 : 1 }
    }

    if (argv[0] === 'batch' && argv[1] === 'run') {
      const parsed = await parseBatchRunArguments(argv, readTextFile)
      const batchEngine = await getBatchEngine(dependencies)
      const created = await batchEngine.create(parsed)
      const result = await batchEngine.wait(created.batchId)
      return { result, exitCode: result.ok ? 0 : 1 }
    }

    if (
      argv[0] === 'batch' &&
      ['get', 'wait', 'cancel'].includes(argv[1]) &&
      argv.length === 3
    ) {
      const batchEngine = await getBatchEngine(dependencies)
      const result = await batchEngine[argv[1]](argv[2])
      return { result, exitCode: result.ok ? 0 : 1 }
    }

    if (
      argv[0] === 'task' &&
      ['get', 'poll', 'cancel'].includes(argv[1]) &&
      argv.length === 3
    ) {
      const runtime = await getRuntime(dependencies)
      const method = {
        get: 'getTask',
        poll: 'pollTask',
        cancel: 'cancelTask',
      }[argv[1]]
      const result = await runtime[method](argv[2])
      return { result, exitCode: result.ok ? 0 : 1 }
    }

    throw commandError('COMMAND_UNKNOWN', 'Unknown or incomplete FLY API command.')
  } catch (error) {
    return { result: failureResult(error), exitCode: 2 }
  }
}

const isDirectExecution = () => {
  if (!process.argv[1]) return false
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isDirectExecution()) {
  const { result, exitCode } = await runCli(process.argv.slice(2))
  process.stdout.write(`${JSON.stringify(result)}\n`)
  process.exitCode = exitCode
}
