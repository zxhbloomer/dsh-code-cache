/**
 * WatcherCoordinator: keeps indexes fresh using two primary tiers
 * (upstream Git-poll watcher status + post-edit/git-command dirty triggers)
 * plus an optional debounced local `fs.watch` fallback (off by default).
 * @module dsh-code-cache/watcher
 */

import { existsSync, watch } from 'node:fs'
import { DEFAULT_EXCLUDED_DIRS, normalizeComparePath } from './discovery.mjs'
import { DEFAULT_REINDEX_DEBOUNCE_MS, EVENT_TYPES, INDEX_STATUS } from './types.mjs'

/**
 * Coordinates debounced incremental updates and optional filesystem watches.
 */
export class WatcherCoordinator {
  /**
   * @param {object} opts - Coordinator dependencies.
   * @param {import('./engine.mjs').CodeIntelligenceEngine} opts.engine - Backing engine.
   * @param {boolean} [opts.autoReindexOnEdit=true] - Reindex after edits/git ops.
   * @param {number} [opts.debounceMs=DEFAULT_REINDEX_DEBOUNCE_MS] - Debounce delay.
   * @param {boolean} [opts.localFsWatch=false] - Enable optional `fs.watch`.
   * @param {Function} [opts.onEvent] - Event listener callback.
   */
  constructor(opts = {}) {
    this.engine = opts.engine
    this.autoReindexOnEdit = opts.autoReindexOnEdit ?? true
    this.debounceMs = opts.debounceMs ?? DEFAULT_REINDEX_DEBOUNCE_MS
    this.localFsWatch = Boolean(opts.localFsWatch)
    this.onEvent = opts.onEvent || null
    this.timers = new Map()
    this.fsWatchers = new Map()
    this.disposed = false
  }

  /**
   * Mark a repository as `stale` and schedule a debounced incremental sync.
   * Skips redundant rebuilds when upstream watcher is active and reason is a plain edit.
   *
   * @param {string} repoRoot - Repository root path.
   * @param {string} [reason='edit'] - Trigger source (`edit`, `write`, `git_switch`, `fs_watch`).
   */
  markDirty(repoRoot, reason = 'edit') {
    if (this.disposed || !this.autoReindexOnEdit || !repoRoot) return
    const key = normalizeComparePath(repoRoot)
    const meta = this.engine?.getCachedStatus?.(repoRoot)
    if (!meta || (meta.status !== INDEX_STATUS.READY && meta.status !== INDEX_STATUS.PARTIAL && meta.status !== INDEX_STATUS.STALE)) {
      return
    }

    const forceSync = reason.startsWith('git_')
    this.engine.saveMetadata(repoRoot, {
      ...meta,
      status: INDEX_STATUS.STALE,
      lastDirtyAt: new Date().toISOString(),
    })

    this.onEvent?.(EVENT_TYPES.WATCHER_DIRTY, {
      level: 'info',
      repoRoot,
      project: meta.project,
      summary: `Marked stale (${reason}): ${repoRoot}`,
    })

    if (meta.watcherActive && !forceSync) {
      return
    }

    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key))
    }

    const timer = setTimeout(() => {
      this.timers.delete(key)
      if (this.disposed) return
      this.onEvent?.(EVENT_TYPES.WATCHER_SYNC, {
        level: 'info',
        repoRoot,
        project: meta.project,
        summary: `Triggered incremental sync (${reason})`,
      })
      this.engine.indexIncremental(repoRoot, {
        mode: meta.mode || 'fast',
        persistence: Boolean(meta.persistence),
        source: reason.startsWith('git_') ? 'watcher' : 'post-edit',
      })
    }, this.debounceMs)
    timer.unref?.()
    this.timers.set(key, timer)
  }

  /**
   * Optionally attach a native `fs.watch` handle when `localFsWatch` is enabled.
   *
   * @param {string} repoRoot - Repository root directory.
   * @returns {boolean} True if watcher was started.
   */
  watchRepository(repoRoot) {
    if (this.disposed || !this.localFsWatch || !repoRoot || !existsSync(repoRoot)) return false
    const key = normalizeComparePath(repoRoot)
    if (this.fsWatchers.has(key)) return true
    try {
      const watcher = watch(repoRoot, { recursive: true }, (_eventType, filename) => {
        if (!filename) return
        const parts = String(filename).replace(/\\/g, '/').split('/')
        if (parts.some((p) => DEFAULT_EXCLUDED_DIRS.has(p))) return
        this.markDirty(repoRoot, 'fs_watch')
      })
      this.fsWatchers.set(key, watcher)
      return true
    } catch {
      return false
    }
  }

  /** Stop all debounce timers and close native `fs.watch` handles. */
  dispose() {
    this.disposed = true
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
    for (const watcher of this.fsWatchers.values()) {
      try {
        watcher.close()
      } catch {
        // Ignore close error.
      }
    }
    this.fsWatchers.clear()
  }
}
