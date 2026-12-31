/**
 * Low-frequency release check (with ETag caching) and 5-step safe binary update
 * pipeline for `codebase-memory-mcp`:
 *   1. Record current version
 *   2. Stop active daemon cleanly (prevents Windows file locks & generation conflict)
 *   3. Run channel-matched update (`script`/`npm`/`pip`) keeping `--skip-config`
 *   4. Verify `--version` actually changed and run preflight health probe
 *   5. Refresh client `exePath` and persist summary
 * @module dsh-code-cache/updater
 */

import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { inspectBinaryInstallation, installBinary, parseVersionString, readBinaryVersion } from './installer.mjs'
import { runPreflight, stopStaleDaemons } from './preflight.mjs'
import { readJsonSafe, resolvePluginHome, writeJsonAtomic } from './storage.mjs'
import {
  DEFAULT_UPDATE_CHECK_INTERVAL_HOURS,
  INSTALL_SOURCE,
  UPSTREAM_RELEASES_API,
  UPSTREAM_RELEASES_PAGE,
} from './types.mjs'

/**
 * Compare two SemVer strings (`a` vs `b`).
 *
 * @param {string|null} a - First version.
 * @param {string|null} b - Second version.
 * @returns {number} `-1` if `a < b`, `0` if equal, `1` if `a > b`.
 */
export function compareSemver(a, b) {
  const pa = parseVersionString(a)
  const pb = parseVersionString(b)
  if (!pa || !pb) return 0
  const [coreA, preA] = pa.split('-')
  const [coreB, preB] = pb.split('-')
  const numsA = coreA.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const numsB = coreB.split('.').map((n) => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < 3; i += 1) {
    if (numsA[i] < numsB[i]) return -1
    if (numsA[i] > numsB[i]) return 1
  }
  if (!preA && preB) return 1
  if (preA && !preB) return -1
  if (preA && preB) return preA < preB ? -1 : preA > preB ? 1 : 0
  return 0
}

/** Path to the cached release check file. */
export function getUpdateCachePath(env = process.env) {
  return join(resolvePluginHome(env), 'update_check.json')
}

/**
 * Check GitHub Releases for a newer `codebase-memory-mcp` version with ETag caching.
 * Silently falls back to cached data when offline or rate-limited.
 *
 * @param {object} [opts] - Check options.
 * @param {string|null} [opts.currentVersion] - Currently installed version.
 * @param {string} [opts.installSource] - Detected install channel.
 * @param {boolean} [opts.force=false] - Bypass cache TTL.
 * @param {boolean} [opts.enabled=true] - Disable network checks in air-gapped environments.
 * @param {number} [opts.intervalHours=DEFAULT_UPDATE_CHECK_INTERVAL_HOURS] - Cache TTL in hours.
 * @param {typeof fetch} [opts.fetchFn=globalThis.fetch] - Fetch implementation.
 * @param {NodeJS.ProcessEnv} [opts.env=process.env] - Environment variables.
 * @returns {Promise<object>} Cached or refreshed update check record.
 */
export async function checkForBinaryUpdate(opts = {}) {
  const env = opts.env || process.env
  const cachePath = opts.cachePath || getUpdateCachePath(env)
  const cached = readJsonSafe(cachePath, null)
  const intervalMs = (opts.intervalHours ?? DEFAULT_UPDATE_CHECK_INTERVAL_HOURS) * 3600_000
  const currentVersion = opts.currentVersion ?? cached?.currentVersion ?? null
  const installSource = opts.installSource ?? cached?.installSource ?? INSTALL_SOURCE.UNKNOWN

  const base = {
    currentVersion,
    latestVersion: cached?.latestVersion ?? null,
    releaseUrl: cached?.releaseUrl || UPSTREAM_RELEASES_PAGE,
    releaseNotesSummary: cached?.releaseNotesSummary || '',
    etag: cached?.etag || null,
    checkedAt: cached?.checkedAt || null,
    installSource,
    updateAvailable: Boolean(currentVersion && cached?.latestVersion && compareSemver(currentVersion, cached.latestVersion) < 0),
    offlineFallback: false,
  }

  if (opts.enabled === false) {
    return base
  }

  if (!opts.force && cached?.checkedAt) {
    const ageMs = Date.now() - Date.parse(cached.checkedAt)
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < intervalMs) {
      return base
    }
  }

  const fetchImpl = opts.fetchFn || globalThis.fetch
  if (typeof fetchImpl !== 'function') {
    return { ...base, offlineFallback: true }
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'dsh-code-cache/1.0.0',
  }
  if (cached?.etag) headers['If-None-Match'] = cached.etag

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 5000)

  try {
    const res = await fetchImpl(UPSTREAM_RELEASES_API, { headers, signal: controller.signal })
    if (res.status === 304 && cached) {
      const refreshed = {
        ...base,
        checkedAt: new Date().toISOString(),
      }
      writeJsonAtomic(cachePath, refreshed)
      return refreshed
    }
    if (!res.ok) {
      return { ...base, offlineFallback: true }
    }
    const payload = await res.json()
    const latestVersion = parseVersionString(payload?.tag_name || payload?.name)
    let releaseUrl = UPSTREAM_RELEASES_PAGE
    if (typeof payload?.html_url === 'string') {
      try {
        const parsedUrl = new URL(payload.html_url)
        if (parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'github.com') {
          releaseUrl = payload.html_url
        }
      } catch {
        releaseUrl = UPSTREAM_RELEASES_PAGE
      }
    }
    const next = {
      currentVersion,
      latestVersion,
      releaseUrl,
      releaseNotesSummary: String(payload?.body || '').slice(0, 400).trim(),
      etag: res.headers?.get?.('etag') || cached?.etag || null,
      checkedAt: new Date().toISOString(),
      installSource,
      updateAvailable: Boolean(currentVersion && latestVersion && compareSemver(currentVersion, latestVersion) < 0),
      offlineFallback: false,
    }
    writeJsonAtomic(cachePath, next)
    return next
  } catch {
    return { ...base, offlineFallback: true }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Ask the binary to stop its background daemon cleanly (`daemon stop`).
 *
 * @param {string} exePath - Path to `codebase-memory-mcp`.
 * @param {number} [timeoutMs=4000] - Stop command deadline.
 */
function runDaemonStop(exePath, timeoutMs = 4000) {
  return new Promise((resolve) => {
    execFile(exePath, ['daemon', 'stop'], { timeout: timeoutMs, windowsHide: true }, () => resolve())
  })
}

/**
 * Execute the 5-step atomic update cycle for `codebase-memory-mcp`.
 *
 * @param {object} [opts] - Update execution options and test hooks.
 * @returns {Promise<{ ok: boolean, fromVersion: string|null, toVersion: string|null, changed: boolean, daemonHealthy: boolean, logTail: string[], message: string }>} Update report.
 */
export async function performSafeBinaryUpdate(opts = {}) {
  const env = opts.env || process.env
  const logTail = []
  const pushLog = (line) => {
    const clean = String(line ?? '').trim()
    if (!clean) return
    logTail.push(clean)
    if (logTail.length > 60) logTail.shift()
    opts.onProgress?.(clean)
  }

  const info = opts.binaryInfo || await inspectBinaryInstallation({ env, overridePath: opts.overridePath })
  const fromVersion = info.currentVersion
  if (!info.installed || !info.exePath) {
    return {
      ok: false,
      fromVersion: null,
      toVersion: null,
      changed: false,
      daemonHealthy: false,
      logTail: ['Binary not installed; run install instead.'],
      message: 'codebase-memory-mcp is not installed yet.',
    }
  }

  if (info.installSource === INSTALL_SOURCE.CUSTOM) {
    return {
      ok: false,
      fromVersion,
      toVersion: fromVersion,
      changed: false,
      daemonHealthy: false,
      logTail: [`Custom binary at ${info.exePath} must be replaced manually or via the update prompt.`],
      message: 'Custom CBM_EXE path detected; use the update prompt to replace it safely.',
    }
  }

  // Step 1-2: Stop active client child and any background daemon generation.
  pushLog(`Stopping active daemon before updating from ${fromVersion || 'unknown'}...`)
  opts.client?.stopChildOnly?.()
  await (opts.daemonStopFn ? opts.daemonStopFn(info.exePath) : runDaemonStop(info.exePath))
  await (opts.stopStaleFn ? opts.stopStaleFn({ reason: 'pre_update', env }) : stopStaleDaemons({ reason: 'pre_update', env }))

  // Step 3: Run channel-matched installer (keeps --skip-config).
  const method = info.installSource === INSTALL_SOURCE.NPM
    ? 'npm'
    : info.installSource === INSTALL_SOURCE.PIP
      ? 'pip'
      : 'script'
  const installFn = opts.installFn || installBinary
  const installRes = await installFn({
    method,
    env,
    platform: opts.platform || process.platform,
    onProgress: pushLog,
  })

  // Step 4: Verify version after update and probe daemon coordination health.
  const targetExe = installRes.exePath || info.exePath
  const toVersion = opts.versionFn ? await opts.versionFn(targetExe) : await readBinaryVersion(targetExe)
  const preflightFn = opts.preflightFn || runPreflight
  const preflight = await preflightFn(targetExe, { env })
  const daemonHealthy = Boolean(preflight?.ok)

  // Step 5: Hot-refresh running client path (no DSH restart needed).
  opts.client?.refreshExePath?.(opts.overridePath || '')
  const changed = Boolean(fromVersion && toVersion && compareSemver(fromVersion, toVersion) < 0)

  const cachePath = opts.cachePath || getUpdateCachePath(env)
  writeJsonAtomic(cachePath, {
    currentVersion: toVersion || fromVersion,
    latestVersion: opts.targetVersion || toVersion || fromVersion,
    releaseUrl: UPSTREAM_RELEASES_PAGE,
    releaseNotesSummary: '',
    etag: null,
    checkedAt: new Date().toISOString(),
    installSource: info.installSource,
    updateAvailable: false,
  })

  const ok = Boolean(installRes.ok && daemonHealthy)
  return {
    ok,
    fromVersion,
    toVersion,
    changed,
    daemonHealthy,
    logTail: [...logTail, ...(installRes.logTail || [])].slice(-60),
    message: ok
      ? `Updated ${fromVersion || 'unknown'} → ${toVersion || 'unknown'} (daemon healthy).`
      : `Update finished with warnings (ok=${installRes.ok}, daemonHealthy=${daemonHealthy}).`,
  }
}
