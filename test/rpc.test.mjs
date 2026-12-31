import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerRpcServer } from '../src/rpc.mjs'
import { ObservabilityStore } from '../src/metrics.mjs'
import { EventLogger } from '../src/logger.mjs'
import { resolveConfig } from '../src/config.mjs'
import { RPC_CHANNELS, RPC_EVENT_CHANNEL } from '../src/types.mjs'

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
  it('registers all 25 exact RPC channels and enforces confirm guards', async () => {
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

    const { registeredChannels, emit } = registerRpcServer(scope, { client, engine, router, metrics, logger, config })
    assert.equal(RPC_CHANNELS.length, 25)
    assert.deepEqual(registeredChannels, [...RPC_CHANNELS])

    // Confirm guards must reject unconfirmed destructive/install/update calls.
    assert.equal((await handlers.get('cbm:metrics.reset')({})).ok, false)
    assert.equal((await handlers.get('cbm:metrics.reset')({ confirm: true })).ok, true)
    assert.equal((await handlers.get('cbm:binary.install')({})).ok, false)
    assert.equal((await handlers.get('cbm:binary.update')({})).ok, false)

    // Prompt generator returns actionable DSH prompt text.
    const promptRes = await handlers.get('cbm:binary.prompt')({ action: 'install' })
    assert.equal(promptRes.ok, true)
    assert.ok(promptRes.data.prompt.includes('--skip-config'))

    // Inject toggle updates router/config.
    const injRes = await handlers.get('cbm:config.patchInject')({ autoInject: false })
    assert.equal(injRes.ok, true)
    assert.equal(injRes.data.autoInject, false)

    // Throttled event batching emits a single push after burst.
    emit('index.ready', { a: 1 })
    emit('index.ready', { a: 2 })
    await new Promise((r) => setTimeout(r, 260))
    assert.equal(emitted.length, 1)
    assert.equal(emitted[0].channel, RPC_EVENT_CHANNEL)
    assert.equal(emitted[0].batch.length, 2)

    scope._dispose()
    assert.equal(handlers.size, 0)
    metrics.dispose()
  })
})
