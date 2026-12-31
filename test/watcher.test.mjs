import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WatcherCoordinator } from '../src/watcher.mjs'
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

describe('WatcherCoordinator', () => {
  it('coalesces rapid edit dirty triggers with debounce', async () => {
    const repo = makeTemp('cbm-watch-deb-')
    const saved = new Map()
    const syncCalls = []
    const engine = {
      getCachedStatus: (r) => saved.get(r) || { repoRoot: r, project: 'p1', status: INDEX_STATUS.READY, watcherActive: false, mode: 'fast' },
      saveMetadata: (r, data) => { saved.set(r, data); return data },
      indexIncremental: (r, opts) => syncCalls.push({ r, opts }),
    }
    const watcher = new WatcherCoordinator({ engine, debounceMs: 40 })
    watcher.markDirty(repo, 'edit')
    watcher.markDirty(repo, 'write')
    watcher.markDirty(repo, 'edit')
    assert.equal(saved.get(repo).status, INDEX_STATUS.STALE)

    await new Promise((r) => setTimeout(r, 90))
    assert.equal(syncCalls.length, 1)
    assert.equal(syncCalls[0].opts.source, 'post-edit')
    watcher.dispose()
  })

  it('skips redundant rebuild when upstream watcher is active on plain edit, forces on git_switch', async () => {
    const repo = makeTemp('cbm-watch-up-')
    const meta = { repoRoot: repo, project: 'p2', status: INDEX_STATUS.READY, watcherActive: true, mode: 'fast' }
    const syncCalls = []
    const engine = {
      getCachedStatus: () => meta,
      saveMetadata: (_r, data) => { Object.assign(meta, data); return meta },
      indexIncremental: (r, opts) => syncCalls.push({ r, opts }),
    }
    const watcher = new WatcherCoordinator({ engine, debounceMs: 30 })
    watcher.markDirty(repo, 'edit')
    await new Promise((r) => setTimeout(r, 70))
    assert.equal(syncCalls.length, 0)

    watcher.markDirty(repo, 'git_switch')
    await new Promise((r) => setTimeout(r, 70))
    assert.equal(syncCalls.length, 1)
    assert.equal(syncCalls[0].opts.source, 'watcher')
    watcher.dispose()
  })

  it('cancels pending timers cleanly on dispose', async () => {
    const repo = makeTemp('cbm-watch-disp-')
    const syncCalls = []
    const engine = {
      getCachedStatus: () => ({ repoRoot: repo, project: 'p3', status: INDEX_STATUS.READY, watcherActive: false }),
      saveMetadata: (_r, data) => data,
      indexIncremental: () => syncCalls.push(1),
    }
    const watcher = new WatcherCoordinator({ engine, debounceMs: 50 })
    watcher.markDirty(repo, 'edit')
    watcher.dispose()
    await new Promise((r) => setTimeout(r, 90))
    assert.equal(syncCalls.length, 0)
  })
})
