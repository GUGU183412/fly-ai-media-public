const requiredMethods = ['listCapabilities', 'submit', 'poll', 'cancel']

export const assertFlyApiAdapter = (adapter) => {
  const valid =
    adapter &&
    typeof adapter === 'object' &&
    adapter.id === 'fly-api' &&
    requiredMethods.every((method) => typeof adapter[method] === 'function')

  if (!valid) {
    throw new Error('FLY API adapter must implement listCapabilities, submit, poll, and cancel.')
  }

  return adapter
}
