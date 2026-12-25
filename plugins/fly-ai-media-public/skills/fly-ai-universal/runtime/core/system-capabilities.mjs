const emptyInputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {},
}

const objectOutputSchema = {
  type: 'object',
  additionalProperties: true,
}

const definition = (name, title, description) => ({
  name,
  version: '1.0.0',
  title,
  description,
  category: 'utility',
  execution: 'immediate',
  inputSchema: emptyInputSchema,
  outputSchema: objectOutputSchema,
})

export const registerSystemCapabilities = (
  registry,
  {
    runtimeVersion,
    nodeVersion = process.version,
    platform = process.platform,
    architecture = process.arch,
    paths,
    configuration,
    checkWritable = async () => true,
  },
) => {
  registry.register(
    definition(
      'fly.system.health',
      'FLY API runtime health',
      'Inspect cross-platform runtime readiness without consuming media quota.',
    ),
    async () => {
      const writable = await checkWritable(paths.root)
      return {
        ok: writable,
        runtimeVersion,
        nodeVersion,
        platform,
        architecture,
        dataRoot: paths.root,
        dataRootWritable: writable,
        flyApiKeyConfigured: Boolean(configuration.credentials.flyApiKey),
        capabilityCount: registry.list().length,
      }
    },
  )

  registry.register(
    definition(
      'fly.system.capabilities',
      'List FLY API capabilities',
      'Return the live capabilities registered in this runtime.',
    ),
    async () => ({ capabilities: registry.list() }),
  )

  registry.register(
    definition(
      'fly.system.config-check',
      'Check FLY API configuration',
      'Check whether the required FLY API credential is configured.',
    ),
    async () => {
      const flyApiKeyConfigured = Boolean(configuration.credentials.flyApiKey)
      const mediaRootConfigured = Boolean(paths.mediaRoot)
      let mediaRootWritable = false
      if (mediaRootConfigured) {
        try {
          mediaRootWritable = Boolean(await checkWritable(paths.mediaRoot))
        } catch {
          mediaRootWritable = false
        }
      }
      const credentialReady = flyApiKeyConfigured
      const generationReady =
        credentialReady && mediaRootConfigured && mediaRootWritable
      return {
        ok: generationReady,
        api: 'FLY API',
        flyApiKeyConfigured,
        mediaRootConfigured,
        mediaRoot: paths.mediaRoot ?? null,
        mediaRootWritable,
        credentialReady,
        generationReady,
        ready: generationReady,
      }
    },
  )
}
