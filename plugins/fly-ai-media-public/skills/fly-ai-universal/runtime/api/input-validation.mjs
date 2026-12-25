import { FlyError } from '../core/errors.mjs'

const invalid = (message) => {
  throw new FlyError('INPUT_INVALID', message, { statusCode: 400 })
}

const assertObject = (value, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be an object.`)
  }
}

export const assertAllowedFields = (input, allowedFields) => {
  assertObject(input, 'Input')
  const unexpected = Object.keys(input).find((key) => !allowedFields.includes(key))
  if (unexpected) invalid(`Input field ${unexpected} is not supported.`)
}

export const requireText = (value, label) => {
  if (typeof value !== 'string' || !value.trim()) invalid(`${label} is required.`)
  return value.trim()
}

export const optionalEnum = (value, allowed, fallback, label) => {
  const normalized = value ?? fallback
  if (!allowed.includes(normalized)) {
    invalid(`${label} must be one of: ${allowed.join(', ')}.`)
  }
  return normalized
}

export const optionalInteger = (value, { fallback, minimum, maximum, label }) => {
  const normalized = value ?? fallback
  if (
    !Number.isInteger(normalized) ||
    normalized < minimum ||
    normalized > maximum
  ) {
    invalid(`${label} must be an integer from ${minimum} to ${maximum}.`)
  }
  return normalized
}

export const validateReference = (value, {
  label = 'Reference',
  mediaTypes = ['image', 'video', 'audio'],
} = {}) => {
  assertObject(value, label)
  assertAllowedFields(value, ['path', 'dataUrl', 'mediaType', 'role', 'name'])
  const hasPath = typeof value.path === 'string' && value.path.trim()
  const hasDataUrl = typeof value.dataUrl === 'string' && value.dataUrl.trim()
  if (Boolean(hasPath) === Boolean(hasDataUrl)) {
    invalid(`${label} must contain exactly one of path or dataUrl.`)
  }
  if (!mediaTypes.includes(value.mediaType)) {
    invalid(`${label} mediaType must be one of: ${mediaTypes.join(', ')}.`)
  }
  return structuredClone(value)
}

export const validateReferences = (value, {
  label = 'References',
  minimum = 0,
  maximum,
  mediaTypes,
} = {}) => {
  const references = value ?? []
  if (
    !Array.isArray(references) ||
    references.length < minimum ||
    references.length > maximum
  ) {
    invalid(`${label} must contain from ${minimum} to ${maximum} items.`)
  }
  return references.map((reference, index) =>
    validateReference(reference, {
      label: `${label}[${index}]`,
      mediaTypes,
    }))
}

export const inputInvalid = invalid
