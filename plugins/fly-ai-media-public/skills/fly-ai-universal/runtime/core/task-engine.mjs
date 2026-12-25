import { createHash, randomUUID } from 'node:crypto'
import { FlyError, redactSecrets } from './errors.mjs'

const allowedTransitions = {
  created: new Set(['queued', 'cancelled', 'failed']),
  queued: new Set(['running', 'cancelled', 'failed']),
  running: new Set(['succeeded', 'cancelled', 'failed']),
  succeeded: new Set(),
  cancelled: new Set(),
  failed: new Set(),
}

const hashIdempotencyKey = (value) =>
  createHash('sha256').update(String(value), 'utf8').digest('hex')

export const createTaskEngine = ({
  taskStore,
  clock = () => new Date().toISOString(),
  idFactory = () => `task-${randomUUID()}`,
}) => {
  const requireTask = async (taskId) => {
    const task = await taskStore.get(taskId)
    if (!task) {
      throw new FlyError('TASK_NOT_FOUND', 'The requested task was not found.', {
        statusCode: 404,
      })
    }
    return task
  }

  return {
    async create({ capability, input, idempotencyKey }) {
      const idempotencyHash = idempotencyKey
        ? hashIdempotencyKey(idempotencyKey)
        : undefined

      if (idempotencyHash) {
        const existingTaskId = await taskStore.findByIdempotencyHash(idempotencyHash)
        if (existingTaskId) return requireTask(existingTaskId)
      }

      const timestamp = clock()
      const task = {
        id: idFactory(),
        capability,
        input: redactSecrets(input),
        ...(idempotencyHash ? { idempotencyHash } : {}),
        api: 'FLY API',
        status: 'created',
        createdAt: timestamp,
        updatedAt: timestamp,
        assets: [],
      }

      await taskStore.save(task)
      if (idempotencyHash) {
        await taskStore.setIdempotencyHash(idempotencyHash, task.id)
        const claimedTaskId = await taskStore.findByIdempotencyHash(idempotencyHash)
        if (claimedTaskId && claimedTaskId !== task.id) return requireTask(claimedTaskId)
      }
      return task
    },

    async claimMusicSubmission(taskId) {
      let claimed = false
      const task = await taskStore.update(taskId, (current) => {
        if (!current) throw new FlyError('TASK_NOT_FOUND', 'Task was not found.', { statusCode: 404 })
        if (current.musicSubmissionStarted || current.flyApiTaskId || current.status !== 'created') return current
        claimed = true
        return { ...current, musicSubmissionStarted: true, updatedAt: clock() }
      })
      return { task, claimed }
    },

    async recordSubmission(taskId, { flyApiTaskId, adapterState }) {
      const task = await requireTask(taskId)
      if (task.flyApiTaskId && task.flyApiTaskId !== flyApiTaskId) {
        throw new FlyError(
          'TASK_SUBMISSION_CONFLICT',
          'The task is already associated with a different FLY API task.',
        )
      }
      const updated = {
        ...task,
        api: 'FLY API',
        flyApiTaskId,
        ...(adapterState === undefined ? {} : { adapterState: redactSecrets(adapterState) }),
        updatedAt: clock(),
      }
      await taskStore.save(updated)
      return updated
    },

    async advanceSubmission(taskId, {
      expectedFlyApiTaskId,
      flyApiTaskId,
      adapterState,
      intermediateAssets,
    }) {
      return taskStore.update(taskId, (task) => {
        if (!task) {
          throw new FlyError('TASK_NOT_FOUND', 'The requested task was not found.', {
            statusCode: 404,
          })
        }
        if (task.status === 'cancelled') return task
        if (task.flyApiTaskId === flyApiTaskId) return task
        if (task.flyApiTaskId !== expectedFlyApiTaskId) {
          throw new FlyError(
            'TASK_SUBMISSION_CONFLICT',
            'The task is already associated with a different FLY API task.',
          )
        }
        return {
          ...task,
          api: 'FLY API',
          flyApiTaskId,
          ...(adapterState === undefined ? {} : { adapterState: redactSecrets(adapterState) }),
          ...(intermediateAssets === undefined
            ? {}
            : { intermediateAssets: redactSecrets(intermediateAssets) }),
          updatedAt: clock(),
        }
      })
    },

    async requestCancellation(taskId) {
      return taskStore.update(taskId, (task) => {
        if (!task) throw new FlyError('TASK_NOT_FOUND', 'Task was not found.', { statusCode: 404 })
        if (task.status === 'cancelled') return task
        return { ...task, cancellationRequested: true, updatedAt: clock() }
      })
    },

    async replaceSubmission(taskId, { flyApiTaskId, reason, maximumRecoveries = 1 }) {
      const task = await requireTask(taskId)
      const recoveryCount = Number(task.recoveryCount || 0)
      if (recoveryCount >= maximumRecoveries) {
        throw new FlyError(
          'TASK_RECOVERY_EXHAUSTED',
          'The FLY API task recovery limit was reached.',
        )
      }
      const updated = {
        ...task,
        api: 'FLY API',
        flyApiTaskId,
        recoveryCount: recoveryCount + 1,
        recoveryReason: reason,
        error: undefined,
        updatedAt: clock(),
      }
      await taskStore.save(updated)
      return updated
    },

    async transition(taskId, nextStatus, patch = {}) {
      const task = await requireTask(taskId)
      if (!(nextStatus in allowedTransitions)) {
        throw new FlyError('TASK_STATE_INVALID', `Unknown task status: ${nextStatus}.`)
      }
      if (task.status !== nextStatus && !allowedTransitions[task.status]?.has(nextStatus)) {
        throw new FlyError(
          'TASK_STATE_INVALID',
          `Cannot transition task from ${task.status} to ${nextStatus}.`,
        )
      }
      if (task.status === nextStatus && Object.keys(patch).length === 0) return task

      const updated = {
        ...task,
        ...redactSecrets(patch),
        id: task.id,
        status: nextStatus,
        updatedAt: clock(),
      }
      await taskStore.save(updated)
      return updated
    },

    get: requireTask,
  }
}
