const imageGenerationCapability = {
  name: 'fly.image.generate',
  version: '1.0.0',
  title: 'Generate images with FLY API',
  description: 'Generate one or more images from a structured prompt.',
  category: 'image',
  execution: 'async',
  inputSchema: {
    type: 'object',
    required: ['prompt'],
    properties: {
      prompt: { type: 'string' },
      count: { type: 'integer', minimum: 1 },
    },
  },
  outputSchema: {
    type: 'object',
    properties: {
      taskId: { type: 'string' },
      assets: { type: 'array' },
    },
  },
}

export const createMockFlyApi = () => {
  const tasks = new Map()
  let submissionCount = 0
  let cancellationCount = 0

  return {
    id: 'fly-api',
    requiresCredential: false,

    listCapabilities() {
      return [structuredClone(imageGenerationCapability)]
    },

    async submit() {
      submissionCount += 1
      const flyApiTaskId = `fly-api-task-${submissionCount}`
      tasks.set(flyApiTaskId, { status: 'queued' })
      return { flyApiTaskId, status: 'queued' }
    },

    async poll({ flyApiTaskId }) {
      const task = tasks.get(flyApiTaskId)
      if (!task) return { status: 'failed', error: { message: 'FLY API task not found.' } }
      if (task.status === 'cancelled') return { status: 'cancelled' }

      task.status = 'succeeded'
      return {
        status: 'succeeded',
        assets: [
          {
            mediaType: 'image',
            mimeType: 'image/png',
            buffer: Buffer.from('mock image bytes'),
          },
        ],
      }
    },

    async cancel({ flyApiTaskId }) {
      const task = tasks.get(flyApiTaskId)
      if (task?.status !== 'cancelled') cancellationCount += 1
      if (task) task.status = 'cancelled'
      return { status: 'cancelled' }
    },

    getSubmissionCount: () => submissionCount,
    getCancellationCount: () => cancellationCount,
  }
}
