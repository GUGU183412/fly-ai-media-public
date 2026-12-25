import os from 'node:os'
import path from 'node:path'
import { FlyError } from '../core/errors.mjs'

const pathForPlatform = (platform) => (platform === 'win32' ? path.win32 : path.posix)

export const resolveDataRoot = ({
  platform = process.platform,
  env = process.env,
  homeDir = os.homedir(),
} = {}) => {
  const platformPath = pathForPlatform(platform)
  const explicitRoot = String(env.FLY_AI_DATA_DIR ?? '').trim()

  if (explicitRoot) return platformPath.resolve(explicitRoot)

  if (platform === 'win32') {
    const windowsDataRoot = env.LOCALAPPDATA || env.APPDATA
    return windowsDataRoot
      ? platformPath.join(windowsDataRoot, 'FLY AI Universal')
      : platformPath.join(homeDir, 'AppData', 'Local', 'FLY AI Universal')
  }

  if (platform === 'darwin') {
    return platformPath.join(homeDir, 'Library', 'Application Support', 'FLY AI Universal')
  }

  const linuxDataRoot = String(env.XDG_DATA_HOME ?? '').trim()
  return linuxDataRoot
    ? platformPath.join(linuxDataRoot, 'fly-ai-universal')
    : platformPath.join(homeDir, '.local', 'share', 'fly-ai-universal')
}

export const resolveMediaRoot = ({
  platform = process.platform,
  value,
} = {}) => {
  const normalized = String(value ?? '').trim()
  if (!normalized) return undefined
  const platformPath = pathForPlatform(platform)
  if (!platformPath.isAbsolute(normalized)) {
    throw new FlyError(
      'MEDIA_ROOT_INVALID',
      'The FLY AI media directory must be an absolute path.',
      { statusCode: 400 },
    )
  }
  return platformPath.normalize(normalized)
}

export const createRuntimePaths = (options = {}) => {
  const platform = options.platform ?? process.platform
  const platformPath = pathForPlatform(platform)
  const root = resolveDataRoot(options)
  const mediaRoot = resolveMediaRoot({
    platform,
    value: options.mediaRoot ?? options.env?.FLY_AI_MEDIA_DIR,
  })

  return {
    root,
    mediaRoot,
    configFile: platformPath.join(root, 'config.json'),
    credentialsFile: platformPath.join(root, 'credentials.json'),
    tasksDir: platformPath.join(root, 'tasks'),
    batchesDir: platformPath.join(root, 'batches'),
    historyDir: platformPath.join(root, 'history'),
    generatedAssetsDir: mediaRoot
      ? platformPath.join(mediaRoot, 'generated')
      : undefined,
    referenceAssetsDir: mediaRoot
      ? platformPath.join(mediaRoot, 'references')
      : undefined,
    cacheDir: mediaRoot ? platformPath.join(mediaRoot, 'cache') : undefined,
    logsDir: platformPath.join(root, 'logs'),
  }
}
