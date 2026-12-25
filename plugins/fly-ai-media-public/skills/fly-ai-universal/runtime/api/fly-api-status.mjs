const queuedStates = new Set(['QUEUED', 'PENDING', 'WAITING', 'CREATED'])
const runningStates = new Set(['RUNNING', 'PROCESSING', 'EXECUTING'])
const succeededStates = new Set(['SUCCESS', 'SUCCEEDED', 'COMPLETED'])
const failedStates = new Set(['FAILED', 'ERROR'])
const cancelledStates = new Set(['CANCELLED', 'CANCELED'])

export const normalizeFlyApiStatus = (value) => {
  const status = String(value ?? '').trim().toUpperCase()
  if (queuedStates.has(status)) return 'queued'
  if (succeededStates.has(status)) return 'succeeded'
  if (failedStates.has(status)) return 'failed'
  if (cancelledStates.has(status)) return 'cancelled'
  if (runningStates.has(status)) return 'running'
  return 'running'
}
