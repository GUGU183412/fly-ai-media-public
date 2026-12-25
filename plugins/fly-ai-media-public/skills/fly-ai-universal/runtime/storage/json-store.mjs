import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { FlyError } from '../core/errors.mjs'

const updateQueues = new Map()
const LOCK_RETRY_MS = 15
const LOCK_TIMEOUT_MS = 90_000
const STALE_LOCK_MS = 30_000
const INVALID_LOCK_RECOVERY_MS = 60_000

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

const lockRecord = (token) => JSON.stringify({ token, pid: process.pid, createdAt: Date.now() })
const readLock = async (lockPath) => JSON.parse(await readFile(lockPath, 'utf8'))
const processIsDead = (pid) => {
  try { process.kill(pid, 0); return false } catch (error) { return error?.code === 'ESRCH' }
}

const withProcessLock = async (filePath, operation, options = {}) => {
  const lockPath = `${path.resolve(filePath)}.lock`
  const recoveryPath = `${lockPath}.recovery`
  const timeoutMs = options.lockTimeoutMs ?? LOCK_TIMEOUT_MS
  const staleLockMs = options.staleLockMs ?? STALE_LOCK_MS
  const invalidRecoveryMs = options.invalidLockRecoveryMs ?? INVALID_LOCK_RECOVERY_MS
  const startedAt = Date.now()
  await mkdir(path.dirname(lockPath), { recursive: true })

  while (true) {
    let handle
    try {
      await open(recoveryPath, 'r').then((guard) => guard.close()).then(
        () => { throw Object.assign(new Error('recovery in progress'), { code: 'EEXIST' }) },
        (error) => { if (error?.code !== 'ENOENT') throw error },
      )
      handle = await open(lockPath, 'wx')
      const token = randomUUID()
      await handle.writeFile(lockRecord(token), 'utf8')
      const heartbeat = setInterval(() => handle.utimes(new Date(), new Date()).catch(() => undefined), 1000)
      try {
        return await operation()
      } finally {
        clearInterval(heartbeat)
        await handle.close().catch(() => undefined)
        while (await stat(recoveryPath).then(() => true, () => false)) await delay(LOCK_RETRY_MS)
        const current = await readLock(lockPath).catch(() => undefined)
        if (current?.token === token) await unlink(lockPath).catch(() => undefined)
      }
    } catch (error) {
      if (handle) await handle.close().catch(() => undefined)
      if (error?.code !== 'EEXIST') throw error
      let guard
      let guardToken
      let guardHeartbeat
      try {
        guard = await open(recoveryPath, 'wx')
        guardToken = randomUUID()
        await guard.writeFile(lockRecord(guardToken), 'utf8')
        guardHeartbeat = setInterval(
          () => guard.utimes(new Date(), new Date()).catch(() => undefined),
          1000,
        )
        const lockStats = await stat(lockPath).catch(() => undefined)
        const record = await readLock(lockPath).catch(() => undefined)
        const invalid = !record?.token || !Number.isInteger(record?.pid)
        const recoverable = record && processIsDead(record.pid)
        if (recoverable || (invalid && lockStats && Date.now() - lockStats.mtimeMs > invalidRecoveryMs)) {
          const current = await readLock(lockPath).catch(() => undefined)
          if (current?.token === record?.token || (invalid && !current)) await unlink(lockPath).catch(() => undefined)
        }
      } catch (guardError) {
        if (guardError?.code !== 'EEXIST') throw guardError
        const guardStats = await stat(recoveryPath).catch(() => undefined)
        const guardRecord = await readLock(recoveryPath).catch(() => undefined)
        const invalidGuard = !guardRecord?.token || !Number.isInteger(guardRecord?.pid)
        if (
          guardRecord && processIsDead(guardRecord.pid) ||
          invalidGuard && guardStats && Date.now() - guardStats.mtimeMs > invalidRecoveryMs
        ) {
          const currentGuard = await readLock(recoveryPath).catch(() => undefined)
          if (currentGuard?.token === guardRecord?.token || (invalidGuard && !currentGuard)) {
            await unlink(recoveryPath).catch(() => undefined)
          }
        }
      } finally {
        if (guard) {
          clearInterval(guardHeartbeat)
          await guard.close().catch(() => undefined)
          const currentGuard = await readLock(recoveryPath).catch(() => undefined)
          if (currentGuard?.token === guardToken) await unlink(recoveryPath).catch(() => undefined)
        }
      }
      if (Date.now() - startedAt >= timeoutMs) {
        throw new FlyError('STORAGE_LOCK_TIMEOUT', 'Timed out waiting for a storage update lock.')
      }
      await delay(LOCK_RETRY_MS)
    }
  }
}

export const readVersionedJson = async (
  filePath,
  { schemaVersion, fallback, ...lockOptions } = {},
) => {
  let stored

  try {
    stored = JSON.parse(await readFile(filePath, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw error
  }

  const storedVersion = Number(stored?.schemaVersion)
  if (storedVersion > schemaVersion) {
    throw new FlyError(
      'STORAGE_VERSION_UNSUPPORTED',
      `Stored schema version ${storedVersion} is newer than supported version ${schemaVersion}.`,
    )
  }

  return stored?.value ?? fallback
}

export const writeVersionedJson = async (
  filePath,
  value,
  { schemaVersion } = {},
) => {
  const resolvedPath = path.resolve(filePath)
  const temporaryPath = `${resolvedPath}.${randomUUID()}.tmp`
  await mkdir(path.dirname(resolvedPath), { recursive: true })

  let handle
  try {
    handle = await open(temporaryPath, 'wx')
    await handle.writeFile(`${JSON.stringify({ schemaVersion, value }, null, 2)}\n`, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(temporaryPath, resolvedPath)
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined)
    await unlink(temporaryPath).catch(() => undefined)
    throw error
  }
}

export const updateVersionedJson = async (
  filePath,
  updater,
  { schemaVersion, fallback, ...lockOptions } = {},
) => {
  const queueKey = path.resolve(filePath)
  const previous = updateQueues.get(queueKey) ?? Promise.resolve()
  const current = previous.catch(() => undefined).then(async () => {
    return withProcessLock(queueKey, async () => {
      const value = await readVersionedJson(filePath, { schemaVersion, fallback })
      const nextValue = await updater(value)
      await writeVersionedJson(filePath, nextValue, { schemaVersion })
      return nextValue
    }, lockOptions)
  })

  updateQueues.set(queueKey, current)

  try {
    return await current
  } finally {
    if (updateQueues.get(queueKey) === current) updateQueues.delete(queueKey)
  }
}
