import { access, chmod, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import path from 'node:path'
import { FlyError } from './errors.mjs'
import { createRuntimePaths, resolveMediaRoot } from '../storage/paths.mjs'

const readJsonIfPresent = async (filePath) => {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw error
  }
}

export const loadConfiguration = async ({
  argvConfig = {},
  env = process.env,
  localConfig,
  paths = createRuntimePaths({ env }),
} = {}) => {
  const storedConfig = localConfig ?? (await readJsonIfPresent(paths.configFile))
  const storedCredentials =
    localConfig?.credentials ?? (await readJsonIfPresent(paths.credentialsFile))
  const mediaRoot = resolveMediaRoot({
    platform: paths.root.includes('\\') ? 'win32' : process.platform,
    value: env.FLY_AI_MEDIA_DIR ?? storedConfig.mediaRoot,
  })
  const resolvedPaths = mediaRoot
    ? createRuntimePaths({ env, mediaRoot })
    : paths
  const flyApiKey = env.FLY_API_KEY ?? storedCredentials.flyApiKey ?? ''
  const credentialValues = [...new Set([flyApiKey].filter(Boolean))]

  return {
    apiFamily:
      argvConfig.apiFamily ??
      env.FLY_AI_API_FAMILY ??
      storedConfig.apiFamily ??
      'fly-api',
    credentials: { flyApiKey },
    credentialValues,
    mediaRoot,
    paths: resolvedPaths,
  }
}

export const saveMediaRoot = async ({
  configFile,
  mediaRoot,
  platform = process.platform,
}) => {
  const normalized = resolveMediaRoot({ platform, value: mediaRoot })
  try {
    await mkdir(normalized, { recursive: true })
    await access(normalized, constants.W_OK)
  } catch (error) {
    throw new FlyError(
      error?.code === 'EACCES' ? 'MEDIA_ROOT_NOT_WRITABLE' : 'MEDIA_ROOT_UNAVAILABLE',
      'The FLY AI media directory is unavailable or not writable.',
      { statusCode: 400, cause: error },
    )
  }
  const stored = await readJsonIfPresent(configFile)
  await mkdir(path.dirname(configFile), { recursive: true })
  await writeFile(
    configFile,
    `${JSON.stringify({ ...stored, mediaRoot: normalized }, null, 2)}\n`,
    'utf8',
  )
  return { mediaRoot: normalized, mediaRootConfigured: true }
}

export const inspectCredentialFile = async (
  filePath,
  { platform = process.platform } = {},
) => {
  try {
    const fileStat = await stat(filePath)

    if (platform === 'win32') {
      return { exists: true, secure: true }
    }

    const secure = (fileStat.mode & 0o077) === 0
    return {
      exists: true,
      secure,
      ...(secure
        ? {}
        : {
            warning:
              'Credential file permissions should allow access only to the current user.',
          }),
    }
  } catch (error) {
    if (error?.code === 'ENOENT') return { exists: false, secure: true }
    throw error
  }
}

export const saveFlyApiCredential = async ({
  credentialsFile,
  flyApiKey,
  platform = process.platform,
  chmodImpl = chmod,
}) => {
  const normalizedKey = typeof flyApiKey === 'string' ? flyApiKey.trim() : ''
  if (!normalizedKey) {
    throw new FlyError('FLY_API_KEY_INVALID', 'FLY API Key cannot be empty.', {
      statusCode: 400,
    })
  }

  await mkdir(path.dirname(credentialsFile), { recursive: true })
  await writeFile(
    credentialsFile,
    `${JSON.stringify({ flyApiKey: normalizedKey }, null, 2)}\n`,
    { encoding: 'utf8', mode: 0o600 },
  )
  if (platform !== 'win32') await chmodImpl(credentialsFile, 0o600)

  return {
    configured: true,
    credentialsFile,
  }
}
