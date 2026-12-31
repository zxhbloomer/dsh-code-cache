/**
 * Rotating NDJSON event logger with strict secret redaction and zero stdout writes.
 * @module dsh-code-cache/logger
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { redactBounded, redactObject } from './redact.mjs'
import { resolvePluginHome } from './storage.mjs'
import { DEFAULT_LOG_MAX_BYTES, DEFAULT_LOG_MAX_FILES, LOG_LEVELS, LOG_LEVEL_WEIGHT } from './types.mjs'

/**
 * Structured NDJSON event logger with in-memory ring buffer for instant UI queries.
 */
export class EventLogger {
  /**
   * @param {object} [opts] - Logger options.
   * @param {string} [opts.logPath] - Custom NDJSON file path.
   * @param {string} [opts.level=LOG_LEVELS.INFO] - Minimum recorded level.
   * @param {number} [opts.maxBytes=DEFAULT_LOG_MAX_BYTES] - Rotation size cap.
   * @param {number} [opts.maxFiles=DEFAULT_LOG_MAX_FILES] - Archive count kept.
   * @param {number} [opts.memoryLimit=500] - Recent records kept in RAM.
   * @param {NodeJS.ProcessEnv} [opts.env=process.env] - Environment variables.
   * @param {Function} [opts.onRecord] - Optional subscriber notified on each record.
   */
  constructor(opts = {}) {
    this.env = opts.env || process.env
    this.logPath = opts.logPath || join(resolvePluginHome(this.env), 'logs', 'events.ndjson')
    this.level = opts.level || LOG_LEVELS.INFO
    this.maxBytes = opts.maxBytes ?? DEFAULT_LOG_MAX_BYTES
    this.maxFiles = opts.maxFiles ?? DEFAULT_LOG_MAX_FILES
    this.memoryLimit = opts.memoryLimit ?? 500
    this.onRecord = opts.onRecord || null
    this.recent = []
    this.errorSignatures = new Map()
  }

  /**
   * Record one structured event after redacting all strings and nested fields.
   *
   * @param {string} event - Canonical event type from `EVENT_TYPES`.
   * @param {object} [fields={}] - Event metadata.
   * @returns {object|null} Emitted record or `null` when filtered by level.
   */
  log(event, fields = {}) {
    const level = fields.level || LOG_LEVELS.INFO
    const currentWeight = LOG_LEVEL_WEIGHT[this.level] ?? LOG_LEVEL_WEIGHT.info
    const recordWeight = LOG_LEVEL_WEIGHT[level] ?? LOG_LEVEL_WEIGHT.info
    if (currentWeight === 0 || recordWeight > currentWeight) return null

    const record = {
      id: fields.id || randomUUID(),
      ts: fields.ts || new Date().toISOString(),
      level,
      event,
      sessionId: fields.sessionId || null,
      agentId: fields.agentId || null,
      repoRoot: fields.repoRoot || null,
      project: fields.project || null,
      tool: fields.tool || null,
      routeMode: fields.routeMode || null,
      durationMs: Number.isFinite(fields.durationMs) ? fields.durationMs : null,
      resultBytes: Number.isFinite(fields.resultBytes) ? fields.resultBytes : null,
      isError: Boolean(fields.isError),
      summary: redactBounded(fields.summary || event, 512),
      detail: fields.detail ? redactObject(fields.detail, 512) : {},
    }

    if (record.detail?.errorSig) {
      const sig = String(record.detail.errorSig)
      const prev = this.errorSignatures.get(sig) || {
        sig,
        tool: record.tool || 'unknown',
        sampleText: record.summary,
        count: 0,
        correctionsSent: 0,
        lastSeenAt: null,
      }
      prev.count += 1
      if (event === 'correction.emit') prev.correctionsSent += 1
      prev.lastSeenAt = record.ts
      this.errorSignatures.set(sig, prev)
    }

    this.recent.push(record)
    if (this.recent.length > this.memoryLimit) this.recent.shift()

    this.appendToDisk(record)
    this.onRecord?.(record)
    return record
  }

  /** Rotate `events.ndjson` -> `.1` -> `.2` -> `.3` when file size exceeds `maxBytes`. */
  rotate() {
    try {
      for (let idx = this.maxFiles; idx >= 1; idx -= 1) {
        const dst = `${this.logPath}.${idx}`
        const src = idx === 1 ? this.logPath : `${this.logPath}.${idx - 1}`
        if (idx === this.maxFiles && existsSync(dst)) unlinkSync(dst)
        if (existsSync(src)) renameSync(src, dst)
      }
    } catch {
      // Rotation failure must never interrupt host tool calls.
    }
  }

  /** Append one serialized JSON line to disk, rotating first when needed. */
  appendToDisk(record) {
    try {
      mkdirSync(dirname(this.logPath), { recursive: true })
      if (existsSync(this.logPath) && statSync(this.logPath).size >= this.maxBytes) {
        this.rotate()
      }
      appendFileSync(this.logPath, `${JSON.stringify(record)}\n`, 'utf8')
    } catch {
      // Ignore disk errors to avoid breaking tool pipeline.
    }
  }

  /** Query recent logs with multi-facet filtering. */
  query(filter = {}) {
    const limit = Math.min(Math.max(1, Number(filter.limit) || 100), 500)
    const levels = Array.isArray(filter.levels) && filter.levels.length > 0 ? new Set(filter.levels) : null
    const events = Array.isArray(filter.events) && filter.events.length > 0 ? new Set(filter.events) : null
    let regex = null
    if (filter.q && filter.regex) {
      try {
        regex = new RegExp(filter.q, 'i')
      } catch {
        regex = null
      }
    }
    const qLower = filter.q && !regex ? String(filter.q).toLowerCase() : null

    const matched = []
    for (let i = this.recent.length - 1; i >= 0; i -= 1) {
      const item = this.recent[i]
      if (levels && !levels.has(item.level)) continue
      if (events && !events.has(item.event) && ![...events].some((e) => item.event.startsWith(e))) continue
      if (filter.repoRoot && item.repoRoot !== filter.repoRoot) continue
      if (filter.sessionId && item.sessionId !== filter.sessionId) continue
      if (regex && !regex.test(`${item.summary} ${JSON.stringify(item.detail)}`)) continue
      if (qLower && !`${item.summary} ${JSON.stringify(item.detail)}`.toLowerCase().includes(qLower)) continue
      matched.push(item)
      if (matched.length >= limit) break
    }

    let totalBytes = 0
    try {
      if (existsSync(this.logPath)) totalBytes = statSync(this.logPath).size
    } catch {
      totalBytes = 0
    }

    return {
      items: matched,
      nextCursor: null,
      totalBytes,
      errorSignatures: [...this.errorSignatures.values()].sort((a, b) => b.count - a.count).slice(0, 30),
    }
  }

  /** Rotate or truncate the active log file and reset memory buffers. */
  clear(opts = {}) {
    if (opts.rotate) {
      this.rotate()
    } else {
      try {
        mkdirSync(dirname(this.logPath), { recursive: true })
        writeFileSync(this.logPath, '', 'utf8')
      } catch {
        // Ignore clear error.
      }
    }
    this.recent = []
    this.errorSignatures.clear()
    return { ok: true }
  }

  /** Load recent lines from disk into RAM on startup (best-effort). */
  hydrateFromDisk() {
    try {
      if (!existsSync(this.logPath)) return
      const lines = readFileSync(this.logPath, 'utf8').split(/\r?\n/).filter(Boolean)
      for (const line of lines.slice(-this.memoryLimit)) {
        try {
          this.recent.push(JSON.parse(line))
        } catch {
          // Skip malformed trailing line.
        }
      }
    } catch {
      // Ignore hydrate failure.
    }
  }

  /** Export raw NDJSON text for download in P4. */
  exportNdjson() {
    try {
      if (existsSync(this.logPath)) return readFileSync(this.logPath, 'utf8')
    } catch {
      // Fallback to in-memory buffer.
    }
    return this.recent.map((r) => JSON.stringify(r)).join('\n')
  }

  /** Convenience level helpers. */
  debug(summary, detail) { return this.log('debug', { level: LOG_LEVELS.DEBUG, summary, detail }) }
  info(summary, detail) { return this.log('info', { level: LOG_LEVELS.INFO, summary, detail }) }
  warn(summary, detail) { return this.log('warn', { level: LOG_LEVELS.WARN, summary, detail }) }
  error(summary, detail) { return this.log('error', { level: LOG_LEVELS.ERROR, summary, detail }) }
}
