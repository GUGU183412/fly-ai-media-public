const capabilityNamePattern =
  /^fly\.[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)+$/u
const semanticVersionPattern = /^\d+\.\d+\.\d+$/u
const executionTypes = new Set(['immediate', 'async'])

const validateDefinition = (definition, executor) => {
  const valid =
    definition &&
    typeof definition === 'object' &&
    capabilityNamePattern.test(definition.name) &&
    semanticVersionPattern.test(definition.version) &&
    typeof definition.title === 'string' &&
    typeof definition.description === 'string' &&
    typeof definition.category === 'string' &&
    executionTypes.has(definition.execution) &&
    definition.inputSchema &&
    typeof definition.inputSchema === 'object' &&
    definition.outputSchema &&
    typeof definition.outputSchema === 'object' &&
    typeof executor === 'function'

  if (!valid) {
    throw new Error('Capability definition and executor are invalid.')
  }
}

export const createCapabilityRegistry = () => {
  const registrations = new Map()

  return {
    register(definition, executor) {
      validateDefinition(definition, executor)
      if (registrations.has(definition.name)) {
        throw new Error(`Capability ${definition.name} is already registered.`)
      }
      registrations.set(definition.name, {
        definition: structuredClone(definition),
        executor,
      })
    },

    list() {
      return [...registrations.values()]
        .map(({ definition }) => structuredClone(definition))
        .sort((left, right) => left.name.localeCompare(right.name))
    },

    get(name) {
      const registration = registrations.get(name)
      if (!registration) return undefined
      return {
        ...structuredClone(registration.definition),
        executor: registration.executor,
      }
    },
  }
}
