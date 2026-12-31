import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  checkForBinaryUpdate,
  compareSemver,
  performSafeBinaryUpdate,
} from '../src/updater.mjs'
import { INSTALL_SOURCE } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('updater', () => {
  it('compares SemVer strings including prerelease tags', () => {
    assert.equal(compareSemver('0.9.0', '0.10.0'), -1)
    assert.equal(compareSemver('1.2.3', '1.2.3'), 0)
    assert.equal(compareSemver('1.2.3', '1.2.3-rc.1'), 1)
    assert.equal(compareSemver('2.0.0', '1.9.9'), 1)
  })

  it('caches ETag and handles HTTP 304 responses without re-downloading payload', async () => {
    const dir = makeTemp('cbm-upd-')
    const cachePath = join(dir, 'update_check.json')
    let calls = 0
    const first = await checkForBinaryUpdate({
      currentVersion: '0.9.0',
      installSource: INSTALL_SOURCE.SCRIPT,
      cachePath,
      force: true,
      fetchFn: async () => {
        calls += 1
        return {
          ok: true,
          status: 200,
          headers: new Map([['etag', '"etag-1"']]),
          json: async () => ({
            tag_name: 'v0.10.2',
            html_url: 'https://github.com/DeusData/codebase-memory-mcp/releases/tag/v0.10.2',
            body: 'Faster indexing',
          }),
        }
      },
    })
    assert.equal(first.updateAvailable, true)
    assert.equal(first.latestVersion, '0.10.2')
    assert.equal(first.etag, '"etag-1"')

    let sentIfNoneMatch = null
    const second = await checkForBinaryUpdate({
      currentVersion: '0.9.0',
      installSource: INSTALL_SOURCE.SCRIPT,
      cachePath,
      force: true,
      fetchFn: async (_url, opts) => {
        calls += 1
        sentIfNoneMatch = opts.headers['If-None-Match']
        return { ok: false, status: 304, headers: new Map() }
      },
    })
    assert.equal(calls, 2)
    assert.equal(sentIfNoneMatch, '"etag-1"')
    assert.equal(second.latestVersion, '0.10.2')
    assert.equal(second.offlineFallback, false)
  })

  it('falls back silently when offline or rate-limited', async () => {
    const dir = makeTemp('cbm-upd-off-')
    const cachePath = join(dir, 'update_check.json')
    const res = await checkForBinaryUpdate({
      currentVersion: '0.9.0',
      cachePath,
      force: true,
      fetchFn: async () => {
        throw new Error('ENETUNREACH')
      },
    })
    assert.equal(res.offlineFallback, true)
    assert.equal(res.updateAvailable, false)
  })

  it('runs the 5-step atomic update pipeline in strict order', async () => {
    const dir = makeTemp('cbm-upd-5step-')
    const cachePath = join(dir, 'update_check.json')
    const order = []
    const res = await performSafeBinaryUpdate({
      cachePath,
      binaryInfo: {
        installed: true,
        exePath: '/fake/codebase-memory-mcp',
        installSource: INSTALL_SOURCE.SCRIPT,
        currentVersion: '0.9.0',
      },
      client: {
        stopChildOnly: () => order.push('stopChild'),
        refreshExePath: () => order.push('refreshExePath'),
      },
      daemonStopFn: async () => order.push('daemonStop'),
      stopStaleFn: async () => { order.push('stopStale'); return { repaired: true, victims: [999] } },
      installFn: async (opts) => {
        order.push(`install:${opts.method}`)
        return { ok: true, exePath: '/fake/codebase-memory-mcp', logTail: ['ok'] }
      },
      versionFn: async () => { order.push('verifyVersion'); return '0.10.0' },
      preflightFn: async () => { order.push('preflight'); return { ok: true } },
    })

    assert.equal(res.ok, true)
    assert.equal(res.changed, true)
    assert.equal(res.fromVersion, '0.9.0')
    assert.equal(res.toVersion, '0.10.0')
    assert.deepEqual(order, [
      'stopChild',
      'daemonStop',
      'stopStale',
      'install:script',
      'verifyVersion',
      'preflight',
      'refreshExePath',
    ])
  })

  it('refuses direct replace on custom CBM_EXE installations', async () => {
    const res = await performSafeBinaryUpdate({
      binaryInfo: {
        installed: true,
        exePath: '/opt/custom/cbm',
        installSource: INSTALL_SOURCE.CUSTOM,
        currentVersion: '0.9.0',
      },
    })
    assert.equal(res.ok, false)
    assert.ok(res.message.includes('Custom'))
  })
})
