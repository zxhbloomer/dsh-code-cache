import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  forceRepairDaemon,
  isGenerationConflictText,
  runPreflight,
  stopStaleDaemons,
} from '../src/preflight.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('preflight', () => {
  it('recognizes exact-build daemon generation conflict strings', () => {
    assert.equal(isGenerationConflictText('daemon could not be verified safely'), true)
    assert.equal(isGenerationConflictText('pre-coordination or unverified process'), true)
    assert.equal(isGenerationConflictText('exact-build admission rejected'), true)
    assert.equal(isGenerationConflictText('network reset'), false)
  })

  it('fast-paths healthy daemons without terminating processes', async () => {
    const dir = makeTemp('cbm-pf-ok-')
    const logPath = join(dir, 'repairs.log')
    let stopped = false
    const res = await runPreflight('/fake/cbm', {
      logPath,
      probeFn: async () => ({ code: 0, status: 'healthy', stderr: '' }),
      stopFn: async () => {
        stopped = true
        return { repaired: true, victims: [123], escalated: false }
      },
    })
    assert.equal(res.ok, true)
    assert.equal(res.repaired, false)
    assert.equal(stopped, false)
    assert.ok(readFileSync(logPath, 'utf8').includes('probe=healthy'))
  })

  it('stops stale daemons and re-probes on generation conflict', async () => {
    const dir = makeTemp('cbm-pf-heal-')
    const logPath = join(dir, 'repairs.log')
    let probeCalls = 0
    const res = await runPreflight('/fake/cbm', {
      logPath,
      probeFn: async () => {
        probeCalls += 1
        return probeCalls === 1
          ? { code: 2, status: 'generation_conflict', stderr: 'could not be verified safely' }
          : { code: 0, status: 'healthy', stderr: '' }
      },
      stopFn: async () => ({ repaired: true, victims: [4567], escalated: false }),
    })
    assert.equal(res.ok, true)
    assert.equal(res.repaired, true)
    assert.equal(res.probeBefore, 'generation_conflict')
    assert.equal(res.probeAfter, 'healthy')
    assert.deepEqual(res.victims, [4567])
    assert.ok(readFileSync(logPath, 'utf8').includes('after-repair probe=healthy'))
  })

  it('returns non-blocking failure on probe timeout', async () => {
    const dir = makeTemp('cbm-pf-to-')
    const res = await runPreflight('/fake/cbm', {
      logPath: join(dir, 'repairs.log'),
      probeFn: async () => ({ code: 3, status: 'timeout', stderr: 'ETIMEDOUT' }),
    })
    assert.equal(res.ok, false)
    assert.equal(res.repaired, false)
    assert.equal(res.probeBefore, 'timeout')
  })

  it('escalates SIGTERM to SIGKILL when daemon PID does not exit', async () => {
    const dir = makeTemp('cbm-pf-kill-')
    const signals = []
    const res = await stopStaleDaemons({
      logPath: join(dir, 'repairs.log'),
      waitMs: 50,
      findPids: async () => [8888],
      killPid: (pid, sig) => { signals.push({ pid, sig }); return true },
    })
    assert.equal(res.repaired, true)
    assert.equal(res.escalated, true)
    assert.ok(signals.some((s) => s.sig === 'SIGTERM'))
    assert.ok(signals.some((s) => s.sig === 'SIGKILL'))

    const rep = await forceRepairDaemon('/fake/cbm', {
      logPath: join(dir, 'repairs.log'),
      probeFn: async () => ({ code: 0, status: 'healthy', stderr: '' }),
      stopFn: async () => ({ repaired: false, victims: [], escalated: false }),
    })
    assert.equal(rep.ok, true)
  })
})
