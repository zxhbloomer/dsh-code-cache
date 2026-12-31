/**
 * Bundled DSH skill provider for `dsh-code-cache`.
 * Fixes the upstream leak by wrapping `registerProvider` and `register`
 * registrations inside `scope.effect()` so disposers run cleanly on unload.
 * @module dsh-code-cache/skills
 */

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const PLUGIN_ROOT = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = join(PLUGIN_ROOT, '..')

export const BUNDLED_SKILL_RANK = 600
export const SKILL_PROVIDER_NAME = 'code-cache'
export const SKILL_INVOCATION = Object.freeze({ modelInvocable: true, userInvocable: true })

export const BUNDLED_SKILL_DEFINITIONS = Object.freeze([
  {
    name: 'codebase-memory',
    description: 'Use Code Cache (cbm_* tools) for structural symbol search, file outlines, snippets, call tracing, architecture, and change impact.',
    whenToUse: 'Locating symbols, tracing call chains, reading file outlines, or checking index coverage.',
  },
])

function skillFileFor(name) {
  return join(REPO_ROOT, 'skills', name, 'SKILL.md')
}

function stripFrontmatter(raw) {
  return String(raw ?? '').replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '')
}

/**
 * Parse YAML frontmatter subset from a `SKILL.md` file.
 *
 * @param {string} block - Frontmatter body without `---` fences.
 * @returns {Record<string, string>} Key-value metadata map.
 */
export function parseFrontmatter(block) {
  const out = {}
  const lines = String(block ?? '').split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const idx = line.indexOf(':')
    if (idx <= 0 || /^\s/.test(line)) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if (val === '>' || val === '|' || val === '>-' || val === '|-') {
      const folded = val.startsWith('>')
      const collected = []
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === '')) {
        i += 1
        collected.push(lines[i].replace(/^\s+/, ''))
      }
      val = folded ? collected.join(' ').replace(/\s+/g, ' ').trim() : collected.join('\n').trim()
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    out[key] = val
  }
  return out
}

/** Parse a `SKILL.md` file into a runtime skill registration object. */
export function parseSkillMarkdown(raw, fallbackName = 'codebase-memory') {
  const text = String(raw ?? '')
  const match = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/)
  const meta = match ? parseFrontmatter(match[1]) : {}
  const name = meta.name || fallbackName
  return {
    name,
    description: (meta.description || '').replace(/\s+/g, ' ').trim(),
    whenToUse: (meta.whenToUse || '').replace(/\s+/g, ' ').trim() || undefined,
    content: stripFrontmatter(text),
    source: 'bundled',
    path: skillFileFor(name),
  }
}

/** Create the catalog + lazy-load provider expected by `ctx.skills.registerProvider`. */
export function createBundledSkillProvider() {
  const candidates = BUNDLED_SKILL_DEFINITIONS.map((def) => {
    const file = skillFileFor(def.name)
    return {
      name: def.name,
      description: def.description,
      whenToUse: def.whenToUse,
      source: 'bundled',
      path: file,
      locator: pathToFileURL(file),
      resourceBase: { kind: 'directory', path: dirname(file) },
      exists: existsSync(file),
      invocation: SKILL_INVOCATION,
      provider: SKILL_PROVIDER_NAME,
      rank: BUNDLED_SKILL_RANK,
    }
  })

  return {
    name: SKILL_PROVIDER_NAME,
    async list() {
      return candidates.filter((c) => c.exists)
    },
    async get(candidate) {
      const raw = await readFile(fileURLToPath(candidate.locator), 'utf8')
      const parsed = parseSkillMarkdown(raw, candidate.name)
      return {
        ...parsed,
        description: parsed.description || candidate.description,
        whenToUse: parsed.whenToUse || candidate.whenToUse,
        resourceBase: candidate.resourceBase,
        invocation: candidate.invocation,
        provider: SKILL_PROVIDER_NAME,
      }
    },
  }
}

/**
 * Register the bundled skill with clean `scope.effect` disposal.
 *
 * @param {object} scope - Cordis scope exposing `skills`.
 * @returns {Promise<string[]>} Registered skill names.
 */
export async function registerSkills(scope) {
  const skills = scope?.skills
  if (!skills) return []

  if (typeof skills.registerProvider === 'function') {
    const provider = createBundledSkillProvider()
    const register = () => skills.registerProvider(() => provider)
    if (typeof scope.effect === 'function') {
      scope.effect(register, 'code-cache: skill provider')
    } else {
      register()
    }
    const candidates = await provider.list()
    return candidates.map((c) => c.name)
  }

  if (typeof skills.register === 'function') {
    const names = []
    for (const def of BUNDLED_SKILL_DEFINITIONS) {
      const file = skillFileFor(def.name)
      const raw = await readFile(file, 'utf8')
      const parsed = parseSkillMarkdown(raw, def.name)
      const register = () => skills.register({
        ...parsed,
        description: parsed.description || def.description,
        whenToUse: parsed.whenToUse || def.whenToUse,
        invocation: SKILL_INVOCATION,
        provider: SKILL_PROVIDER_NAME,
      })
      if (typeof scope.effect === 'function') {
        scope.effect(register, `code-cache: skill ${parsed.name}`)
      } else {
        register()
      }
      names.push(parsed.name)
    }
    return names
  }

  return []
}
