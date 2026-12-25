import { FlyError } from '../runtime/core/errors.mjs'

export const readSecretFromTerminal = (
  prompt,
  { input = process.stdin, output = process.stderr } = {},
) => {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new FlyError(
      'INTERACTIVE_TERMINAL_REQUIRED',
      'Run the configure command in an interactive terminal.',
      { statusCode: 400 },
    )
  }

  output.write(prompt)
  return new Promise((resolve, reject) => {
    let value = ''
    const wasRaw = Boolean(input.isRaw)

    const cleanup = () => {
      input.removeListener('data', onData)
      if (!wasRaw) input.setRawMode(false)
      input.pause()
      output.write('\n')
    }
    const finish = () => {
      cleanup()
      resolve(value)
    }
    const cancel = () => {
      cleanup()
      reject(new FlyError('CONFIGURE_CANCELLED', 'FLY API configuration was cancelled.', {
        statusCode: 400,
      }))
    }
    const onData = (chunk) => {
      for (const character of String(chunk)) {
        if (character === '\u0003') {
          cancel()
          return
        }
        if (character === '\r' || character === '\n') {
          finish()
          return
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1)
        } else if (character >= ' ') {
          value += character
        }
      }
    }

    input.setEncoding('utf8')
    if (!wasRaw) input.setRawMode(true)
    input.resume()
    input.on('data', onData)
  })
}
