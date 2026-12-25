import { createInterface } from 'node:readline/promises'
import { FlyError } from '../runtime/core/errors.mjs'

export const readLineFromTerminal = async (
  prompt,
  { input = process.stdin, output = process.stderr } = {},
) => {
  if (!input.isTTY) {
    throw new FlyError(
      'INTERACTIVE_TERMINAL_REQUIRED',
      'Run the onboarding command in an interactive terminal.',
      { statusCode: 400 },
    )
  }
  const terminal = createInterface({ input, output })
  try {
    return (await terminal.question(prompt)).trim()
  } finally {
    terminal.close()
  }
}
