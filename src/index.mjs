/**
 * Cordis host entry point for `dsh-code-cache` (代码缓存).
 * Composes config, logger, metrics, client, engine, watcher, tools, router,
 * prompt guidance, skills, slash commands, and optional RPC server cleanly.
 * @module dsh-code-cache
 */

import { CodebaseMemoryClient } from './client.mjs'
import { registerSlashCommands } from './commands.mjs'
import { Config, resolveConfig } from './config.mjs'
import { CodeIntelligenceEngine } from './engine.mjs'
import { EventLogger } from './logger.mjs'
import { ObservabilityStore } from './metrics.mjs'
import { forceRepairDaemon } from './preflight.mjs'
import { registerSystemPromptGuidance } from './prompt.mjs'
import { attachToolRouter } from './router.mjs'
import { registerRpcServer } from './rpc.mjs'
import { registerSkills } from './skills.mjs'
import { registerCbmTools } from './tools.mjs'
import { PLUGIN_NAME } from './types.mjs'
import { WatcherCoordinator } from './watcher.mjs'

export * from './types.mjs'
export * from './config.mjs'
export * from './redact.mjs'
export * from './discovery.mjs'
export * from './storage.mjs'
export * from './preflight.mjs'
export * from './client.mjs'
export * from './installer.mjs'
export * from './updater.mjs'
export * from './agentPrompts.mjs'
export * from './corrections.mjs'
export * from './engine.mjs'
export * from './watcher.mjs'
export * from './tools.mjs'
export * from './logger.mjs'
export * from './metrics.mjs'
export * from './router.mjs'
export * from './prompt.mjs'
export * from './skills.mjs'
export * from './commands.mjs'
export * from './rpc.mjs'

export const name = PLUGIN_NAME
export const inject = ['tools']
export { Config }

/**
 * Determine whether the plugin is running inside an automated test runner.
 */
function isTestRuntime() {
  return process.env.NODE_ENV === 'test'
    || process.execArgv.includes('--test')
    || process.argv.includes('--test')
    || process.argv.some((arg) => typeof arg === 'string' && arg.endsWith('.test.mjs'))
}

/**
 * Register an optional Cordis service block without crashing when absent.
 */
function injectOptional(ctx, deps, callback) {
  if (typeof ctx?.inject !== 'function') return
  try {
    ctx.inject(deps, callback)
  } catch {
    // Host profile does not expose this optional service.
  }
}

/**
 * Cordis plugin activation hook.
 *
 * @param {object} ctx - Cordis context.
 * @param {object} [rawConfig={}] - Raw plugin configuration.
 * @returns {object} Activated service handles (useful for tests).
 */
export function apply(ctx, rawConfig = {}) {
  const config = resolveConfig(rawConfig)
  let rpcEmitter = () => {}

  const logger = new EventLogger({
    level: config.logLevel,
    maxBytes: config.logMaxBytes,
    maxFiles: config.logMaxFiles,
    onRecord: (record) => rpcEmitter(record.event, record),
  })
  logger.hydrateFromDisk()

  const emitEvent = (eventType, fields = {}) => {
    logger.log(eventType, fields)
  }

  const metrics = new ObservabilityStore({
    enabled: config.metricsEnabled,
  })

  const client = new CodebaseMemoryClient({
    exePath: config.exePath,
    uiEnabled: config.uiEnabled,
    port: config.port,
    preflightEnabled: config.preflightEnabled,
    circuitFailureThreshold: config.circuitFailureThreshold,
    circuitResetMs: config.circuitResetMs,
    logger,
    onEvent: emitEvent,
  })

  const engine = new CodeIntelligenceEngine({
    client,
    config,
    logger,
    onEvent: emitEvent,
  })

  const watcher = new WatcherCoordinator({
    engine,
    autoReindexOnEdit: config.autoReindexOnEdit,
    debounceMs: config.reindexDebounceMs,
    localFsWatch: config.localFsWatch,
    onEvent: emitEvent,
  })

  const services = { client, engine, watcher, metrics, logger, config }

  const router = attachToolRouter(ctx, {
    config,
    engine,
    watcher,
    metrics,
    logger,
    onPreflightRepair: async () => {
      if (!client.exePath) return
      const rep = await forceRepairDaemon(client.exePath)
      metrics.recordSignal('repair')
      emitEvent('daemon.repair', { level: rep.ok ? 'info' : 'warn', summary: rep.message, detail: rep })
    },
  })
  services.router = router

  // Register the 10 native typed cbm_* tools.
  registerCbmTools(ctx, { codeEngine: engine, client })

  // Dispose long-lived handles cleanly on plugin unload.
  if (typeof ctx?.effect === 'function') {
    ctx.effect(() => () => {
      watcher.dispose()
      metrics.dispose()
      client.dispose()
    }, 'code-cache: core lifecycle')
  }

  // Optional DSH services.
  injectOptional(ctx, ['systemPrompt'], (scope) => {
    registerSystemPromptGuidance(scope, {
      port: client.port,
      autoInject: config.autoInject,
      promptOrder: config.promptOrder,
    })
  })
  injectOptional(ctx, ['skills'], (scope) => {
    void registerSkills(scope).catch(() => {})
  })
  injectOptional(ctx, ['commands'], (scope) => {
    registerSlashCommands(scope, services)
  })
  injectOptional(ctx, ['connection'], (scope) => {
    const rpc = registerRpcServer(scope, services)
    rpcEmitter = rpc.emit
  })

  // Start the daemon eagerly outside test runs when the binary is installed.
  const shouldStart = rawConfig.eagerStart !== undefined ? Boolean(rawConfig.eagerStart) : (config.eagerStart && !isTestRuntime())
  if (shouldStart && client.isAvailable) {
    client.start().catch((err) => {
      try {
        process.stderr.write(`[code-cache] daemon failed to start: ${err.message}\n`)
      } catch {
        // Ignore closed stderr.
      }
    })
  } else if (shouldStart && !client.isAvailable) {
    try {
      process.stderr.write('[code-cache] codebase-memory-mcp not found. Use /cbm install or the composer Code Cache popover.\n')
    } catch {
      // Ignore closed stderr.
    }
  }

  return services
}

export default { name, inject, Config, apply }
