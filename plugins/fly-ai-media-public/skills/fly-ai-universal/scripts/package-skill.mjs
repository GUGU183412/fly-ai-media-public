import { copyFile, mkdir, readdir, rm } from 'node:fs/promises'
import path from 'node:path'

const allowedEntries = new Set([
  'SKILL.md',
  'package.json',
  'package-lock.json',
  'agents',
  'references',
  'runtime',
  'scripts',
  'test',
])

const excludedNames = new Set([
  'node_modules',
  '.git',
  'credentials.json',
  'config.json',
  'tasks',
  'batches',
  'history',
  'cache',
  'logs',
  'generated',
])

const walk = async (root, relative = '') => {
  const directory = path.join(root, relative)
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (excludedNames.has(entry.name) || entry.name.endsWith('.tmp')) continue
    const child = path.join(relative, entry.name)
    if (entry.isDirectory()) files.push(...await walk(root, child))
    else if (entry.isFile()) files.push(child)
  }
  return files
}

export const collectPackageFiles = async (skillRoot) => {
  const entries = await readdir(skillRoot, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (!allowedEntries.has(entry.name)) continue
    if (entry.isDirectory()) files.push(...await walk(skillRoot, entry.name))
    else if (entry.isFile()) files.push(entry.name)
  }
  return files.map((file) => file.split(path.sep).join('/')).sort()
}

export const stageSkillPackage = async ({ skillRoot, stageRoot }) => {
  const source = path.resolve(skillRoot)
  const target = path.resolve(stageRoot)
  if (source === target || target.length < path.parse(target).root.length + 8) {
    throw new Error('Refusing unsafe FLY AI package staging path.')
  }
  const files = await collectPackageFiles(source)
  await rm(target, { recursive: true, force: true })
  for (const relative of files) {
    const destination = path.join(target, relative)
    await mkdir(path.dirname(destination), { recursive: true })
    await copyFile(path.join(source, relative), destination)
  }
  return { stageRoot: target, files }
}
