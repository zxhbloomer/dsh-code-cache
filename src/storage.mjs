/**
 * Shared local storage helpers: DSH plugin data root, upstream CBM cache root,
 * atomic JSON persistence (`.tmp` -> `rename`), and cache disk usage estimation.
 * @module dsh-code-cache/storage
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/**
 * Resolve the plugin's persistent data directory.
 * Defaults to `$DSH_HOME/codebase-memory` or `~/.dsh/codebase-memory`.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @returns {string} Absolute plugin data directory.
 */
export function resolvePluginHome(env = process.env) {
  if (env.DSH_HOME && env.DSH_HOME.trim()) {
    return join(env.DSH_HOME.trim(), 'codebase-memory')
  }
  return join(homedir(), '.dsh', 'codebase-memory')
}

/**
 * Resolve the upstream `codebase-memory-mcp` graph cache directory.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @returns {string} Absolute cache directory path.
 */
export function resolveUpstreamCacheDir(env = process.env) {
  if (env.CBM_CACHE_DIR && env.CBM_CACHE_DIR.trim()) {
    return env.CBM_CACHE_DIR.trim()
  }
  const home = env.USERPROFILE || env.HOME || homedir()
  return join(home, '.cache', 'codebase-memory-mcp')
}

/**
 * Read and parse a JSON file safely, returning `fallback` when absent or corrupt.
 *
 * @template T
 * @param {string} filePath - Target JSON path.
 * @param {T} fallback - Value returned when reading fails.
 * @returns {T} Parsed object or fallback.
 */
export function readJsonSafe(filePath, fallback) {
  try {
    if (!existsSync(filePath)) return fallback
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

/**
 * Write JSON atomically using a temp file and rename so crashes or concurrent
 * tabs never leave truncated JSON on disk.
 *
 * @param {string} filePath - Destination JSON path.
 * @param {unknown} data - Serializable payload.
 * @returns {boolean} True if persisted cleanly.
 */
export function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  try {
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8')
    renameSync(tmpPath, filePath)
    return true
  } catch {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath)
    } catch {
      // Ignore cleanup failure.
    }
    return false
  }
}

/**
 * Measure total disk size of a directory with bounded entry traversal.
 *
 * @param {string} dirPath - Directory to measure.
 * @param {number} [maxEntries=5000] - Traversal cap to prevent UI stalls.
 * @returns {{ bytes: number, files: number, exists: boolean, truncated: boolean }} Disk usage summary.
 */
export function measureDirectorySize(dirPath, maxEntries = 5000) {
  if (!dirPath || !existsSync(dirPath)) {
    return { bytes: 0, files: 0, exists: false, truncated: false }
  }
  let bytes = 0
  let files = 0
  let visited = 0
  let truncated = false
  const stack = [dirPath]

  while (stack.length > 0) {
    const current = stack.pop()
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      visited += 1
      if (visited > maxEntries) {
        truncated = true
        return { bytes, files, exists: true, truncated }
      }
      const fullPath = join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(fullPath)
      } else if (entry.isFile()) {
        try {
          bytes += statSync(fullPath).size
          files += 1
        } catch {
          // Skip unreadable files.
        }
      }
    }
  }
  return { bytes, files, exists: true, truncated }
}
