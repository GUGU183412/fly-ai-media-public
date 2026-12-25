import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { runCli } from './fly-ai.mjs'

const writeResult = (result) => process.stdout.write(`${JSON.stringify(result)}\n`)

export const runPaidSmoke = async ({
  env = process.env,
  runCliImpl = runCli,
} = {}) => {
  if (env.FLY_API_ENABLE_PAID_SMOKE !== '1') {
    return {
      ok: true,
      skipped: true,
      message: 'Set FLY_API_ENABLE_PAID_SMOKE=1 to run the paid FLY API smoke test.',
    }
  }

  const created = await runCliImpl([
    'run',
    'fly.image.generate',
    '--input-json',
    JSON.stringify({
      prompt: 'A minimal white circle centered on a black background',
      profile: 'fast',
      count: 1,
      aspectRatio: '1:1',
      resolution: '1k',
    }),
    '--idempotency-key',
    `paid-smoke-${randomUUID()}`,
  ])

  let result = created.result
  for (let attempt = 0; result.ok && !['succeeded', 'failed', 'cancelled'].includes(result.status); attempt += 1) {
    if (attempt >= 120) {
      result = {
        ok: false,
        error: {
          code: 'SMOKE_TIMEOUT',
          message: 'The paid FLY API smoke test timed out.',
          retryable: true,
        },
      }
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000))
    result = (await runCliImpl(['task', 'poll', result.taskId])).result
  }

  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runPaidSmoke()
  writeResult(result)
  if (!result.ok || result.status !== 'succeeded' || !result.assets?.length) {
    process.exitCode = result.skipped ? 0 : 1
  }
}
