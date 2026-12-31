/**
 * System prompt guidance builder placed immediately before `tool:grep` (order 1450).
 *
 * Prompt Cache protection: emits ONLY coarse, stable fields (`project`,
 * `scopeMode`, `coveredPaths`, `excludedDirs`). Never inserts volatile counters
 * like node counts, timestamps, or hit rates into the system prompt prefix.
 * @module dsh-code-cache/prompt
 */

import { DEFAULT_PROMPT_ORDER, DEFAULT_UI_PORT, SCOPE_MODE } from './types.mjs'

/**
 * Build the stable guidance text for the system prompt.
 *
 * @param {object} [opts={}] - Stable policy metadata.
 * @param {number} [opts.port=DEFAULT_UI_PORT] - CBM Lens UI port.
 * @param {boolean} [opts.autoInject=true] - Master guidance switch.
 * @param {string|null} [opts.project=null] - Active indexed project slug.
 * @param {string} [opts.scopeMode=SCOPE_MODE.FULL] - `full` | `partial_cbmignore` | `partial_subdirs`.
 * @param {string[]} [opts.coveredPaths=[]] - Covered paths when partial.
 * @param {string[]} [opts.excludedDirs=[]] - Excluded directories when partial.
 * @returns {string} Prompt section text.
 */
export function buildGuidanceText(opts = {}) {
  if (opts.autoInject === false) {
    return ''
  }
  const port = opts.port || DEFAULT_UI_PORT
  const lines = [
    '## Code Cache (`dsh-code-cache`) — Structural Code Intelligence',
    `Graph UI: http://localhost:${port}/`,
    'When exploring indexed code, prefer native `cbm_*` tools over broad `grep` or full-file `read`:',
    '- `cbm_projects({ reason: "..." })` — list indexed repositories.',
    '- `cbm_search({ name_pattern, label?, project? })` — locate symbols by name or AST label.',
    '- `cbm_outline({ file_path, project? })` — inspect file structure before full reads.',
    '- `cbm_snippet({ qualified_name, project? })` — read one symbol definition with minimal context.',
    '- `cbm_trace({ symbol, direction?, project? })` — trace inbound/outbound call hierarchies.',
    '- `cbm_arch({ directory?, depth?, project? })` — inspect directory dependencies.',
    '- `cbm_search_code({ query, file_pattern?, project? })` — regex text search in indexed files.',
    '- `cbm_changes({ base_branch?, project? })` — inspect git change impact.',
    'Use `grep`/`read` directly for exact string literals, non-code assets, or paths outside indexed coverage.',
  ]

  if (opts.project) {
    lines.push(`Active project slug: \`${opts.project}\`.`)
  }
  if (opts.scopeMode && opts.scopeMode !== SCOPE_MODE.FULL) {
    const covered = Array.isArray(opts.coveredPaths) && opts.coveredPaths.length
      ? opts.coveredPaths.join(', ')
      : '(see cbm_status)'
    const excluded = Array.isArray(opts.excludedDirs) && opts.excludedDirs.length
      ? opts.excludedDirs.join(', ')
      : '(none listed)'
    lines.push(
      `IMPORTANT — PARTIAL INDEX (${opts.scopeMode}): covered=[${covered}], excluded=[${excluded}]. Do NOT assume unlisted or excluded directories have no matches; search them with \`grep\`/\`read\`.`,
    )
  }

  return lines.join('\n')
}

/**
 * Register the system prompt section on `ctx.systemPrompt` with clean disposal.
 *
 * @param {object} scope - Cordis scope with `systemPrompt.section`.
 * @param {object} opts - Prompt options including `promptOrder`.
 * @returns {boolean} True when registered.
 */
export function registerSystemPromptGuidance(scope, opts = {}) {
  if (!scope?.systemPrompt || typeof scope.systemPrompt.section !== 'function') return false
  const text = buildGuidanceText(opts)
  if (!text) return false
  try {
    const register = () => scope.systemPrompt.section({
      name: 'codebase-memory:guidance',
      order: opts.promptOrder ?? DEFAULT_PROMPT_ORDER,
      interpolate: false,
      text,
    })
    if (typeof scope.effect === 'function') {
      scope.effect(register, 'code-cache: system prompt guidance')
    } else {
      register()
    }
    return true
  } catch {
    return false
  }
}
