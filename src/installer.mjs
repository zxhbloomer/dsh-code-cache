/**
 * Binary detection, install-source classification, version probing, and
 * controlled `--skip-config` installation for `codebase-memory-mcp`.
 * Uses argument arrays (`spawn`/`execFile`) without `shell: true`.
 * @module dsh-code-cache/installer
 */

import { execFile, spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getDefaultInstallLocation } from './agentPrompts.mjs'
import { findCodebaseMemoryExe, getSearchCandidatePaths } from './client.mjs'
import {
  INSTALL_SOURCE,
  UPSTREAM_INSTALL_PS1_URL,
  UPSTREAM_INSTALL_SH_URL,
} from './types.mjs'

/**
 * Extract a semantic version string (e.g. `0.12.1`) from `--version` output.
 *
 * @param {unknown} raw - Raw stdout string.
 * @returns {string|null} Normalized SemVer string or `null`.
 */
export function parseVersionString(raw) {
  const match = /\bv?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/.exec(String(raw ?? ''))
  return match ? match[1] : null
}

/**
 * Identify how `codebase-memory-mcp` was installed so upgrades choose the right channel.
 *
 * @param {string|null} exePath - Resolved executable path.
 * @param {string} [overridePath=''] - Explicit `config.exePath` override.
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @returns {string} One of `INSTALL_SOURCE`.
 */
export function detectInstallSource(exePath, overridePath = '', env = process.env) {
  if (!exePath) return INSTALL_SOURCE.UNKNOWN
  if (overridePath && exePath === overridePath) return INSTALL_SOURCE.CUSTOM
  if (env.CBM_EXE && exePath === env.CBM_EXE) return INSTALL_SOURCE.CUSTOM
  if (env.CODEBASE_MEMORY_EXE && exePath === env.CODEBASE_MEMORY_EXE) return INSTALL_SOURCE.CUSTOM

  const norm = exePath.replace(/\\/g, '/').toLowerCase()
  if (norm.includes('/node_modules/') || norm.endsWith('.cmd') || norm.includes('/pnpm/') || norm.includes('/npm/')) {
    return INSTALL_SOURCE.NPM
  }
  if (norm.includes('site-packages') || norm.includes('/pipx/') || norm.includes('/python') || norm.includes('/scripts/codebase-memory')) {
    return INSTALL_SOURCE.PIP
  }
  if (norm.includes('/programs/codebase-memory-mcp/') || norm.includes('/.local/bin/codebase-memory-mcp')) {
    return INSTALL_SOURCE.SCRIPT
  }
  return INSTALL_SOURCE.UNKNOWN
}

/**
 * Read the installed binary version via `<exePath> --version`.
 *
 * @param {string|null} exePath - Binary path to query.
 * @param {number} [timeoutMs=4000] - Deadline in ms.
 * @returns {Promise<string|null>} SemVer string or `null` if unavailable.
 */
export function readBinaryVersion(exePath, timeoutMs = 4000) {
  if (!exePath || !existsSync(exePath)) return Promise.resolve(null)
  return new Promise((resolve) => {
    execFile(exePath, ['--version'], { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      if (err) return resolve(null)
      resolve(parseVersionString(`${stdout || ''}\n${stderr || ''}`))
    })
  })
}

/**
 * Build the safe, non-shell command descriptor for installing the binary.
 * Always passes `--skip-config` to avoid altering other AI client configs.
 *
 * @param {'script'|'npm'|'pip'} [method='script'] - Install channel.
 * @param {NodeJS.Platform} [platform=process.platform] - Target OS platform.
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @returns {{ command: string, args: string[], method: string, description: string, targetDir: string, targetExe: string }} Command spec.
 */
export function buildInstallCommandSpec(method = 'script', platform = process.platform, env = process.env) {
  const { targetDir, targetExe } = getDefaultInstallLocation(platform, env)
  if (method === 'npm') {
    const cmd = platform === 'win32' ? 'npm.cmd' : 'npm'
    return {
      command: cmd,
      args: ['install', '-g', 'codebase-memory-mcp'],
      method: 'npm',
      description: `${cmd} install -g codebase-memory-mcp`,
      targetDir,
      targetExe,
    }
  }
  if (method === 'pip') {
    const cmd = platform === 'win32' ? 'pip.exe' : 'pip3'
    return {
      command: cmd,
      args: ['install', 'codebase-memory-mcp'],
      method: 'pip',
      description: `${cmd} install codebase-memory-mcp`,
      targetDir,
      targetExe,
    }
  }
  if (platform === 'win32') {
    return {
      command: 'powershell.exe',
      args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '<downloaded-install.ps1>', '--skip-config'],
      scriptUrl: UPSTREAM_INSTALL_PS1_URL,
      method: 'script',
      description: `Download ${UPSTREAM_INSTALL_PS1_URL} & run install.ps1 --skip-config`,
      targetDir,
      targetExe,
    }
  }
  return {
    command: 'bash',
    args: ['<downloaded-install.sh>', '--skip-config'],
    scriptUrl: UPSTREAM_INSTALL_SH_URL,
    method: 'script',
    description: `Download ${UPSTREAM_INSTALL_SH_URL} & run bash install.sh --skip-config`,
    targetDir,
    targetExe,
  }
}

/**
 * Inspect whether `codebase-memory-mcp` is installed and collect metadata.
 *
 * @param {object} [opts] - Probe options.
 * @param {string} [opts.overridePath=''] - Explicit path from config.
 * @param {NodeJS.ProcessEnv} [opts.env=process.env] - Environment variables.
 * @returns {Promise<{ installed: boolean, exePath: string|null, installSource: string, currentVersion: string|null, searchedPaths: string[] }>} Status report.
 */
export async function inspectBinaryInstallation(opts = {}) {
  const env = opts.env || process.env
  const overridePath = opts.overridePath || ''
  const searchedPaths = getSearchCandidatePaths(env)
  const exePath = findCodebaseMemoryExe(env, overridePath)
  if (!exePath) {
    return {
      installed: false,
      exePath: null,
      installSource: INSTALL_SOURCE.UNKNOWN,
      currentVersion: null,
      searchedPaths,
    }
  }
  const installSource = detectInstallSource(exePath, overridePath, env)
  const currentVersion = opts.versionFn
    ? await opts.versionFn(exePath)
    : await readBinaryVersion(exePath)
  return { installed: true, exePath, installSource, currentVersion, searchedPaths }
}

/**
 * Download an official HTTPS installer script from the allowlisted upstream repo
 * into a temporary file (no piping untrusted shell directly).
 *
 * @param {string} url - Allowlisted raw GitHub URL.
 * @param {string} fileName - Temp file name.
 * @param {typeof fetch} [fetchImpl=globalThis.fetch] - Fetch implementation.
 * @returns {Promise<string>} Path to downloaded temporary script.
 */
async function downloadOfficialScript(url, fileName, fetchImpl = globalThis.fetch) {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'raw.githubusercontent.com' || !parsed.pathname.startsWith('/DeusData/codebase-memory-mcp/')) {
    throw new Error(`Refusing to download installer from non-official URL: ${url}`)
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const res = await fetchImpl(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`)
    const text = await res.text()
    const dir = join(tmpdir(), 'dsh-code-cache-installer')
    mkdirSync(dir, { recursive: true })
    const scriptPath = join(dir, fileName)
    writeFileSync(scriptPath, text, { encoding: 'utf8', mode: 0o700 })
    return scriptPath
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Execute an installation command safely and stream bounded output lines.
 *
 * @param {object} [opts] - Install options.
 * @param {'script'|'npm'|'pip'} [opts.method='script'] - Preferred install channel.
 * @param {boolean} [opts.dryRun=false] - Return the planned command without executing.
 * @param {NodeJS.Platform} [opts.platform=process.platform] - Target OS platform.
 * @param {NodeJS.ProcessEnv} [opts.env=process.env] - Environment variables.
 * @param {Function} [opts.onProgress] - Optional callback receiving log lines.
 * @param {Function} [opts.spawnFn] - Injectable spawn for tests.
 * @param {Function} [opts.fetchFn] - Injectable fetch for tests.
 * @returns {Promise<{ ok: boolean, dryRun?: boolean, exePath: string|null, version: string|null, logTail: string[], command: string }>} Install result.
 */
export async function installBinary(opts = {}) {
  const platform = opts.platform || process.platform
  const env = opts.env || process.env
  const method = opts.method || 'script'
  const spec = buildInstallCommandSpec(method, platform, env)

  if (opts.dryRun) {
    return {
      ok: true,
      dryRun: true,
      exePath: null,
      version: null,
      logTail: [`[dry-run] ${spec.description}`],
      command: spec.description,
    }
  }

  const logTail = []
  const pushLog = (line) => {
    const clean = String(line ?? '').trim()
    if (!clean) return
    logTail.push(clean)
    if (logTail.length > 60) logTail.shift()
    opts.onProgress?.(clean)
  }

  let command = spec.command
  let args = [...spec.args]

  if (method === 'script') {
    const fileName = platform === 'win32' ? 'install.ps1' : 'install.sh'
    pushLog(`Downloading official installer: ${spec.scriptUrl}`)
    const scriptPath = opts.scriptPath || await downloadOfficialScript(spec.scriptUrl, fileName, opts.fetchFn)
    args = platform === 'win32'
      ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '--skip-config']
      : [scriptPath, '--skip-config']
  }

  const spawnFn = opts.spawnFn || spawn
  const exitCode = await new Promise((resolve) => {
    try {
      const child = spawnFn(command, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      child.stdout?.on('data', (chunk) => pushLog(chunk.toString('utf8')))
      child.stderr?.on('data', (chunk) => pushLog(chunk.toString('utf8')))
      child.on('error', (err) => {
        pushLog(`Install error: ${err.message}`)
        resolve(1)
      })
      child.on('close', (code) => resolve(code ?? 1))
    } catch (err) {
      pushLog(`Install spawn failed: ${err.message}`)
      resolve(1)
    }
  })

  const exePath = findCodebaseMemoryExe(env, opts.overridePath || '', platform)
  const version = exePath && !opts.skipVersionCheck ? await readBinaryVersion(exePath) : null
  return {
    ok: exitCode === 0 && Boolean(exePath),
    exePath,
    version,
    logTail,
    command: spec.description,
  }
}
