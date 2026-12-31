/**
 * Repository discovery, path confinement, Windows drive normalization,
 * worktree/nested-git detection, and `.gitignore`-aware file counting.
 * @module dsh-code-cache/discovery
 */

import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { scrub } from './redact.mjs'

/** Default directory exclusions when walking repositories. */
export const DEFAULT_EXCLUDED_DIRS = new Set([
  '.git', '.svn', '.hg', 'node_modules', 'vendor', 'bower_components',
  '.pnpm', '.yarn', '.npm', 'dist', 'build', 'out', 'target', 'bin', 'obj',
  '.next', '.nuxt', '.turbo', '.cache', '.parcel-cache', '.svelte-kit',
  '.pytest_cache', '__pycache__', '.mypy_cache', '.ruff_cache',
  'coverage', '.nyc_output', 'tmp', 'temp', '.gradle', '.kotlin', '.cxx',
  '.idea', '.venv', 'venv', 'DerivedData', 'Pods',
])

/** File extensions skipped as binary or non-code assets. */
export const BINARY_EXTENSIONS = new Set([
  '.exe', '.dll', '.so', '.dylib', '.bin', '.obj', '.o', '.a', '.lib',
  '.class', '.jar', '.war', '.ear', '.zip', '.tar', '.gz', '.tgz', '.bz2',
  '.7z', '.rar', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.webp', '.bmp',
  '.tiff', '.svgz', '.mp3', '.mp4', '.wav', '.avi', '.mov', '.flv', '.webm',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.woff', '.woff2',
  '.ttf', '.eot', '.otf', '.wasm', '.pyc', '.pyo', '.pyd', '.zst',
])

/** Sensitive file name patterns excluded from discovery. */
export const SENSITIVE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /\.keystore$/i,
  /^id_rsa(\..+)?$/i,
  /^id_ed25519(\..+)?$/i,
  /credential/i,
  /secret/i,
  /\.npmrc$/i,
  /\.dockercfg$/i,
]

/** Extension-to-language mapping used during repository discovery. */
export const EXTENSION_LANGUAGE_MAP = {
  '.js': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript', '.jsx': 'javascript',
  '.ts': 'typescript', '.mts': 'typescript', '.cts': 'typescript', '.tsx': 'typescript',
  '.py': 'python', '.pyw': 'python', '.rs': 'rust', '.go': 'go',
  '.c': 'c', '.h': 'c', '.cpp': 'cpp', '.hpp': 'cpp', '.cc': 'cpp', '.cxx': 'cpp',
  '.cs': 'csharp', '.java': 'java', '.rb': 'ruby', '.php': 'php',
  '.swift': 'swift', '.kt': 'kotlin', '.kts': 'kotlin', '.scala': 'scala',
  '.sh': 'shell', '.bash': 'shell', '.zsh': 'shell', '.ps1': 'powershell',
  '.sql': 'sql', '.vue': 'vue', '.svelte': 'svelte', '.dart': 'dart',
  '.html': 'html', '.htm': 'html', '.css': 'css', '.scss': 'scss', '.less': 'less',
}

/** Max single source file size considered during fallback walk (2 MB). */
export const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024

/** Matches Windows drive paths (`D:\...` or `D:/...`) or POSIX absolute paths. */
export const ABSOLUTE_PATH_REGEX = /(?:^|[\s'"=(])([A-Za-z]:[\\/][^\s'"()]+|\/[^\s'"()]+)/

/**
 * Normalize a filesystem path for cross-platform comparison.
 * Converts backslashes to `/` and uppercases Windows drive letters (`d:/` -> `D:/`).
 *
 * @param {string} rawPath - Raw absolute or relative path.
 * @returns {string} Canonical POSIX-style comparison key without trailing slash.
 */
export function normalizeComparePath(rawPath) {
  let norm = String(rawPath || '').trim().replace(/\\/g, '/')
  if (/^[a-z]:/.test(norm)) {
    norm = `${norm[0].toUpperCase()}${norm.slice(1)}`
  }
  while (norm.length > 1 && norm.endsWith('/') && !/^[A-Za-z]:\/$/.test(norm)) {
    norm = norm.slice(0, -1)
  }
  return norm
}

/**
 * Check whether two paths refer to the same location across slash/drive-case styles.
 *
 * @param {string} a - First path.
 * @param {string} b - Second path.
 * @returns {boolean} True when normalized paths match.
 */
export function pathsEqual(a, b) {
  const na = normalizeComparePath(a)
  const nb = normalizeComparePath(b)
  if (!na || !nb) return false
  // Windows paths are case-insensitive on the filesystem.
  if (/^[A-Za-z]:/.test(na) && /^[A-Za-z]:/.test(nb)) {
    return na.toLowerCase() === nb.toLowerCase()
  }
  return na === nb
}

/**
 * Check whether `targetPath` is equal to or nested inside `parentPath`.
 *
 * @param {string} parentPath - Candidate ancestor path.
 * @param {string} targetPath - Candidate descendant path.
 * @returns {boolean} True if `targetPath` lies within `parentPath`.
 */
export function isPathInside(parentPath, targetPath) {
  const parent = normalizeComparePath(parentPath)
  const target = normalizeComparePath(targetPath)
  if (!parent || !target) return false
  const isWin = /^[A-Za-z]:/.test(parent) && /^[A-Za-z]:/.test(target)
  const p = isWin ? parent.toLowerCase() : parent
  const t = isWin ? target.toLowerCase() : target
  if (p === t) return true
  const prefix = p.endsWith('/') ? p : `${p}/`
  return t.startsWith(prefix)
}

/**
 * Return the final segment of either a POSIX or Windows path.
 *
 * @param {string} value - Input path string.
 * @returns {string} Base filename or directory name.
 */
export function baseNameAny(value) {
  const norm = String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '')
  const idx = norm.lastIndexOf('/')
  return idx >= 0 ? norm.slice(idx + 1) : norm
}

/**
 * Derive a codebase-memory-mcp compatible project slug from a repository root path.
 * Preserves the real Windows drive letter (`D:\2026_project\00_scm` -> `D-2026_project-00_scm`).
 *
 * @param {string} repoPath - Absolute repository path.
 * @returns {string} Deterministic project name slug.
 */
export function cbmProjectName(repoPath) {
  const norm = normalizeComparePath(repoPath)
  const driveMatch = /^([A-Za-z]):/.exec(norm)
  if (driveMatch) {
    const drive = driveMatch[1].toUpperCase()
    const rest = norm.slice(2).replace(/^\/+/, '').replace(/\/+/g, '-')
    return rest ? `${drive}-${rest}` : drive
  }
  const slug = norm.replace(/^\/+/, '').replace(/\/+/g, '-')
  return slug || 'root'
}

/** Compatibility alias matching `@lovedolove/dsh-codebase-memory-mcp`. */
export const projectNameFromPath = cbmProjectName

/**
 * Parse `list_projects` output (JSON envelope, bare JSON array/object, or table)
 * into `Array<{ project: string, rootPath: string, nodes?: number, edges?: number }>`.
 * Supports both POSIX `/` and Windows `D:\...` paths, including spaces.
 *
 * @param {unknown} rawOutput - Raw response from MCP tool or CLI `--format json`.
 * @returns {Array<{ project: string, rootPath: string, nodes?: number, edges?: number }>} Parsed project list.
 */
export function parseProjectsOutput(rawOutput) {
  let text = ''
  if (rawOutput && typeof rawOutput === 'object') {
    if (Array.isArray(rawOutput.projects)) {
      return rawOutput.projects
        .map((p) => {
          if (typeof p === 'string') return null
          const project = p.project || p.name
          const rootPath = p.root_path || p.rootPath || p.path
          if (!project || !rootPath) return null
          return {
            project: String(project),
            rootPath: String(rootPath),
            nodes: Number.isFinite(p.nodes) ? p.nodes : undefined,
            edges: Number.isFinite(p.edges) ? p.edges : undefined,
          }
        })
        .filter(Boolean)
    }
    if (Array.isArray(rawOutput.content)) {
      text = rawOutput.content
        .filter((block) => block?.type === 'text')
        .map((block) => String(block.text ?? ''))
        .join('\n')
    } else if (typeof rawOutput.raw === 'string') {
      text = rawOutput.raw
    }
  } else {
    text = String(rawOutput ?? '')
  }

  const trimmed = text.trim()
  if (!trimmed) return []

  // Preferred path: parse structured JSON.
  try {
    const parsed = JSON.parse(trimmed)
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.projects)
        ? parsed.projects
        : null
    if (list) {
      return list
        .map((p) => {
          if (!p || typeof p !== 'object') return null
          const project = p.project || p.name
          const rootPath = p.root_path || p.rootPath || p.path
          if (!project || !rootPath) return null
          return {
            project: String(project),
            rootPath: String(rootPath),
            nodes: Number.isFinite(p.nodes) ? p.nodes : undefined,
            edges: Number.isFinite(p.edges) ? p.edges : undefined,
          }
        })
        .filter(Boolean)
    }
    if (Array.isArray(parsed?.content)) {
      return parseProjectsOutput(parsed)
    }
  } catch {
    // Fall back to line-based parser for older CLI text tables.
  }

  // Tolerant fallback: match `<slug>  <absolute path (may contain spaces)>`.
  const results = []
  for (const line of trimmed.split(/\r?\n/)) {
    const clean = line.trim()
    if (!clean || clean.startsWith('PROJECT') || clean.startsWith('---')) continue
    const match = /^(\S+)\s+((?:[A-Za-z]:[\\/]|\/).+?)(?:\s{2,}(\d+))?$/.exec(clean)
    if (match) {
      results.push({
        project: match[1],
        rootPath: match[2].trim(),
        nodes: match[3] ? Number(match[3]) : undefined,
      })
    }
  }
  return results
}

/**
 * Resolve a target path strictly inside `repoRoot`. Rejects traversal (`..`)
 * and symlinks that escape the repository boundary.
 *
 * @param {string} repoRoot - Repository root directory.
 * @param {string} targetPath - Relative or absolute path to check.
 * @returns {string|null} POSIX relative path, `.` for root, or `null` if out of bounds.
 */
export function resolveSafeRepoPath(repoRoot, targetPath) {
  if (!repoRoot || !targetPath) return null
  const absRoot = resolve(repoRoot)
  const absTarget = isAbsolute(targetPath) ? resolve(targetPath) : resolve(absRoot, targetPath)

  const rel = relative(absRoot, absTarget)
  if (rel.startsWith('..') || isAbsolute(rel)) return null
  if (rel === '') return '.'

  try {
    if (existsSync(absTarget)) {
      const realTarget = realpathSync(absTarget)
      const realRoot = realpathSync(absRoot)
      const realRel = relative(realRoot, realTarget)
      if (realRel.startsWith('..') || isAbsolute(realRel)) return null
    }
  } catch {
    return null
  }

  return rel.split(sep).join('/')
}

/**
 * Resolve a file or directory string to an existing directory path.
 *
 * @param {string} target - File or directory path.
 * @returns {string|undefined} Real directory path, or `undefined` if inaccessible.
 */
export function resolveExistingDirectory(target) {
  if (!target || typeof target !== 'string') return undefined
  try {
    const real = realpathSync(target)
    return statSync(real).isDirectory() ? real : dirname(real)
  } catch {
    return undefined
  }
}

/**
 * Find the nearest ancestor git working tree root.
 * Treats `.git` as either a directory (standard checkout) or file (linked worktree).
 *
 * @param {string} startPath - Existing file or directory path.
 * @returns {{ root: string, isWorktree: boolean }|null} Git root descriptor or `null`.
 */
export function gitRootOf(startPath) {
  const startDir = resolveExistingDirectory(startPath)
  if (!startDir) return null
  let current = startDir
  for (;;) {
    const dotGit = join(current, '.git')
    if (existsSync(dotGit)) {
      let isWorktree = false
      try {
        isWorktree = statSync(dotGit).isFile()
      } catch {
        isWorktree = false
      }
      return { root: current, isWorktree }
    }
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

/**
 * Discover nested independent git repositories and top-level code directories
 * under a workspace root (bounded depth & timeout-safe).
 *
 * @param {string} workspaceRoot - Parent directory to inspect.
 * @param {object} [opts] - Discovery options.
 * @param {number} [opts.maxDepth=2] - Maximum folder nesting depth.
 * @param {number} [opts.maxEntries=80] - Maximum child directories returned.
 * @returns {Array<{ relPath: string, absPath: string, isGitRepo: boolean, isWorktree: boolean }>} Discovered directories.
 */
export function discoverNestedDirectories(workspaceRoot, opts = {}) {
  const absRoot = resolveExistingDirectory(workspaceRoot)
  if (!absRoot) return []
  const maxDepth = opts.maxDepth ?? 2
  const maxEntries = opts.maxEntries ?? 80
  const results = []

  function walk(dir, depth) {
    if (depth > maxDepth || results.length >= maxEntries) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (results.length >= maxEntries) break
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('.') || DEFAULT_EXCLUDED_DIRS.has(entry.name)) continue

      const absPath = join(dir, entry.name)
      const relPath = relative(absRoot, absPath).split(sep).join('/')
      const dotGit = join(absPath, '.git')
      let isGitRepo = false
      let isWorktree = false
      if (existsSync(dotGit)) {
        isGitRepo = true
        try {
          isWorktree = statSync(dotGit).isFile()
        } catch {
          isWorktree = false
        }
      }

      if (depth === 1 || isGitRepo) {
        results.push({ relPath, absPath, isGitRepo, isWorktree })
      }
      if (!isGitRepo && depth < maxDepth) {
        walk(absPath, depth + 1)
      }
    }
  }

  walk(absRoot, 1)
  return results
}

/**
 * Extract the filesystem path referenced by a tool call (`read`, `grep`, or `bash`).
 * Supports both POSIX `/` and Windows `D:\...` paths.
 *
 * @param {{ name?: string, arguments?: object }} exec - Tool execution object.
 * @returns {string|undefined} Observed target path if present.
 */
export function extractObservedPath(exec) {
  const args = exec && typeof exec.arguments === 'object' && exec.arguments !== null ? exec.arguments : {}
  if (exec?.name === 'read') {
    return typeof args.file_path === 'string' && args.file_path.trim() ? args.file_path.trim() : undefined
  }
  if (exec?.name === 'grep') {
    return typeof args.path === 'string' && args.path.trim() ? args.path.trim() : undefined
  }
  if (exec?.name === 'bash') {
    const match = ABSOLUTE_PATH_REGEX.exec(String(args.command ?? ''))
    return match ? match[1] : undefined
  }
  return undefined
}

/**
 * Return whether a relative path or filename looks like a secret/sensitive file.
 *
 * @param {string} relPath - File path to check.
 * @returns {boolean} True if sensitive.
 */
export function isSensitiveOrSecret(relPath) {
  const name = basename(relPath)
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(name))
}

/**
 * Check whether a file appears to be binary by extension or null byte probe.
 *
 * @param {string} absPath - File path on disk.
 * @param {string} [ext] - Optional precomputed lowercase extension.
 * @returns {boolean} True if binary.
 */
export function isBinaryFile(absPath, ext = extname(absPath).toLowerCase()) {
  if (BINARY_EXTENSIONS.has(ext)) return true
  try {
    if (!existsSync(absPath)) return false
    const buf = readFileSync(absPath)
    const sampleLength = Math.min(buf.length, 1024)
    for (let i = 0; i < sampleLength; i += 1) {
      if (buf[i] === 0) return true
    }
  } catch {
    return false
  }
  return false
}

/**
 * Parse `.gitignore` / `.cbmignore` content into ordered regex match rules.
 *
 * @param {string} content - Raw ignore file text.
 * @returns {Array<{ regex: RegExp, negated: boolean, isDirOnly: boolean, pattern: string }>} Parsed rules.
 */
export function parseGitignoreContent(content) {
  const rules = []
  if (typeof content !== 'string') return rules

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    let negated = false
    let pattern = line
    if (pattern.startsWith('!')) {
      negated = true
      pattern = pattern.slice(1)
    }

    const isDirOnly = pattern.endsWith('/')
    if (isDirOnly) pattern = pattern.slice(0, -1)
    if (!pattern) continue

    let regexStr = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '§§')
      .replace(/\*/g, '[^/]*')
      .replace(/§§/g, '.*')
      .replace(/\?/g, '[^/]')

    if (pattern.startsWith('/')) {
      regexStr = `^${regexStr.slice(1)}`
    } else {
      regexStr = `(^|/)${regexStr}`
    }
    regexStr += isDirOnly ? '(/|$)' : '($|/)'

    try {
      rules.push({ regex: new RegExp(regexStr), negated, isDirOnly, pattern: line })
    } catch {
      // Ignore malformed pattern lines rather than failing discovery.
    }
  }
  return rules
}

/**
 * Evaluate parsed ignore rules against a POSIX relative path.
 *
 * @param {string} relPath - Path relative to repository root.
 * @param {Array<{ regex: RegExp, negated: boolean, isDirOnly: boolean }>} rules - Parsed ignore rules.
 * @param {boolean} [isDir=false] - Whether the path is a directory.
 * @returns {boolean} True if ignored.
 */
export function matchesGitignore(relPath, rules, isDir = false) {
  const normalized = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '')
  let ignored = false
  for (const rule of rules) {
    if (rule.isDirOnly && !isDir) continue
    if (rule.regex.test(normalized)) {
      ignored = !rule.negated
    }
  }
  return ignored
}

/**
 * Count repository files using `git ls-files -co --exclude-standard` when
 * inside a git repo, falling back cleanly to a `.gitignore`-aware walk (for
 * non-git folders or Windows `dubious ownership` errors).
 *
 * @param {string} repoRoot - Repository root directory.
 * @param {number} [limit=20000] - Stop counting once exceeded.
 * @param {number} [timeoutMs=5000] - Deadline for `git ls-files`.
 * @returns {Promise<{ count: number, source: 'git'|'walk', overCap: boolean }>} File estimate.
 */
export async function countFilesAccurate(repoRoot, limit = 20000, timeoutMs = 5000) {
  const absRoot = resolve(repoRoot)
  if (!existsSync(absRoot)) return { count: 0, source: 'walk', overCap: false }

  if (existsSync(join(absRoot, '.git'))) {
    const gitCount = await new Promise((resolvePromise) => {
      execFile(
        'git',
        ['-C', absRoot, 'ls-files', '-co', '--exclude-standard', '-z'],
        { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
        (err, stdout) => {
          if (err || typeof stdout !== 'string') {
            resolvePromise(null)
            return
          }
          let count = 0
          for (let i = 0; i < stdout.length; i += 1) {
            if (stdout.charCodeAt(i) === 0) {
              count += 1
              if (count > limit) break
            }
          }
          resolvePromise(count)
        },
      )
    })
    if (gitCount !== null) {
      return { count: gitCount, source: 'git', overCap: gitCount > limit }
    }
  }

  // Fallback walk honors .gitignore and default excluded directories.
  const files = discoverRepository(absRoot, { maxFiles: limit + 1, skipBinaryCheck: true })
  return { count: files.length, source: 'walk', overCap: files.length > limit }
}

/**
 * Walk a repository safely and return discovered source files.
 *
 * @param {string} repoRoot - Repository root directory.
 * @param {object} [opts] - Walk options.
 * @param {number} [opts.maxFiles=50000] - Maximum files to collect.
 * @param {boolean} [opts.skipBinaryCheck=false] - Skip file content null-byte sniff for speed.
 * @returns {Array<{ relPath: string, absPath: string, size: number, mtimeMs: number, language: string }>} Discovered files.
 */
export function discoverRepository(repoRoot, opts = {}) {
  const absRoot = resolve(repoRoot)
  if (!existsSync(absRoot)) {
    throw new Error(`Repository path does not exist: ${repoRoot}`)
  }

  const gitignoreRules = []
  for (const name of ['.gitignore', '.cbmignore']) {
    const ignoreFile = join(absRoot, name)
    if (existsSync(ignoreFile)) {
      try {
        gitignoreRules.push(...parseGitignoreContent(readFileSync(ignoreFile, 'utf8')))
      } catch {
        // Skip unreadable ignore file.
      }
    }
  }

  const results = []
  const maxFiles = opts.maxFiles || 50000
  const skipBinaryCheck = Boolean(opts.skipBinaryCheck)

  function walk(currentDir) {
    if (results.length >= maxFiles) return
    let entries = []
    try {
      entries = readdirSync(currentDir, { withFileTypes: true })
    } catch {
      return
    }

    for (const entry of entries) {
      if (results.length >= maxFiles) break
      const absPath = join(currentDir, entry.name)
      const safeRel = resolveSafeRepoPath(absRoot, absPath)
      if (!safeRel) continue

      if (entry.isDirectory()) {
        if (DEFAULT_EXCLUDED_DIRS.has(entry.name)) continue
        if (matchesGitignore(safeRel, gitignoreRules, true)) continue
        walk(absPath)
      } else if (entry.isFile()) {
        if (isSensitiveOrSecret(safeRel)) continue
        if (matchesGitignore(safeRel, gitignoreRules, false)) continue
        const ext = extname(entry.name).toLowerCase()
        if (BINARY_EXTENSIONS.has(ext)) continue

        try {
          const st = lstatSync(absPath)
          if (st.size > MAX_FILE_SIZE_BYTES) continue
          if (!skipBinaryCheck && isBinaryFile(absPath, ext)) continue
          results.push({
            relPath: safeRel,
            absPath,
            size: st.size,
            mtimeMs: st.mtimeMs,
            language: EXTENSION_LANGUAGE_MAP[ext] || 'unknown',
          })
        } catch {
          continue
        }
      }
    }
  }

  walk(absRoot)
  return results
}

/**
 * Scrub secrets from a code snippet prior to returning it to the model.
 *
 * @param {string} content - Raw snippet text.
 * @returns {string} Redacted snippet text.
 */
export function sanitizeCodeContent(content) {
  if (typeof content !== 'string') return ''
  return scrub(content).scrubbed
}
