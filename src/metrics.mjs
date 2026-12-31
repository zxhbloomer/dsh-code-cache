/**
 * Persistent observability store tracking adoption funnel, P50/P95 latencies,
 * estimated token savings, hotspot leaks, and per-session/per-mode comparisons.
 * @module dsh-code-cache/metrics
 */

import { join } from 'node:path'
import { readJsonSafe, resolvePluginHome, writeJsonAtomic } from './storage.mjs'
import { ROUTE_MODE } from './types.mjs'

const MAX_LATENCY_SAMPLES = 200
const MAX_SESSIONS = 100
const MAX_HOTSPOTS = 200
const MAX_SERIES_HOURS = 24 * 30

function emptyBucket() {
  return {
    cbmCalls: 0,
    grepCalls: 0,
    bashGrepCalls: 0,
    longReadCalls: 0,
    unscopedFallbacks: 0,
    nudgesEmitted: 0,
    gateDenied: 0,
    gateAllowedFallback: 0,
    followupSwitched: 0,
    estimatedBytesSaved: 0,
    errors: 0,
    corrections: 0,
    repairs: 0,
    byToolCounts: {},
  }
}

/**
 * Compute percentile value from an array of numeric samples.
 *
 * @param {number[]} samples - Raw latency observations.
 * @param {number} p - Percentile in `[0, 1]` (e.g. `0.5`, `0.95`).
 * @returns {number} Rounded percentile value in ms.
 */
export function percentile(samples, p) {
  if (!Array.isArray(samples) || samples.length === 0) return 0
  const sorted = [...samples].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return Math.round(sorted[idx])
}

/**
 * Create a clean default stats document.
 */
function createEmptyState() {
  return {
    schemaVersion: 1,
    totals: emptyBucket(),
    byTool: {},
    byMode: {
      [ROUTE_MODE.OBSERVE]: emptyBucket(),
      [ROUTE_MODE.NUDGE]: emptyBucket(),
      [ROUTE_MODE.SOFT_GATE]: emptyBucket(),
    },
    byRepo: {},
    bySession: {},
    byHour: [],
    hotspots: {},
    updatedAt: new Date().toISOString(),
  }
}

/**
 * Observability store persisting metrics atomically to `metrics/stats.json`.
 */
export class ObservabilityStore {
  /**
   * @param {object} [opts] - Store options.
   * @param {string} [opts.statsPath] - Custom persistence file path.
   * @param {boolean} [opts.enabled=true] - Toggle collection.
   * @param {number} [opts.flushDebounceMs=5000] - Debounce interval for disk writes.
   * @param {NodeJS.ProcessEnv} [opts.env=process.env] - Environment variables.
   */
  constructor(opts = {}) {
    this.env = opts.env || process.env
    this.statsPath = opts.statsPath || join(resolvePluginHome(this.env), 'metrics', 'stats.json')
    this.enabled = opts.enabled ?? true
    this.flushDebounceMs = opts.flushDebounceMs ?? 5000
    this.state = createEmptyState()
    this.flushTimer = null
    this.load()
  }

  /** Load persisted stats if present. */
  load() {
    const saved = readJsonSafe(this.statsPath, null)
    if (saved && typeof saved === 'object' && saved.totals) {
      this.state = {
        ...createEmptyState(),
        ...saved,
        totals: { ...emptyBucket(), ...saved.totals },
      }
    }
  }

  /** Flush metrics atomically to disk immediately. */
  flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    this.state.updatedAt = new Date().toISOString()
    return writeJsonAtomic(this.statsPath, this.state)
  }

  /** Schedule a debounced atomic flush to disk. */
  scheduleFlush() {
    if (this.flushTimer) return
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null
      this.flush()
    }, this.flushDebounceMs)
    this.flushTimer.unref?.()
  }

  /** Retrieve or create a named bucket. */
  ensureBucket(container, key, maxKeys) {
    if (!key) return null
    if (!container[key]) {
      if (maxKeys && Object.keys(container).length >= maxKeys) {
        const oldest = Object.keys(container)[0]
        delete container[oldest]
      }
      container[key] = emptyBucket()
    }
    return container[key]
  }

  /** Ensure an hourly trend point exists for `ts`. */
  ensureHourPoint(ts = new Date().toISOString()) {
    const hourKey = ts.slice(0, 13)
    let point = this.state.byHour.find((item) => item.hour === hourKey)
    if (!point) {
      point = { hour: hourKey, cbmCalls: 0, fallbackCalls: 0, nudges: 0, gates: 0 }
      this.state.byHour.push(point)
      if (this.state.byHour.length > MAX_SERIES_HOURS) {
        this.state.byHour.shift()
      }
    }
    return point
  }

  /**
   * Record one completed tool execution observed on `tools/result`.
   *
   * @param {object} evt - Execution observation.
   */
  recordExecution(evt = {}) {
    if (!this.enabled) return
    const ts = evt.ts || new Date().toISOString()
    const tool = evt.tool || 'unknown'
    const mode = this.state.byMode[evt.routeMode] ? evt.routeMode : ROUTE_MODE.NUDGE
    const durationMs = Number.isFinite(evt.durationMs) ? Math.max(0, evt.durationMs) : 0
    const bytes = Number.isFinite(evt.resultBytes) ? Math.max(0, evt.resultBytes) : 0

    const toolStat = this.state.byTool[tool] || {
      calls: 0, ok: 0, errors: 0, degraded: 0, totalBytes: 0, samplesMs: [],
    }
    toolStat.calls += 1
    if (evt.isError) toolStat.errors += 1
    else toolStat.ok += 1
    if (evt.degraded) toolStat.degraded += 1
    toolStat.totalBytes += bytes
    toolStat.samplesMs.push(durationMs)
    if (toolStat.samplesMs.length > MAX_LATENCY_SAMPLES) toolStat.samplesMs.shift()
    this.state.byTool[tool] = toolStat

    const buckets = [
      this.state.totals,
      this.state.byMode[mode],
      this.ensureBucket(this.state.byRepo, evt.repoRoot),
      this.ensureBucket(this.state.bySession, evt.sessionId, MAX_SESSIONS),
    ].filter(Boolean)

    const hour = this.ensureHourPoint(ts)

    for (const bucket of buckets) {
      bucket.byToolCounts[tool] = (bucket.byToolCounts[tool] || 0) + 1
      if (evt.isError) bucket.errors += 1
      if (evt.isCbm) {
        bucket.cbmCalls += 1
        // Estimate saved bytes vs loading an equivalent full source file (~8KB baseline).
        if ((tool === 'cbm_snippet' || tool === 'cbm_outline') && bytes > 0 && bytes < 8192) {
          bucket.estimatedBytesSaved += (8192 - bytes)
        }
      } else if (evt.unscopedFallback) {
        bucket.unscopedFallbacks += 1
      } else if (tool === 'grep') {
        bucket.grepCalls += 1
      } else if (tool === 'bash' && evt.isBashGrep) {
        bucket.bashGrepCalls += 1
      } else if (tool === 'read' && evt.isLongRead) {
        bucket.longReadCalls += 1
      }
      if (evt.followupSwitched) bucket.followupSwitched += 1
    }

    if (evt.isCbm) hour.cbmCalls += 1
    else if (evt.isQualifyingSourceOp && !evt.unscopedFallback) hour.fallbackCalls += 1

    // Track hotspot leaks when an indexed/covered repository still uses grep/read.
    if (!evt.isCbm && evt.isQualifyingSourceOp && evt.isCovered && evt.target) {
      const key = `${evt.repoRoot || 'global'}|${tool}|${evt.target}`
      const spot = this.state.hotspots[key] || {
        repoRoot: evt.repoRoot || '',
        tool,
        target: evt.target,
        count: 0,
        lastSeenAt: ts,
        lastNudged: false,
      }
      spot.count += 1
      spot.lastSeenAt = ts
      if (evt.nudged) spot.lastNudged = true
      this.state.hotspots[key] = spot
      this.pruneHotspots()
    }

    this.scheduleFlush()
  }

  /** Record a routing signal (`nudge`, `gate_deny`, `gate_allow_fallback`, `correction`, `repair`). */
  recordSignal(kind, meta = {}) {
    if (!this.enabled) return
    const mode = this.state.byMode[meta.routeMode] ? meta.routeMode : ROUTE_MODE.NUDGE
    const buckets = [
      this.state.totals,
      this.state.byMode[mode],
      this.ensureBucket(this.state.byRepo, meta.repoRoot),
      this.ensureBucket(this.state.bySession, meta.sessionId, MAX_SESSIONS),
    ].filter(Boolean)

    const hour = this.ensureHourPoint()
    for (const bucket of buckets) {
      if (kind === 'nudge') bucket.nudgesEmitted += 1
      else if (kind === 'gate_deny') bucket.gateDenied += 1
      else if (kind === 'gate_allow_fallback') bucket.gateAllowedFallback += 1
      else if (kind === 'correction') bucket.corrections += 1
      else if (kind === 'repair') bucket.repairs += 1
    }
    if (kind === 'nudge') hour.nudges += 1
    if (kind === 'gate_deny') hour.gates += 1
    this.scheduleFlush()
  }

  /** Cap hotspots map by keeping the highest-frequency entries. */
  pruneHotspots() {
    const entries = Object.entries(this.state.hotspots)
    if (entries.length <= MAX_HOTSPOTS) return
    entries.sort((a, b) => b[1].count - a[1].count)
    this.state.hotspots = Object.fromEntries(entries.slice(0, MAX_HOTSPOTS))
  }

  /** Build KPI summary for a given bucket. */
  summarizeBucket(bucket = emptyBucket()) {
    const fallbackCalls = (bucket.grepCalls || 0) + (bucket.bashGrepCalls || 0) + (bucket.longReadCalls || 0)
    const eligibleTotal = (bucket.cbmCalls || 0) + fallbackCalls
    const triggered = (bucket.nudgesEmitted || 0) + (bucket.gateDenied || 0)
    const adoptionRate = eligibleTotal > 0 ? bucket.cbmCalls / eligibleTotal : 0
    const conversionRate = triggered > 0 ? Math.min(1, bucket.followupSwitched / triggered) : 0
    return {
      ...bucket,
      fallbackCalls,
      eligibleTotal,
      triggered,
      adoptionRate: Number((adoptionRate * 100).toFixed(1)),
      conversionRate: Number((conversionRate * 100).toFixed(1)),
      estimatedTokensSaved: Math.round((bucket.estimatedBytesSaved || 0) / 4),
    }
  }

  /** Return concise session KPIs used by P0 popover and P1 overview. */
  getSessionKpis(sessionId) {
    const bucket = sessionId && this.state.bySession[sessionId]
      ? this.state.bySession[sessionId]
      : this.state.totals
    return this.summarizeBucket(bucket)
  }

  /** Query full analytics payload for P3 MetricsPage. */
  query(filter = {}) {
    let bucket = this.state.totals
    if (filter.sessionId && this.state.bySession[filter.sessionId]) {
      bucket = this.state.bySession[filter.sessionId]
    } else if (filter.repoRoot && this.state.byRepo[filter.repoRoot]) {
      bucket = this.state.byRepo[filter.repoRoot]
    }

    const summary = this.summarizeBucket(bucket)
    const byTool = Object.entries(this.state.byTool).map(([name, s]) => {
      const avgMs = s.samplesMs.length
        ? Math.round(s.samplesMs.reduce((acc, v) => acc + v, 0) / s.samplesMs.length)
        : 0
      return {
        tool: name,
        calls: s.calls,
        ok: s.ok,
        errors: s.errors,
        degraded: s.degraded,
        successRate: s.calls > 0 ? Number(((s.ok / s.calls) * 100).toFixed(1)) : 100,
        avgBytes: s.calls > 0 ? Math.round(s.totalBytes / s.calls) : 0,
        avgMs,
        p50Ms: percentile(s.samplesMs, 0.5),
        p95Ms: percentile(s.samplesMs, 0.95),
      }
    }).sort((a, b) => b.calls - a.calls)

    const hotspots = Object.values(this.state.hotspots)
      .filter((spot) => !filter.repoRoot || spot.repoRoot === filter.repoRoot)
      .sort((a, b) => b.count - a.count)
      .slice(0, 20)

    const byMode = Object.fromEntries(
      Object.entries(this.state.byMode).map(([mode, b]) => [mode, this.summarizeBucket(b)]),
    )

    return {
      funnel: {
        eligibleTotal: summary.eligibleTotal,
        cbmHits: summary.cbmCalls,
        fallbacks: summary.fallbackCalls,
        unscopedFallbacks: summary.unscopedFallbacks,
        triggered: summary.triggered,
        followupSwitched: summary.followupSwitched,
        adoptionRate: summary.adoptionRate,
        conversionRate: summary.conversionRate,
      },
      latency: byTool,
      savings: {
        estimatedBytesSaved: summary.estimatedBytesSaved,
        estimatedTokensSaved: summary.estimatedTokensSaved,
        note: '估算值按 chars/4 及相对 8KB 整文件基线计算',
      },
      byTool,
      byMode,
      hotspots,
      series: this.state.byHour.slice(-72),
    }
  }

  /** Export metrics as JSON or CSV for download. */
  exportData(format = 'json', filter = {}) {
    const data = this.query(filter)
    if (format === 'csv') {
      const header = 'tool,calls,ok,errors,degraded,successRate,avgBytes,avgMs,p50Ms,p95Ms'
      const rows = data.byTool.map((r) => (
        [r.tool, r.calls, r.ok, r.errors, r.degraded, r.successRate, r.avgBytes, r.avgMs, r.p50Ms, r.p95Ms].join(',')
      ))
      return {
        filename: `dsh-code-cache-metrics-${Date.now()}.csv`,
        mime: 'text/csv;charset=utf-8',
        content: [header, ...rows].join('\n'),
      }
    }
    return {
      filename: `dsh-code-cache-metrics-${Date.now()}.json`,
      mime: 'application/json;charset=utf-8',
      content: JSON.stringify(data, null, 2),
    }
  }

  /** Reset all counters and persist clean state. */
  reset() {
    this.state = createEmptyState()
    this.flush()
    return { resetAt: this.state.updatedAt }
  }

  /** Cancel pending flush timer and persist on plugin dispose. */
  dispose() {
    this.flush()
  }
}
