import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveConfig } from '../src/config.mjs'
import { attachToolRouter, predictRouteDecision } from '../src/router.mjs'
import { ObservabilityStore } from '../src/metrics.mjs'
import { INDEX_STATUS, ROUTE_MODE } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('router', () => {
  function setup({ routeMode = ROUTE_MODE.SOFT_GATE, autoInject = true, covered = true, degraded = false } = {}) {
    const dir = makeTemp('cbm-router-')
    const repo = join(dir, 'repo')
    mkdirSync(join(repo, 'src'), { recursive: true })
    mkdirSync(join(repo, '.git'), { recursive: true })
    writeFileSync(join(repo, 'src', 'auth.ts'), 'export function login() {}\n')
    const cfg = resolveConfig({ routeMode, autoInject, cooldown: 3, errorRepeat: 2, minLines: 5 })
    const metrics = new ObservabilityStore({ statsPath: join(dir, 'stats.json'), flushDebounceMs: 60_000 })
    const signals = []
    const engine = {
      isDegraded: degraded,
      isPathCovered: (_r, target) => (typeof covered === 'function' ? covered(target) : covered),
      resolveProjectName: () => 'demo-proj',
      getCachedStatus: () => ({ status: INDEX_STATUS.READY, project: 'demo-proj' }),
      ensureIndexed: () => signals.push('ensureIndexed'),
    }
    const router = attachToolRouter({}, {
      config: cfg,
      engine,
      metrics,
      logger: { log: () => {} },
      watcher: { markDirty: (r, reason) => signals.push(`dirty:${reason}:${r}`) },
    })
    return { repo, cfg, router, metrics, signals }
  }

  it('soft-gates first broad source grep and guarantees retry always passes', async () => {
    const { repo, router, metrics } = setup({ routeMode: ROUTE_MODE.SOFT_GATE })
    const exec = {
      name: 'grep',
      arguments: { path: join(repo, 'src'), pattern: 'login' },
      agent: { session: { id: 's1', header: { cwd: repo } } },
    }
    const first = await router.onPreExecute(exec, async () => ({ kind: 'allow' }))
    assert.equal(first.kind, 'deny')
    assert.ok(first.reason.includes('cbm_search'))

    const second = await router.onPreExecute(exec, async () => ({ kind: 'allow' }))
    assert.equal(second.kind, 'allow')
    assert.equal(metrics.getSessionKpis('s1').gateDenied, 1)
    assert.equal(metrics.getSessionKpis('s1').gateAllowedFallback, 1)
    metrics.dispose()
  })

  it('never gates or nudges paths outside partial scope or when autoInject is off', async () => {
    const { repo, router, metrics } = setup({
      routeMode: ROUTE_MODE.SOFT_GATE,
      covered: (p) => String(p).includes('indexed_dir'),
    })
    const outsideExec = {
      name: 'grep',
      arguments: { path: join(repo, 'unindexed_dir', 'a.ts'), pattern: 'foo' },
      agent: { session: { id: 's2', header: { cwd: repo } } },
    }
    const outsideRes = await router.onPreExecute(outsideExec, async () => ({ kind: 'allow' }))
    assert.equal(outsideRes.kind, 'allow')

    router.setAutoInject(false, 'session', { sessionId: 's3' })
    const offExec = {
      name: 'grep',
      arguments: { path: join(repo, 'indexed_dir', 'a.ts'), pattern: 'foo' },
      agent: { session: { id: 's3', header: { cwd: repo } } },
    }
    assert.equal((await router.onPreExecute(offExec, async () => ({ kind: 'allow' }))).kind, 'allow')
    metrics.dispose()
  })

  it('emits nudge respecting cooldown and tracks followupSwitched conversions', async () => {
    const { repo, router, metrics } = setup({ routeMode: ROUTE_MODE.NUDGE })
    const agent = { session: { id: 's4', header: { cwd: repo } } }
    const grepExec = { name: 'grep', arguments: { path: join(repo, 'src', 'auth.ts'), pattern: 'login' }, agent }

    const r1 = await router.onPostExecute(grepExec, { content: [{ type: 'text', text: 'match' }] }, async () => ({ additionalContexts: [] }))
    const r2 = await router.onPostExecute(grepExec, { content: [{ type: 'text', text: 'match' }] }, async () => ({ additionalContexts: [] }))
    const r3 = await router.onPostExecute(grepExec, { content: [{ type: 'text', text: 'match' }] }, async () => ({ additionalContexts: [] }))
    assert.equal(r1.additionalContexts.length, 1)
    assert.equal(r2.additionalContexts.length, 0)
    assert.equal(r3.additionalContexts.length, 1)

    router.onResult({ name: 'cbm_search', arguments: { name_pattern: 'login' }, agent }, {
      content: [{ type: 'text', text: 'LoginHandler' }],
      durationMs: 12,
    })
    assert.equal(metrics.getSessionKpis('s4').followupSwitched, 1)
    metrics.dispose()
  })

  it('emits targeted correction notices on failing CBM calls and marks dirty on edits', async () => {
    const { repo, router, metrics, signals } = setup({ routeMode: ROUTE_MODE.NUDGE })
    const agent = { session: { id: 's5', header: { cwd: repo } } }

    const bad = await router.onPostExecute(
      { name: 'cbm_search', arguments: {}, agent },
      { isError: true, content: [{ type: 'text', text: 'project not found: missing-proj' }] },
      async () => ({ additionalContexts: [] }),
    )
    assert.equal(bad.additionalContexts.length, 1)
    assert.ok(bad.additionalContexts[0].content[0].text.includes('cbm_projects'))

    await router.onPostExecute(
      { name: 'edit', arguments: { file_path: join(repo, 'src', 'auth.ts') }, agent },
      { isError: false, content: [] },
      async () => ({ additionalContexts: [] }),
    )
    assert.ok(signals.some((s) => s.startsWith('dirty:edit:')))
    metrics.dispose()
  })

  it('predicts routing decisions for the P4 RuleTester', () => {
    const { repo, cfg, router, metrics } = setup({ routeMode: ROUTE_MODE.SOFT_GATE })
    const pred = predictRouteDecision({
      tool: 'grep',
      input: join(repo, 'src', 'auth.ts'),
      cfg,
      engine: { isDegraded: false, isPathCovered: () => true, getCachedStatus: () => ({ status: INDEX_STATUS.READY }), resolveProjectName: () => 'demo' },
      autoInject: router.getAutoInject(),
    })
    assert.equal(pred.isSource, true)
    assert.equal(pred.covered, true)
    assert.ok(pred.predictedDecision.includes('soft_gate'))
    metrics.dispose()
  })
})
