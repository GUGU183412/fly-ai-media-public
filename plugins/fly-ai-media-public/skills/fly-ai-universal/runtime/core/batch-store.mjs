import path from 'node:path'
import {
  readVersionedJson,
  updateVersionedJson,
  writeVersionedJson,
} from '../storage/json-store.mjs'
import { FlyError } from './errors.mjs'

const schemaVersion = 1
const batchIdPattern = /^[a-zA-Z0-9_-]+$/u

const assertBatchId = (batchId) => {
  if (!batchIdPattern.test(String(batchId))) {
    throw new FlyError('BATCH_ID_INVALID', 'Batch ID is invalid.', {
      statusCode: 400,
    })
  }
}

export const createBatchStore = ({ batchesDir }) => {
  const indexPath = path.join(batchesDir, 'idempotency-index.json')
  const batchPath = (batchId) => {
    assertBatchId(batchId)
    return path.join(batchesDir, `${batchId}.json`)
  }

  return {
    async save(batch) {
      await writeVersionedJson(batchPath(batch.id), batch, { schemaVersion })
      return batch
    },

    async get(batchId) {
      return readVersionedJson(batchPath(batchId), {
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

    setIdempotencyHash(idempotencyHash, batchId) {
      return updateVersionedJson(
        indexPath,
        (index) => ({
          ...index,
          [idempotencyHash]: index[idempotencyHash] ?? batchId,
        }),
        { schemaVersion, fallback: {} },
      )
    },
  }
}
