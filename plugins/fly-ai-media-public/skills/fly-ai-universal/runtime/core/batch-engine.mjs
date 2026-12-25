import { createHash, randomUUID } from 'node:crypto'
import { FlyError, redactSecrets } from './errors.mjs'

const maximumActiveJobs = 15
const terminalStatuses = new Set(['succeeded', 'failed', 'cancelled'])

const hash = (value) =>
  createHash('sha256').update(String(value), 'utf8').digest('hex')

const aggregateStatus = (jobs) => {
  if (jobs.length > 0 && jobs.every((job) => job.status === 'cancelled')) {
    return 'cancelled'
  }
  if (jobs.length > 0 && jobs.every((job) => job.status === 'succeeded')) {
    return 'succeeded'
  }
  if (jobs.length > 0 && jobs.every((job) => terminalStatuses.has(job.status))) {
    return 'completed_with_errors'
  }
  if (jobs.some((job) => job.taskId)) return 'running'
  return 'pending'
}

const publicBatchResult = (batch) => ({
  ok: true,
  batchId: batch.id,
  status: batch.status,
  jobs: batch.jobs.map((job) => ({
    name: job.name,
    ...(job.taskId?{route:job.taskId.startsWith("app-")?"app":"direct"}:{}),
    ...(job.taskId ? { taskId: job.taskId } : {}),
    status: job.status,
    assets: job.assets ?? [],
    ...(job.error ? { error: job.error } : {}),
  })),
  warnings: batch.warnings ?? [],
})

const validateJobs = (jobs, capabilityNames) => {
  if (!Array.isArray(jobs) || jobs.length === 0) {
    throw new FlyError(
      'BATCH_INPUT_INVALID',
      'A batch requires at least one job.',
      { statusCode: 400 },
    )
  }
  const names = new Set()
  for (const job of jobs) {
    const name = typeof job?.name === 'string' ? job.name.trim() : ''
    if (!name || names.has(name) || !job.input || typeof job.input !== 'object') {
      throw new FlyError(
        'BATCH_INPUT_INVALID',
        'Batch job names must be unique and every job requires structured input.',
        { statusCode: 400 },
      )
    }
    if (!capabilityNames.has(job.capability)) {
      throw new FlyError(
        'CAPABILITY_NOT_FOUND',
        `Capability ${job.capability} is not available.`,
        { statusCode: 404 },
      )
    }
    names.add(name)
  }
}

export const createBatchEngine = ({
  runtime,
  batchStore,
  clock = () => new Date().toISOString(),
  nowMs = Date.now,
  idFactory = () => `batch-${randomUUID()}`,
  activeLimit = maximumActiveJobs,
  delayImpl = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
} = {}) => {
  if (!Number.isInteger(activeLimit) || activeLimit < 1 || activeLimit > maximumActiveJobs) {
    throw new FlyError(
      'BATCH_CONCURRENCY_INVALID',
      `Batch concurrency must be between 1 and ${maximumActiveJobs}.`,
      { statusCode: 400 },
    )
  }

  const requireBatch = async (batchId) => {
    const batch = await batchStore.get(batchId)
    if (!batch) {
      throw new FlyError('BATCH_NOT_FOUND', 'The requested batch was not found.', {
        statusCode: 404,
      })
    }
    return batch
  }

  const saveBatch = async (batch) => {
    const updated = {
      ...batch,
      status: aggregateStatus(batch.jobs),
      updatedAt: clock(),
    }
    await batchStore.save(updated)
    return updated
  }

  const fillAvailableSlots = async (batch) => {
    const activeCount = batch.jobs.filter(
      (job) => job.taskId && !terminalStatuses.has(job.status),
    ).length
    const selected = batch.jobs
      .map((job, index) => ({ job, index }))
      .filter(({ job }) => job.status === 'pending' && !job.taskId)
      .slice(0, Math.max(0, activeLimit - activeCount))

    if (selected.length === 0) return saveBatch(batch)

    const submitted = await Promise.all(
      selected.map(async ({ job, index }) => ({
        index,
        result: await runtime.run(job.capability, job.input, {
          idempotencyKey: job.idempotencyKey,
          ...(runtime.batchRoute?{batchRoute:batch.routes?.[index]??'direct'}:{}),
        }),
      })),
    )
    const jobs = batch.jobs.map((job) => ({ ...job }))
    for (const { index, result } of submitted) {
      jobs[index] = result.ok
        ? {
            ...jobs[index],
            taskId: result.taskId,
            status: result.status,
            assets: result.assets ?? [],
            error: undefined,
          }
        : {
            ...jobs[index],
            status: 'failed',
            assets: [],
            error: result.error,
          }
    }
    return saveBatch({ ...batch, jobs })
  }

  const pollActiveJobs = async (batch) => {
    const selected = batch.jobs
      .map((job, index) => ({ job, index }))
      .filter(({ job }) => job.taskId && !terminalStatuses.has(job.status))
    if (selected.length === 0) return batch

    const polled = await Promise.all(
      selected.map(async ({ job, index }) => ({
        index,
        result: await runtime.pollTask(job.taskId),
      })),
    )
    const jobs = batch.jobs.map((job) => ({ ...job }))
    for (const { index, result } of polled) {
      if (result.ok) {
        jobs[index] = {
          ...jobs[index],
          status: result.status,
          assets: result.assets ?? [],
          error: undefined,
        }
      } else if (!result.error?.retryable) {
        jobs[index] = {
          ...jobs[index],
          status: 'failed',
          error: result.error,
        }
      } else {
        jobs[index] = {
          ...jobs[index],
          error: result.error,
        }
      }
    }
    return saveBatch({ ...batch, jobs })
  }

  return {
    async create({ jobs, idempotencyKey }) {
      const normalizedKey = String(idempotencyKey ?? '').trim()
      if (!normalizedKey) {
        throw new FlyError(
          'BATCH_IDEMPOTENCY_REQUIRED',
          'Batch creation requires an idempotency key.',
          { statusCode: 400 },
        )
      }
      const capabilityNames = new Set(
        runtime.listCapabilities().filter(({ execution }) => execution !== 'immediate').map((capability) => capability.name),
      )
      validateJobs(jobs, capabilityNames)
      const idempotencyHash = hash(normalizedKey)
      const existingBatchId = await batchStore.findByIdempotencyHash(idempotencyHash)
      if (existingBatchId) {
        return publicBatchResult(await fillAvailableSlots(await requireBatch(existingBatchId)))
      }

      const timestamp = clock()
      const batch = {
        id: idFactory(),
        idempotencyHash,
        api: 'FLY API',
        ...(runtime.batchRoute?{routes:await runtime.batchRoute(jobs)}:{}),
        status: 'pending',
        createdAt: timestamp,
        updatedAt: timestamp,
        warnings: [],
        jobs: jobs.map((job, index) => ({
          name: job.name.trim(),
          capability: job.capability,
          input: redactSecrets(job.input),
          idempotencyKey: hash(`${idempotencyHash}:${index}:${job.name.trim()}`),
          status: 'pending',
          assets: [],
        })),
      }
      await batchStore.save(batch)
      await batchStore.setIdempotencyHash(idempotencyHash, batch.id)
      return publicBatchResult(await fillAvailableSlots(batch))
    },

    async get(batchId) {
      return publicBatchResult(await requireBatch(batchId))
    },

    async wait(batchId, { sliceMs = 45_000, pollIntervalMs = 1_500 } = {}) {
      const deadline = nowMs() + Math.max(0, sliceMs)
      let batch = await requireBatch(batchId)
      do {
        batch = await pollActiveJobs(batch)
        batch = await fillAvailableSlots(batch)
        if (terminalStatuses.has(batch.status) || batch.status === 'completed_with_errors') {
          break
        }
        if (nowMs() >= deadline) break
        await delayImpl(Math.min(pollIntervalMs, Math.max(0, deadline - nowMs())))
      } while (nowMs() <= deadline)

      const ageMs = nowMs() - Date.parse(batch.createdAt)
      if (ageMs >= 15 * 60_000) {
        const warning = 'Batch observation exceeded 15 minutes; active tasks remain resumable.'
        if (!batch.warnings.includes(warning)) {
          batch = await saveBatch({
            ...batch,
            warnings: [...batch.warnings, warning],
          })
        }
      }
      return publicBatchResult(batch)
    },

    async cancel(batchId) {
      const batch = await requireBatch(batchId)
      const cancellable = batch.jobs
        .map((job, index) => ({ job, index }))
        .filter(({ job }) => job.taskId && !terminalStatuses.has(job.status))
      const cancelled = await Promise.all(
        cancellable.map(async ({ job, index }) => ({
          index,
          result: await runtime.cancelTask(job.taskId),
        })),
      )
      const jobs = batch.jobs.map((job) =>
        job.status === 'pending' && !job.taskId
          ? { ...job, status: 'cancelled' }
          : { ...job },
      )
      for (const { index, result } of cancelled) {
        jobs[index] = result.ok
          ? { ...jobs[index], status: 'cancelled' }
          : { ...jobs[index], error: result.error }
      }
      return publicBatchResult(await saveBatch({ ...batch, jobs }))
    },
  }
}
