import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventLogger } from '../src/logger.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('EventLogger', () => {
  it('writes valid redacted NDJSON without polluting stdout', () => {
    const dir = makeTemp('cbm-log-')
    const logPath = join(dir, 'events.ndjson')
    const logger = new EventLogger({ logPath, level: 'info' })

    const origWrite = process.stdout.write.bind(process.stdout)
    let stdoutCalls = 0
    process.stdout.write = (...args) => {
      stdoutCalls += 1
      return origWrite(...args)
    }
    try {
      logger.log('tool.exec', {
        level: 'info',
        tool: 'cbm_search',
        summary: 'Search with Bearer eyJhbGciOiJIUzI1NiJ9.abcdef.123456',
        detail: { errorSig: 'sig-1', secretKey: 'ghp_123456789012345678901234567890123456' },
      })
      logger.log('correction.emit', {
        level: 'warn',
        tool: 'cbm_search',
        summary: 'Fixed bad arg',
        detail: { errorSig: 'sig-1' },
      })
    } finally {
      process.stdout.write = origWrite
    }

    assert.equal(stdoutCalls, 0)
    const raw = readFileSync(logPath, 'utf8').trim()
    const lines = raw.split('\n').map((l) => JSON.parse(l))
    assert.equal(lines.length, 2)
    assert.ok(!raw.includes('eyJhbGciOiJIUzI1NiJ9'))

    const q = logger.query({ levels: ['warn'], q: 'Fixed', regex: false })
    assert.equal(q.items.length, 1)
    assert.equal(q.errorSignatures[0].sig, 'sig-1')
    assert.equal(q.errorSignatures[0].count, 2)
    assert.equal(q.errorSignatures[0].correctionsSent, 1)
  })

  it('rotates archive files keeping maxFiles bounded and supports clear', () => {
    const dir = makeTemp('cbm-log-rot-')
    const logPath = join(dir, 'events.ndjson')
    const logger = new EventLogger({ logPath, maxBytes: 120, maxFiles: 2 })
    for (let i = 0; i < 6; i += 1) {
      logger.log('index.ready', { level: 'info', summary: `entry-${i}-${'x'.repeat(60)}` })
    }
    assert.equal(existsSync(`${logPath}.1`), true)
    assert.equal(existsSync(`${logPath}.2`), true)
    assert.equal(existsSync(`${logPath}.3`), false)

    logger.clear()
    assert.equal(logger.query({}).items.length, 0)
  })
})
