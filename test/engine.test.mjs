import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CodeIntelligenceEngine } from '../src/engine.mjs'
import { INDEX_STATUS } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('CodeIntelligenceEngine', () => {
  it('exits early on degraded state without locking activeOperations', async () => {
    const repo = makeTemp('cbm-eng-deg-')
    const pluginHome = makeTemp('cbm-home-deg-')
    const engine = new CodeIntelligenceEngine({
      pluginHome,
      client: { isAvailable: false, isCircuitOpen: false },
    })

    const res = await engine.indexRepository(repo, { source: 'manual' })
    assert.equal(res.status, INDEX_STATUS.NOT_INSTALLED)
    assert.equal(res.degraded, true)
    assert.equal(engine.activeOperations.size, 0)
  })

  it('deduplicates concurrent enqueueIndex calls for the same repo', async () => {
    const repo = makeTemp('cbm-eng-dedup-')
    const pluginHome = makeTemp('cbm-home-dedup-')
    writeFileSync(join(repo, 'index.js'), 'export const x = 1\n')
    let calls = 0
    const engine = new CodeIntelligenceEngine({
      pluginHome,
      client: {
        isAvailable: true,
        isCircuitOpen: false,
        async indexRepository() {
          calls += 1
          await new Promise((r) => setTimeout(r, 30))
          return { content: [{ type: 'text', text: JSON.stringify({ project: 'demo', nodes: 12, edges: 20 }) }] }
        },
        async listProjects() {
          return { content: [{ type: 'text', text: JSON.stringify([{ project: 'demo', root_path: repo, nodes: 12 }]) }] }
        },
      },
    })

    const t1 = engine.enqueueIndex(repo, { source: 'manual' })
    const t2 = engine.enqueueIndex(repo, { source: 'manual' })
    assert.equal(t1.taskId, t2.taskId)
    const [r1, r2] = await Promise.all([t1.promise, t2.promise])
    assert.equal(calls, 1)
    assert.equal(r1.status, INDEX_STATUS.READY)
    assert.equal(r2.nodes, 12)
  })

  it('applies exponential backoff on failure and injects notice on success', async () => {
    const repo = makeTemp('cbm-eng-retry-')
    const pluginHome = makeTemp('cbm-home-retry-')
    writeFileSync(join(repo, 'a.ts'), 'export function hi() {}\n')

    const injected = []
    let shouldFail = true
    const engine = new CodeIntelligenceEngine({
      pluginHome,
      client: {
        isAvailable: true,
        isCircuitOpen: false,
        async indexRepository() {
          if (shouldFail) {
            return { isError: true, content: [{ type: 'text', text: 'transient boom' }] }
          }
          return { content: [{ type: 'text', text: JSON.stringify({ project: 'ok-proj', nodes: 7, edges: 9 }) }] }
        },
        async listProjects() {
          return { content: [{ type: 'text', text: '[]' }] }
        },
      },
    })

    const failed = await engine.indexRepository(repo, { source: 'auto' })
    assert.equal(failed.status, INDEX_STATUS.ERROR)
    assert.equal(failed.retryCount, 1)
    assert.ok(failed.retryAfter)

    // Auto attempt inside backoff window returns cached error without re-invoking client.
    shouldFail = false
    const skippedAuto = await engine.indexRepository(repo, { source: 'auto' })
    assert.equal(skippedAuto.status, INDEX_STATUS.ERROR)

    // Manual force bypasses backoff and triggers agent.inject().
    const ready = await engine.indexRepository(repo, {
      source: 'manual',
      force: true,
      agent: { inject: (msg) => injected.push(msg) },
    })
    assert.equal(ready.status, INDEX_STATUS.READY)
    assert.equal(ready.retryCount, 0)
    assert.equal(injected.length, 1)
    assert.ok(injected[0].content[0].text.includes('ok-proj'))
  })

  it('skips auto-index over_cap repos and lets manual force run', async () => {
    const repo = makeTemp('cbm-eng-cap-')
    const pluginHome = makeTemp('cbm-home-cap-')
    mkdirSync(join(repo, 'src'), { recursive: true })
    for (let i = 0; i < 4; i += 1) {
      writeFileSync(join(repo, 'src', `f${i}.js`), `export const v${i} = ${i}\n`)
    }

    const engine = new CodeIntelligenceEngine({
      pluginHome,
      config: { autoIndexMaxFiles: 2 },
      client: {
        isAvailable: true,
        isCircuitOpen: false,
        async indexRepository() {
          return { content: [{ type: 'text', text: JSON.stringify({ project: 'big', nodes: 40, edges: 10 }) }] }
        },
        async listProjects() {
          return { content: [{ type: 'text', text: '[]' }] }
        },
      },
    })

    const skipped = await engine.indexRepository(repo, { source: 'auto' })
    assert.equal(skipped.status, INDEX_STATUS.SKIPPED)
    assert.ok(skipped.skipReason.startsWith('over_cap'))

    const forced = await engine.indexRepository(repo, { source: 'manual', force: true })
    assert.equal(forced.status, INDEX_STATUS.READY)
  })
})
