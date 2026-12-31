/**
 * Registers all 10 native typed `cbm_*` tools using DSH's strict schema subset
 * so PTC mode renders exact parameter signatures instead of `unknown`.
 * Properly returns registration disposers inside `ctx.effect()`.
 * @module dsh-code-cache/tools
 */

import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { CodeIntelligenceEngine } from './engine.mjs'
import { SEARCH_LABELS, SUPPORTED_SCHEMA_KEYWORDS } from './types.mjs'

const require = createRequire(import.meta.url)
let defineTool = (spec) => spec
try {
  const dshTools = require('@deepseek-ai/dsh-tools')
  if (typeof dshTools.defineTool === 'function') defineTool = dshTools.defineTool
} catch {
  // Use pass-through in standalone tests.
}

/** Wrap plain text as a DSH content block array. */
export function textBlocks(text) {
  return [{ type: 'text', text: String(text ?? '') }]
}

/**
 * Resolve the active session workspace directory from an execution context.
 *
 * @param {object} source - Agent or execution object.
 * @returns {string} Absolute working directory.
 */
export function resolveWorkspace(source) {
  const candidates = [
    source?.session?.header?.cwd,
    source?.agent?.session?.header?.cwd,
    source?.header?.cwd,
    source?.cwd,
    source?.agent?.cwd,
    source?.session?.cwd,
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return resolve(c.trim())
  }
  return process.cwd()
}

/**
 * Recursively verify a JSON Schema object uses only DSH-supported keywords.
 *
 * @param {object} schema - Schema object to validate.
 * @param {string} [path='$'] - Diagnostic path.
 * @returns {string[]} List of unsupported keyword violations (empty when valid).
 */
export function validateSupportedSchema(schema, path = '$') {
  if (!schema || typeof schema !== 'object') return []
  const violations = []
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED_SCHEMA_KEYWORDS.has(key)) {
      violations.push(`${path}: unsupported keyword "${key}"`)
    }
  }
  if (schema.properties && typeof schema.properties === 'object') {
    for (const [prop, sub] of Object.entries(schema.properties)) {
      violations.push(...validateSupportedSchema(sub, `${path}.properties.${prop}`))
    }
  }
  if (schema.items && typeof schema.items === 'object') {
    violations.push(...validateSupportedSchema(schema.items, `${path}.items`))
  }
  return violations
}

/**
 * Build the 10 native CBM tool definitions.
 *
 * @param {object} [runtime={}] - Runtime containing `codeEngine` or `client`.
 * @returns {Array<object>} Array of tool definition specs.
 */
export function createCbmToolDefinitions(runtime = {}) {
  const getEngine = () => {
    if (runtime.codeEngine) return runtime.codeEngine
    if (runtime instanceof CodeIntelligenceEngine) return runtime
    return new CodeIntelligenceEngine({ client: runtime.client })
  }
  const getCwd = (exec) => resolveWorkspace(exec?.agent) || runtime.fallbackCwd || process.cwd()

  const stdOutput = (renderKey, emptyText) => ({
    schema: {
      type: 'object',
      additionalProperties: true,
      properties: {
        ok: { type: 'boolean' },
        degraded: { type: 'boolean' },
        message: { type: 'string' },
        [renderKey]: { type: 'string' },
      },
    },
    render: (_args, value) => {
      if (value?.degraded) return textBlocks(`Code Cache Degraded: ${value?.message || 'Service unavailable'}`)
      const body = value?.[renderKey] || value?.raw || value?.message
      return textBlocks(body || emptyText)
    },
  })

  return [
    {
      name: 'cbm_projects',
      description: 'List all projects currently indexed in codebase-memory-mcp.',
      parameters: {
        reason: { type: 'string', required: true, description: 'Brief explanation of why you are listing projects.' },
      },
      output: stdOutput('raw', 'No projects indexed.'),
      async execute(_args, exec) {
        return getEngine().listProjects(exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Code Cache Projects', kind: 'read', rawInput: args?.reason }),
    },
    {
      name: 'cbm_search',
      description: 'Search the code knowledge graph for symbols, functions, classes, or files.',
      parameters: {
        name_pattern: { type: 'string', description: 'Regex or substring to filter symbol names (e.g. ".*Auth.*").' },
        label: { type: 'string', enum: [...SEARCH_LABELS], description: 'AST node label filter.' },
        file_path_pattern: { type: 'string', description: 'Regex to restrict file paths.' },
        project: { type: 'string', description: 'Indexed project name (auto-resolved from repo/cwd when omitted).' },
        repo: { type: 'string', description: 'Repository root path used to infer project.' },
        limit: { type: 'number', description: 'Maximum number of results (default 50).' },
      },
      output: stdOutput('raw', 'No matching symbols found.'),
      async execute(args, exec) {
        return getEngine().searchSymbols(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Code Cache Search', kind: 'read', rawInput: args?.name_pattern || args?.file_path_pattern || 'all' }),
    },
    {
      name: 'cbm_outline',
      description: 'Get the symbol outline of a source file before reading the full file.',
      parameters: {
        file_path: { type: 'string', required: true, description: 'Relative path to the source file.' },
        project: { type: 'string', description: 'Indexed project name.' },
        repo: { type: 'string', description: 'Repository root path.' },
      },
      output: stdOutput('raw', 'No outline available.'),
      async execute(args, exec) {
        return getEngine().getFileOutline(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'File Outline', kind: 'read', rawInput: args?.file_path }),
    },
    {
      name: 'cbm_snippet',
      description: 'Fetch the exact source snippet for a qualified symbol definition with minimal context.',
      parameters: {
        qualified_name: { type: 'string', required: true, description: 'Full qualified name of the symbol.' },
        file_path: { type: 'string', description: 'Optional file path containing the symbol.' },
        start_line: { type: 'number', description: 'Optional 1-based start line.' },
        max_lines: { type: 'number', description: 'Optional maximum lines to return.' },
        end_line: { type: 'number', description: 'Optional end line (converted to max_lines when start_line is set).' },
        project: { type: 'string', description: 'Indexed project name.' },
        repo: { type: 'string', description: 'Repository root path.' },
      },
      output: stdOutput('snippet', 'No snippet available.'),
      async execute(args, exec) {
        return getEngine().getCodeSnippet(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Code Snippet', kind: 'read', rawInput: args?.qualified_name }),
    },
    {
      name: 'cbm_trace',
      description: 'Trace inbound, outbound, or bidirectional call hierarchies from a symbol.',
      parameters: {
        symbol: { type: 'string', required: true, description: 'Target symbol or function name.' },
        direction: { type: 'string', enum: ['inbound', 'outbound', 'both'], description: 'Call direction (default "both").' },
        max_depth: { type: 'number', description: 'Maximum hop depth (default 3).' },
        project: { type: 'string', description: 'Indexed project name.' },
        repo: { type: 'string', description: 'Repository root path.' },
      },
      output: stdOutput('raw', 'No call paths found.'),
      async execute(args, exec) {
        return getEngine().traceCallPath(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Call Trace', kind: 'read', rawInput: `${args?.symbol} (${args?.direction || 'both'})` }),
    },
    {
      name: 'cbm_arch',
      description: 'Summarize component structure and dependencies for a directory.',
      parameters: {
        directory: { type: 'string', description: 'Optional subdirectory relative to repository root.' },
        depth: { type: 'number', description: 'Analysis depth (default 2).' },
        project: { type: 'string', description: 'Indexed project name.' },
        repo: { type: 'string', description: 'Repository root path.' },
      },
      output: stdOutput('overview', 'No architectural summary available.'),
      async execute(args, exec) {
        return getEngine().getArchitecture(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Architecture', kind: 'read', rawInput: args?.directory || '.' }),
    },
    {
      name: 'cbm_search_code',
      description: 'Fast regex text search over indexed source files.',
      parameters: {
        query: { type: 'string', required: true, description: 'Search pattern or regex.' },
        file_pattern: { type: 'string', description: 'Optional file path filter.' },
        limit: { type: 'number', description: 'Maximum results (default 50).' },
        project: { type: 'string', description: 'Indexed project name.' },
        repo: { type: 'string', description: 'Repository root path.' },
      },
      output: stdOutput('results', 'No matches found.'),
      async execute(args, exec) {
        return getEngine().searchCodeText(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Search Code Text', kind: 'read', rawInput: args?.query }),
    },
    {
      name: 'cbm_index',
      description: 'Build or rebuild the code graph index for a repository through the managed queue.',
      parameters: {
        repo: { type: 'string', description: 'Repository root path (defaults to current cwd).' },
        mode: { type: 'string', enum: ['fast', 'moderate', 'full'], description: 'Indexing quality mode.' },
        persistence: { type: 'boolean', description: 'Persist .codebase-memory/graph.db.zst snapshot.' },
        force: { type: 'boolean', description: 'Bypass autoIndexMaxFiles guard when explicitly requested.' },
      },
      output: stdOutput('message', 'Index operation completed.'),
      async execute(args, exec) {
        return getEngine().indexNow(args?.repo || getCwd(exec), args)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Build Code Cache', kind: 'write', rawInput: args?.repo || '.' }),
    },
    {
      name: 'cbm_status',
      description: 'Inspect index status, scope coverage, watcher state, and node/edge counts.',
      parameters: {
        repo: { type: 'string', description: 'Repository root path.' },
        project: { type: 'string', description: 'Project name override.' },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: true,
          properties: {
            ok: { type: 'boolean' },
            status: { type: 'string' },
            project: { type: 'string' },
            scopeMode: { type: 'string' },
            nodes: { type: 'number' },
            edges: { type: 'number' },
          },
        },
        render: (_args, value) => textBlocks(JSON.stringify(value, null, 2)),
      },
      async execute(args, exec) {
        const engine = getEngine()
        const root = args?.repo || getCwd(exec)
        const meta = await engine.getStatus(root)
        const scope = await engine.probeScope(root)
        return { ok: true, ...meta, scope }
      },
      presentCall: (args) => ({ card: 'generic', title: 'Code Cache Status', kind: 'read', rawInput: args?.repo || '.' }),
    },
    {
      name: 'cbm_changes',
      description: 'Detect changed symbols and impact relative to git HEAD or a base branch.',
      parameters: {
        repo: { type: 'string', description: 'Repository root path.' },
        project: { type: 'string', description: 'Indexed project name.' },
        base_branch: { type: 'string', description: 'Optional git base branch for diff comparison.' },
      },
      output: stdOutput('raw', 'No changes detected.'),
      async execute(args, exec) {
        return getEngine().detectChanges(args?.repo || getCwd(exec), args, exec?.signal)
      },
      presentCall: (args) => ({ card: 'generic', title: 'Detect Changes', kind: 'read', rawInput: args?.base_branch || 'HEAD' }),
    },
  ]
}

/**
 * Register all 10 CBM tools on Cordis `ctx.tools` and return disposers via `ctx.effect`.
 *
 * @param {object} ctx - Cordis context.
 * @param {object} runtime - Runtime containing `codeEngine` or `client`.
 * @returns {string[]} Names of registered tools.
 */
export function registerCbmTools(ctx, runtime = {}) {
  if (!ctx?.tools?.register) return []
  const defs = createCbmToolDefinitions(runtime)
  const registered = []

  for (const def of defs) {
    try {
      const registerOne = () => ctx.tools.register(defineTool(def))
      if (typeof ctx.effect === 'function') {
        ctx.effect(registerOne, `code-cache: tool ${def.name}`)
      } else {
        registerOne()
      }
      registered.push(def.name)
    } catch {
      // Skip duplicate registration.
    }
  }
  return registered
}
