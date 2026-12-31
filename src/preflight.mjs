/**
 * Cross-platform preflight health probe and stale daemon generation self-healer.
 * Detects exact-build admission conflicts after binary upgrades, safely stops
 * old `--cbm-daemon-internal` processes, re-probes, and logs to `repairs.log`.
 * @module dsh-code-cache/preflight
 */

import { execFile } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { resolveUpstreamCacheDir } from './storage.mjs'

/** Error phrases indicating an older daemon generation is blocking write paths. */
export const GENERATION_CONFLICT_PATTERNS = [
  'could not be verified safely',
  'pre-coordination or unverified',
  'exact-build admission',
]

/** Default substring matched when looking for background CBM daemon processes. */
export const DEFAULT_DAEMON_PATTERN = 'codebase-memory-mcp --cbm-daemon-internal'

/**
 * Append one timestamped line to `repairs.log` without touching stdout.
 *
 * @param {string} message - Diagnostic message to append.
 * @param {object} [opts] - Options including custom log path.
 */
export function appendRepairLog(message, opts = {}) {
  if (opts.noLog || opts.env?.CBM_PREFLIGHT_NO_LOG) return
  const logPath = opts.logPath
    || opts.env?.CBM_PREFLIGHT_LOG
    || join(resolveUpstreamCacheDir(opts.env), 'logs', 'repairs.log')
  try {
    mkdirSync(dirname(logPath), { recursive: true })
    appendFileSync(logPath, `${new Date().toISOString()} preflight pid=${process.pid} ${message}\n`, 'utf8')
  } catch {
    // Logging must never block startup or recovery.
  }
}

/**
 * Check whether an error text matches a known daemon generation conflict.
 *
 * @param {unknown} text - Stderr or tool error text.
 * @returns {boolean} True when text indicates stale daemon generation conflict.
 */
export function isGenerationConflictText(text) {
  const hay = String(text ?? '').toLowerCase()
  return GENERATION_CONFLICT_PATTERNS.some((phrase) => hay.includes(phrase))
}

/**
 * Probe the CBM binary once using `cli list_projects` with stdin ignored.
 *
 * @param {string} exePath - Path to `codebase-memory-mcp`.
 * @param {object} [opts] - Probe options.
 * @param {number} [opts.timeoutMs=4000] - Hard timeout in ms.
 * @returns {Promise<{ code: 0|1|2|3, status: string, stderr: string }>} Probe result (`0=healthy`, `2=conflict`, `3=timeout`, `1=error`).
 */
export function probeBinary(exePath, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 4000
  if (!exePath || !existsSync(exePath)) {
    return Promise.resolve({ code: 1, status: 'not_found', stderr: 'binary not found' })
  }
  return new Promise((resolve) => {
    let settled = false
    const finish = (value) => {
      if (!settled) {
        settled = true
        resolve(value)
      }
    }
    try {
      const child = execFile(
        exePath,
        ['cli', 'list_projects'],
        { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        (err, _stdout, stderr) => {
          const errText = `${stderr || ''}\n${err?.message || ''}`.trim()
          if (!err) {
            finish({ code: 0, status: 'healthy', stderr: '' })
            return
          }
          if (err.killed || err.signal === 'SIGTERM' || /ETIMEDOUT/i.test(errText)) {
            finish({ code: 3, status: 'timeout', stderr: errText })
            return
          }
          if (isGenerationConflictText(errText)) {
            finish({ code: 2, status: 'generation_conflict', stderr: errText })
            return
          }
          finish({ code: 1, status: 'error', stderr: errText })
        },
      )
      child.stdin?.end()
    } catch (err) {
      finish({ code: 1, status: 'error', stderr: err instanceof Error ? err.message : String(err) })
    }
  })
}

/**
 * List running daemon PIDs matching `pattern`, excluding self, parent, and PID 1.
 *
 * @param {string} [pattern=DEFAULT_DAEMON_PATTERN] - Command-line substring to match.
 * @param {NodeJS.Platform} [platform=process.platform] - Target OS platform.
 * @returns {Promise<number[]>} Candidate daemon PIDs.
 */
export function findDaemonPids(pattern = DEFAULT_DAEMON_PATTERN, platform = process.platform) {
  const safeSkip = new Set([1, process.pid, process.ppid].filter((n) => Number.isInteger(n) && n > 0))
  if (platform === 'win32') {
    const psScript = 'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*cbm-daemon-internal*" } | Select-Object -ExpandProperty ProcessId'
    return new Promise((resolve) => {
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { timeout: 5000, windowsHide: true }, (err, stdout) => {
        if (err) return resolve([])
        const pids = String(stdout || '')
          .split(/\r?\n/)
          .map((line) => Number.parseInt(line.trim(), 10))
          .filter((pid) => Number.isInteger(pid) && pid > 0 && !safeSkip.has(pid))
        resolve(pids)
      })
    })
  }
  return new Promise((resolve) => {
    execFile('pgrep', ['-f', pattern], { timeout: 4000 }, (err, stdout) => {
      if (err) return resolve([])
      const pids = String(stdout || '')
        .split(/\r?\n/)
        .map((line) => Number.parseInt(line.trim(), 10))
        .filter((pid) => Number.isInteger(pid) && pid > 0 && !safeSkip.has(pid))
      resolve(pids)
    })
  })
}

/**
 * Stop stale daemon processes gracefully (SIGTERM), escalating to SIGKILL if needed.
 *
 * @param {object} [opts] - Repair options.
 * @param {string} [opts.reason='manual'] - Reason recorded in `repairs.log`.
 * @param {string} [opts.pattern=DEFAULT_DAEMON_PATTERN] - Daemon match pattern.
 * @param {number} [opts.waitMs=2500] - Grace period before force kill.
 * @param {Function} [opts.findPids] - Injectable PID lookup for tests.
 * @param {Function} [opts.killPid] - Injectable killer for tests.
 * @returns {Promise<{ repaired: boolean, victims: number[], escalated: boolean }>} Termination summary.
 */
export async function stopStaleDaemons(opts = {}) {
  const findPids = opts.findPids || findDaemonPids
  const killPid = opts.killPid || ((pid, signal) => {
    try {
      process.kill(pid, signal)
      return true
    } catch {
      return false
    }
  })
  const pattern = opts.pattern || DEFAULT_DAEMON_PATTERN
  const waitMs = opts.waitMs ?? 2500
  const victims = await findPids(pattern)
  if (!victims.length) {
    appendRepairLog(`repair-skipped reason=${opts.reason || 'manual'} no-pid-matched`, opts)
    return { repaired: false, victims: [], escalated: false }
  }

  appendRepairLog(`repair reason=${opts.reason || 'manual'} victims=${victims.join(',')}`, opts)
  for (const pid of victims) killPid(pid, 'SIGTERM')

  const deadline = Date.now() + waitMs
  let remaining = victims
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100))
    remaining = await findPids(pattern)
    if (!remaining.length) break
  }

  let escalated = false
  if (remaining.length) {
    escalated = true
    for (const pid of remaining) killPid(pid, 'SIGKILL')
    appendRepairLog(`repair escalate=SIGKILL victims=${remaining.join(',')}`, opts)
  }

  return { repaired: true, victims, escalated }
}

/**
 * Run a full preflight check: probe health, heal generation conflicts, and re-probe.
 *
 * @param {string} exePath - Path to `codebase-memory-mcp`.
 * @param {object} [opts] - Injectable probe/stop helpers and logger callbacks.
 * @returns {Promise<{ ok: boolean, repaired: boolean, probeBefore: string, probeAfter: string, victims: number[], message: string }>} Preflight report.
 */
export async function runPreflight(exePath, opts = {}) {
  const probe = opts.probeFn || probeBinary
  const stop = opts.stopFn || stopStaleDaemons
  const before = await probe(exePath, opts)
  if (before.code === 0) {
    appendRepairLog('ok probe=healthy', opts)
    return {
      ok: true,
      repaired: false,
      probeBefore: before.status,
      probeAfter: before.status,
      victims: [],
      message: 'Daemon coordination healthy.',
    }
  }

  if (before.code === 2) {
    const stopRes = await stop({ ...opts, reason: 'generation_conflict' })
    const after = await probe(exePath, opts)
    appendRepairLog(`after-repair probe=${after.status}`, opts)
    return {
      ok: after.code === 0,
      repaired: stopRes.repaired,
      probeBefore: before.status,
      probeAfter: after.status,
      victims: stopRes.victims,
      message: after.code === 0
        ? 'Cleared stale daemon generation and restored health.'
        : `Attempted repair but probe returned ${after.status}.`,
    }
  }

  appendRepairLog(`no-repair probe=${before.status}`, opts)
  return {
    ok: false,
    repaired: false,
    probeBefore: before.status,
    probeAfter: before.status,
    victims: [],
    message: before.stderr || `Preflight probe returned ${before.status}.`,
  }
}

/**
 * Run an explicit repair cycle (used by `/cbm repair` and the P0/P1/P2 repair buttons).
 *
 * @param {string} exePath - Path to `codebase-memory-mcp`.
 * @param {object} [opts] - Optional injectable helpers.
 * @returns {Promise<{ ok: boolean, repaired: boolean, probeBefore: string, probeAfter: string, victims: number[], message: string }>} Repair report.
 */
export async function forceRepairDaemon(exePath, opts = {}) {
  const probe = opts.probeFn || probeBinary
  const stop = opts.stopFn || stopStaleDaemons
  const before = await probe(exePath, opts)
  const stopRes = await stop({ ...opts, reason: 'explicit_repair' })
  const after = await probe(exePath, opts)
  return {
    ok: after.code === 0,
    repaired: stopRes.repaired,
    probeBefore: before.status,
    probeAfter: after.status,
    victims: stopRes.victims,
    message: after.code === 0
      ? 'Daemon repaired and healthy.'
      : `Daemon probe after repair: ${after.status}.`,
  }
}
