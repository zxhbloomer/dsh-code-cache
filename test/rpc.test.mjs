import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerRpcServer } from '../src/rpc.mjs'
import { ObservabilityStore } from '../src/metrics.mjs'
import { EventLogger } from '../src/logger.mjs'
import { resolveConfig } from '../src/config.mjs'
import { RPC_CHANNELS, RPC_SERVER_CHANNEL } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('rpc', () => {
  it('registers 25 endpoints on the DSH 0.4 channel and enforces confirm guards', async () => {
    const dir = makeTemp('cbm-rpc-')
    const handlers = new Map()
    const emitted = []
    const scope = {
      connection: {
        rpc: {
          handle(channel, fn) {
            handlers.set(channel, fn)
            return () => handlers.delete(channel)
          },
        },
        emit(channel, batch) {
          emitted.push({ channel, batch })
        },
      },
      effect(fn) {
        this._dispose = fn()
      },
    }

    const config = resolveConfig({ checkUpdates: false })
    const metrics = new ObservabilityStore({ statsPath: join(dir, 'stats.json'), flushDebounceMs: 60_000 })
    const logger = new EventLogger({ logPath: join(dir, 'events.ndjson') })
    const router = {
      getAutoInject: () => config.autoInject,
      setAutoInject: (val, sc) => { config.autoInject = val; return { autoInject: val, scope: sc } },
      setRouteMode: (m) => { config.routeMode = m; return m },
    }
    const client = {
      exePath: null,
      isAvailable: false,
      isCircuitOpen: false,
      getDiagnostics: () => ({ exePath: null, available: false, running: false, port: 9749, circuit: { open: false } }),
    }
    const engine = {
      getStatus: async (r) => ({ repoRoot: r, status: 'not_installed', nodes: 0, edges: 0 }),
      probeScope: async (r) => ({ workspaceRoot: r, scopeMode: 'full', children: [], coveredCount: 0, totalChildren: 0 }),
      listProjects: async () => ({ ok: true, projects: [] }),
    }

    const registration = registerRpcServer(scope, { client, engine, router, metrics, logger, config })
    const { registeredChannels, registeredEndpoints, channel, emit } = registration
    const call = (endpoint, payload) => handlers.get(RPC_SERVER_CHANNEL)(endpoint, payload)
    assert.equal(RPC_CHANNELS.length, 25)
    assert.deepEqual(registeredChannels, [...RPC_CHANNELS])
    assert.equal(channel, '/cbm')
    assert.equal(handlers.size, 1)
    assert.deepEqual(registeredEndpoints, RPC_CHANNELS.map((name) => name.slice(4)))

    // Confirm guards must reject unconfirmed destructive/install/update calls.
    const unconfirmed = await call('metrics.reset', {})
    assert.equal(unconfirmed.ok, false)
    assert.equal(unconfirmed.error.code, 'CONFIRM_REQUIRED')
    assert.equal((await call('metrics.reset', { confirm: true })).ok, true)
    assert.equal((await call('binary.install', {})).ok, false)
    assert.equal((await call('binary.update', {})).ok, false)

    // Prompt generator returns actionable DSH prompt text.
    const promptRes = await call('binary.prompt', { action: 'install' })
    assert.equal(promptRes.ok, true)
    assert.ok(promptRes.value.prompt.includes('--skip-config'))

    // Inject toggle updates router/config.
    const injRes = await call('config.patchInject', { autoInject: false })
    assert.equal(injRes.ok, true)
    assert.equal(injRes.value.autoInject, false)

    // DSH 0.4 removed host push events; legacy emit is a harmless no-op.
    emit('index.ready', { a: 1 })
    await new Promise((r) => setTimeout(r, 220))
    assert.equal(emitted.length, 0)

    const missing = await call('does.not.exist', {})
    assert.equal(missing.ok, false)
    assert.equal(missing.error.code, 'NOT_FOUND')

    scope._dispose()
    assert.equal(handlers.size, 0)
    metrics.dispose()
  })
})
