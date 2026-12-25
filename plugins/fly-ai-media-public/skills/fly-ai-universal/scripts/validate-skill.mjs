import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const fail = (message) => {
  process.stdout.write(`${JSON.stringify({ ok: false, error: { message } })}\n`)
  process.exitCode = 1
}

try {
  const [skillSource, agentSource, packageSource] = await Promise.all([
    readFile(path.join(skillRoot, 'SKILL.md'), 'utf8'),
    readFile(path.join(skillRoot, 'agents', 'openai.yaml'), 'utf8'),
    readFile(path.join(skillRoot, 'package.json'), 'utf8'),
  ])
  const frontmatterMatch = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(skillSource)
  const frontmatterKeys = frontmatterMatch?.[1]
    .split(/\r?\n/u)
    .map((line) => line.match(/^([a-z_]+):/u)?.[1])
    .filter(Boolean)
    .sort()
  const packageJson = JSON.parse(packageSource)

  if (JSON.stringify(frontmatterKeys) !== JSON.stringify(['description', 'name'])) {
    fail('SKILL.md frontmatter must contain exactly name and description.')
  } else if (!/^name:\s*fly-ai-universal\s*$/mu.test(frontmatterMatch[1])) {
    fail('SKILL.md name must match the skill directory.')
  } else if (!/^interface:/mu.test(agentSource)) {
    fail('agents/openai.yaml must define interface metadata.')
  } else if (packageJson.engines?.node !== '>=20') {
    fail('package.json must require Node.js 20 or newer.')
  } else {
    process.stdout.write(`${JSON.stringify({ ok: true, skill: 'fly-ai-universal' })}\n`)
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
