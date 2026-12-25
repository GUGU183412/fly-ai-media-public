import path from 'node:path'
import { FlyError } from './errors.mjs'
import {
  readVersionedJson,
  updateVersionedJson,
  writeVersionedJson,
} from '../storage/json-store.mjs'

const schemaVersion = 1
const taskIdPattern = /^[a-zA-Z0-9_-]+$/u

const assertTaskId = (taskId) => {
  if (!taskIdPattern.test(taskId)) {
    throw new FlyError('TASK_ID_INVALID', 'Task ID is invalid.', { statusCode: 400 })
  }
}

export const createTaskStore = ({ tasksDir }) => {
  const indexPath = path.join(tasksDir, 'idempotency-index.json')
  const taskPath = (taskId) => {
    assertTaskId(taskId)
    return path.join(tasksDir, `${taskId}.json`)
  }

  return {
    async save(task) {
      await writeVersionedJson(taskPath(task.id), task, { schemaVersion })
      return task
    },

    async update(taskId, updater) {
      return updateVersionedJson(
        taskPath(taskId),
        updater,
        { schemaVersion, fallback: undefined },
      )
    },

    async get(taskId) {
      return readVersionedJson(taskPath(taskId), {
        schemaVersion,
        fallback: undefined,
      })
    },

    async findByIdempotencyHash(idempotencyHash) {
      const index = await readVersionedJson(indexPath, {
        schemaVersion,
        fallback: {},
      })
      return index[idempotencyHash]
    },

    async setIdempotencyHash(idempotencyHash, taskId) {
      await updateVersionedJson(
        indexPath,
        (index) => ({ ...index, [idempotencyHash]: index[idempotencyHash] ?? taskId }),
        { schemaVersion, fallback: {} },
      )
    },
  }
}
