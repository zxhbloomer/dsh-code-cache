import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ObservabilityStore, percentile } from '../src/metrics.mjs'
import { ROUTE_MODE } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('ObservabilityStore', () => {
  it('computes P50/P95 percentiles accurately', () => {
    assert.equal(percentile([], 0.5), 0)
    assert.equal(percentile([10, 20, 30, 40, 50], 0.5), 30)
    assert.equal(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 0.95), 100)
  })

  it('tracks adoption funnel, token savings, mode comparisons, and persists atomically', () => {
    const dir = makeTemp('cbm-metrics-')
    const statsPath = join(dir, 'stats.json')
    const store = new ObservabilityStore({ statsPath, flushDebounceMs: 60_000 })

    store.recordSignal('nudge', { routeMode: ROUTE_MODE.NUDGE, repoRoot: '/r', sessionId: 's1' })
    store.recordExecution({
      tool: 'cbm_snippet',
      repoRoot: '/r',
      sessionId: 's1',
      routeMode: ROUTE_MODE.NUDGE,
      durationMs: 25,
      resultBytes: 1024,
      isCbm: true,
      isQualifyingSourceOp: true,
      isCovered: true,
      followupSwitched: true,
    })
    store.recordExecution({
      tool: 'grep',
      repoRoot: '/r',
      sessionId: 's1',
      routeMode: ROUTE_MODE.NUDGE,
      durationMs: 120,
      resultBytes: 4096,
      isCbm: false,
      isQualifyingSourceOp: true,
      isCovered: true,
      target: 'src/big.ts',
    })
    store.flush()

    const reloaded = new ObservabilityStore({ statsPath, flushDebounceMs: 60_000 })
    const q = reloaded.query({ repoRoot: '/r' })
    assert.equal(q.funnel.cbmHits, 1)
    assert.equal(q.funnel.fallbacks, 1)
    assert.equal(q.funnel.adoptionRate, 50)
    assert.equal(q.funnel.conversionRate, 100)
    assert.ok(q.savings.estimatedBytesSaved > 0)
    assert.ok(q.savings.estimatedTokensSaved > 0)
    assert.equal(q.hotspots.length, 1)
    assert.equal(q.byMode.nudge.cbmCalls, 1)

    const csv = reloaded.exportData('csv')
    assert.ok(csv.content.startsWith('tool,calls,ok,errors'))
    assert.ok(csv.content.includes('cbm_snippet'))

    const json = reloaded.exportData('json')
    assert.equal(JSON.parse(json.content).funnel.cbmHits, 1)

    reloaded.reset()
    assert.equal(reloaded.query().funnel.eligibleTotal, 0)
    store.dispose()
    reloaded.dispose()
  })

  it('prunes hotspot map to keep memory bounded', () => {
    const dir = makeTemp('cbm-metrics-prune-')
    const store = new ObservabilityStore({ statsPath: join(dir, 'stats.json'), flushDebounceMs: 60_000 })
    for (let i = 0; i < 250; i += 1) {
      store.recordExecution({
        tool: 'grep',
        repoRoot: '/r',
        isCbm: false,
        isQualifyingSourceOp: true,
        isCovered: true,
        target: `file-${i}.ts`,
      })
    }
    assert.ok(Object.keys(store.state.hotspots).length <= 200)
    store.dispose()
  })
})
