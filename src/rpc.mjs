/**
 * Host <-> Browser RPC contract over `@deepseek-ai/dsh-client-connection`.
 * Registers one DSH 0.4 `/cbm` channel and dispatches its 25 legacy endpoints.
 * @module dsh-code-cache/rpc
 */

import { buildAgentPrompt } from './agentPrompts.mjs'
import { inspectBinaryInstallation, installBinary } from './installer.mjs'
import { forceRepairDaemon } from './preflight.mjs'
import { predictRouteDecision } from './router.mjs'
import { resolveUpstreamCacheDir } from './storage.mjs'
import { checkForBinaryUpdate, performSafeBinaryUpdate } from './updater.mjs'
import { EVENT_TYPES, INDEX_STATUS, RPC_CHANNELS, RPC_SERVER_CHANNEL, SCOPE_MODE } from './types.mjs'

/** Wrap handler result in the unified `{ ok, data } | { ok, error }` envelope. */
function ok(data) {
  return { ok: true, data }
}

/** Build a structured RPC error envelope. */
function fail(code, message) {
  return { ok: false, error: { code, message: String(message || code) } }
}

/** Map internal status to P0 badge color (`red` | `amber` | `partial_green` | `green` | `gray`). */
export function badgeColorForStatus(status) {
  if (status === INDEX_STATUS.READY) return 'green'
  if (status === INDEX_STATUS.PARTIAL) return 'partial_green'
  if (status === INDEX_STATUS.INDEXING || status === INDEX_STATUS.UPDATING || status === INDEX_STATUS.QUEUED || status === INDEX_STATUS.STALE) return 'amber'
  if (status === INDEX_STATUS.SKIPPED || status === INDEX_STATUS.CIRCUIT_OPEN) return 'gray'
  return 'red'
}

/**
 * Create the map of all 25 RPC channel handlers.
 *
 * @param {object} services - Host services bundle.
 * @returns {Record<string, (params?: object) => Promise<object>>} Handler map keyed by channel name.
 */
export function createRpcHandlers(services) {
  const { client, engine, router, metrics, logger, config } = services

  const buildBinaryStatus = async (checkRemote = false) => {
    const info = await inspectBinaryInstallation({ overridePath: config.exePath })
    const update = await checkForBinaryUpdate({
      currentVersion: info.currentVersion,
      installSource: info.installSource,
      enabled: config.checkUpdates !== false,
      force: Boolean(checkRemote),
    })
    return {
      ...info,
      latestVersion: update.latestVersion,
      updateAvailable: update.updateAvailable,
      releaseUrl: update.releaseUrl,
      releaseNotesSummary: update.releaseNotesSummary,
      checkedAt: update.checkedAt,
    }
  }

  return {
    'cbm:badge.status': async (params = {}) => {
      const cwd = params.cwd || process.cwd()
      const binary = await buildBinaryStatus(false)
      const autoInject = router.getAutoInject(params.sessionId, cwd)
      const sessionKpis = metrics.getSessionKpis(params.sessionId)
      const cacheDir = resolveUpstreamCacheDir(process.env)

      if (!binary.installed) {
        return ok({
          color: 'red',
          status: INDEX_STATUS.NOT_INSTALLED,
          repoRoot: cwd,
          project: null,
          nestedRepos: [],
          nodes: 0,
          edges: 0,
          estimatedFiles: 0,
          watcherActive: false,
          autoInject,
          routeMode: config.routeMode,
          cacheDir,
          binary,
          sessionKpis,
          issue: { code: 'not_installed', message: '未检测到 codebase-memory-mcp 二进制可执行文件。' },
        })
      }

      if (client.isCircuitOpen) {
        return ok({
          color: 'gray',
          status: INDEX_STATUS.CIRCUIT_OPEN,
          repoRoot: cwd,
          project: null,
          nestedRepos: [],
          nodes: 0,
          edges: 0,
          estimatedFiles: 0,
          watcherActive: false,
          autoInject,
          routeMode: config.routeMode,
          cacheDir,
          binary,
          sessionKpis,
          issue: { code: 'circuit_open', message: '连续调用失败，已暂时熔断。' },
        })
      }

      const scope = await engine.probeScope(cwd)
      const meta = await engine.getStatus(cwd)
      let status = meta.status
      if (scope.scopeMode !== SCOPE_MODE.FULL && scope.coveredCount > 0) {
        status = INDEX_STATUS.PARTIAL
      }

      return ok({
        color: badgeColorForStatus(status, binary.updateAvailable),
        status,
        repoRoot: cwd,
        project: meta.project,
        nestedRepos: scope.children,
        scope,
        nodes: meta.nodes || 0,
        edges: meta.edges || 0,
        estimatedFiles: meta.filesCount || 0,
        watcherActive: Boolean(meta.watcherActive),
        autoInject,
        routeMode: config.routeMode,
        cacheDir,
        binary,
        sessionKpis,
        issue: meta.lastError ? { code: 'error', message: meta.lastError } : (meta.skipReason ? { code: 'skipped', message: meta.skipReason } : null),
      })
    },

    'cbm:overview': async (params = {}) => {
      const repoRoot = params.repoRoot || process.cwd()
      const binary = await buildBinaryStatus(false)
      const activeRepo = await engine.getStatus(repoRoot)
      const diag = client.getDiagnostics()
      return ok({
        daemon: { ...diag, version: binary.currentVersion, updateAvailable: binary.updateAvailable, latestVersion: binary.latestVersion },
        pluginVersion: '1.0.0',
        circuit: diag.circuit,
        activeRepo,
        sessionKpis: metrics.getSessionKpis(params.sessionId),
        recentEvents: logger.query({ limit: 15 }).items,
        configSummary: {
          autoInject: router.getAutoInject(params.sessionId, repoRoot),
          routeMode: config.routeMode,
          uiEnabled: config.uiEnabled,
          port: diag.port,
        },
      })
    },

    'cbm:projects.list': async (params = {}) => ok(await engine.listProjects(undefined, params)),

    'cbm:projects.index': async (params = {}) => {
      if (!params.repoRoot) return fail('INVALID_ARGUMENT', 'repoRoot is required')
      const task = engine.enqueueIndex(params.repoRoot, {
        mode: params.mode,
        persistence: params.persistence,
        force: params.force,
        rebuild: Boolean(params.rebuild),
        source: 'manual',
      })
      return ok({ taskId: task.taskId, status: task.status })
    },

    'cbm:projects.changes': async (params = {}) => {
      if (!params.repoRoot) return fail('INVALID_ARGUMENT', 'repoRoot is required')
      const res = await engine.detectChanges(params.repoRoot, { baseBranch: params.baseBranch })
      return ok({ raw: res.raw || res.message || '', affectedCount: (res.raw || '').split('\n').filter(Boolean).length })
    },

    'cbm:projects.coverage': async (params = {}) => {
      if (!params.repoRoot) return fail('INVALID_ARGUMENT', 'repoRoot is required')
      const res = await engine.checkCoverage(params.repoRoot, params.paths)
      return ok({ raw: res.raw || res.message || '' })
    },

    'cbm:projects.setOverride': async (params = {}) => {
      if (!params.repoRoot) return fail('INVALID_ARGUMENT', 'repoRoot is required')
      return ok({ project: engine.setOverride(params.repoRoot, params.autoIndexOverride ?? null) })
    },

    'cbm:projects.remove': async (params = {}) => {
      if (!params.repoRoot) return fail('INVALID_ARGUMENT', 'repoRoot is required')
      return ok(engine.removeProject(params.repoRoot))
    },

    'cbm:daemon.status': async () => {
      const diag = client.getDiagnostics()
      const binary = await buildBinaryStatus(false)
      return ok({
        ...diag,
        version: binary.currentVersion,
        updateAvailable: binary.updateAvailable,
        latestVersion: binary.latestVersion,
        recentRepairs: logger.query({ limit: 10, events: ['daemon.repair'] }).items,
      })
    },

    'cbm:daemon.repair': async () => {
      if (!client.exePath) return fail('NOT_INSTALLED', 'codebase-memory-mcp binary not installed')
      client.stopChildOnly()
      const rep = await forceRepairDaemon(client.exePath, { env: process.env })
      client.resetCircuit()
      metrics.recordSignal('repair')
      logger.log(EVENT_TYPES.DAEMON_REPAIR, { level: rep.ok ? 'info' : 'warn', summary: rep.message, detail: rep })
      return ok({ repaired: rep.repaired, probeBefore: rep.probeBefore, probeAfter: rep.probeAfter, message: rep.message })
    },

    'cbm:daemon.restart': async () => {
      const diag = await client.restart()
      return ok({ running: diag.running, uiUrl: diag.uiUrl })
    },

    'cbm:metrics.query': async (params = {}) => ok(metrics.query(params)),

    'cbm:metrics.export': async (params = {}) => ok(metrics.exportData(params.format || 'json', params)),

    'cbm:metrics.reset': async (params = {}) => {
      if (!params.confirm) return fail('CONFIRM_REQUIRED', 'confirm: true is required to reset metrics')
      return ok(metrics.reset())
    },

    'cbm:logs.query': async (params = {}) => ok(logger.query(params)),

    'cbm:logs.clear': async (params = {}) => ok(logger.clear({ rotate: Boolean(params.rotate) })),

    'cbm:rules.test': async (params = {}) => ok(predictRouteDecision({
      tool: params.tool || 'grep',
      input: params.input || '',
      cfg: config,
      engine,
      autoInject: router.getAutoInject(),
    })),

    'cbm:config.patchMode': async (params = {}) => {
      const mode = router.setRouteMode(params.routeMode)
      config.routeMode = mode
      return ok({ routeMode: mode })
    },

    'cbm:config.patchInject': async (params = {}) => {
      const scope = params.scope || 'global'
      const res = router.setAutoInject(params.autoInject, scope, params)
      if (scope === 'global') config.autoInject = res.autoInject
      return ok(res)
    },

    'cbm:binary.status': async (params = {}) => ok(await buildBinaryStatus(Boolean(params.checkRemote))),

    'cbm:binary.install': async (params = {}) => {
      if (!params.confirm) return fail('CONFIRM_REQUIRED', 'confirm: true is required before installing')
      if (config.allowDirectInstall === false) return fail('DISABLED', 'Direct install is disabled in plugin settings')
      const res = await installBinary({
        method: params.method || 'script',
        dryRun: Boolean(params.dryRun),
        onProgress: (line) => logger.log(EVENT_TYPES.BINARY_INSTALL, { level: 'info', summary: line }),
      })
      if (res.ok && !res.dryRun) client.refreshExePath(config.exePath || '')
      return ok(res)
    },

    'cbm:binary.update': async (params = {}) => {
      if (!params.confirm) return fail('CONFIRM_REQUIRED', 'confirm: true is required before updating')
      if (config.allowDirectUpdate === false) return fail('DISABLED', 'Direct update is disabled in plugin settings')
      const res = await performSafeBinaryUpdate({
        client,
        overridePath: config.exePath || '',
        onProgress: (line) => logger.log(EVENT_TYPES.BINARY_UPDATE, { level: 'info', summary: line }),
      })
      return ok(res)
    },

    'cbm:binary.prompt': async (params = {}) => {
      const binary = params.action === 'update' ? await buildBinaryStatus(false) : {}
      return ok(buildAgentPrompt(params.action || 'install', { ...binary, cwd: params.cwd }))
    },

    'cbm:scope.probe': async (params = {}) => ok(await engine.probeScope(params.cwd || process.cwd())),

    'cbm:scope.set': async (params = {}) => {
      if (!params.workspaceRoot) return fail('INVALID_ARGUMENT', 'workspaceRoot is required')
      return ok(await engine.setScope(params))
    },
  }
}

/**
 * Register all 25 handlers on the single DSH 0.4 `/cbm` channel.
 * DSH 0.4 handlers receive `(endpoint, payload, signal, peer)` and return a
 * `{ ok: true, value } | { ok: false, error }` envelope.
 *
 * @param {object} scope - Cordis scope exposing `connection`.
 * @param {object} services - Plugin service bundle.
 * @returns {{ registeredChannels: string[], registeredEndpoints: string[], channel: string, emit: Function }} Registration metadata.
 */
export function registerRpcServer(scope, services) {
  const connection = scope?.connection
  if (!connection?.rpc || typeof connection.rpc.handle !== 'function') {
    return { registeredChannels: [], registeredEndpoints: [], channel: RPC_SERVER_CHANNEL, emit: () => {} }
  }

  const handlers = createRpcHandlers(services)
  const endpoints = new Map()
  for (const channel of RPC_CHANNELS) {
    const handler = handlers[channel]
    if (handler) endpoints.set(channel.slice('cbm:'.length), handler)
  }

  const handle = async (endpoint, payload) => {
    const handler = endpoints.get(endpoint)
    if (!handler) {
      return { ok: false, error: { code: 'NOT_FOUND', message: `Unknown code-cache endpoint: ${String(endpoint)}`, details: {} } }
    }
    try {
      const res = await handler(payload && typeof payload === 'object' ? payload : {})
      if (res?.ok) return { ok: true, value: res.data }
      return {
        ok: false,
        error: {
          code: res?.error?.code || 'INTERNAL_ERROR',
          message: res?.error?.message || 'RPC handler failed',
          details: {},
        },
      }
    } catch (err) {
      return {
        ok: false,
        error: { code: 'INTERNAL_ERROR', message: err instanceof Error ? err.message : String(err), details: {} },
      }
    }
  }

  const dispose = connection.rpc.handle(RPC_SERVER_CHANNEL, handle)
  if (typeof dispose === 'function' && typeof scope?.effect === 'function') {
    scope.effect(() => dispose, 'code-cache: rpc handler')
  }

  return {
    registeredChannels: RPC_CHANNELS.filter(channel => handlers[channel]),
    registeredEndpoints: [...endpoints.keys()],
    channel: RPC_SERVER_CHANNEL,
    emit: () => {},
  }
}
