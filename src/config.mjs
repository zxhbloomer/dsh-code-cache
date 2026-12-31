/**
 * Single-source configuration schema and validation for dsh-code-cache.
 * Uses `@deepseek-ai/schemastery` when installed in the DSH profile, and falls
 * back to a lightweight Standard Schema + `toJSON()` implementation so unit
 * tests run cleanly without external packages.
 * @module dsh-code-cache/config
 */

import { createRequire } from 'node:module'
import {
  DEFAULT_AUTO_INDEX_MAX_FILES,
  DEFAULT_AUTO_INDEX_MODE,
  DEFAULT_AUTO_INDEX_TIMEOUT_MS,
  DEFAULT_CIRCUIT_RESET_MS,
  DEFAULT_CIRCUIT_THRESHOLD,
  DEFAULT_COOLDOWN,
  DEFAULT_ERROR_REPEAT,
  DEFAULT_EXCLUDE_SOURCE,
  DEFAULT_INCLUDE_SOURCE,
  DEFAULT_LOG_MAX_BYTES,
  DEFAULT_LOG_MAX_FILES,
  DEFAULT_MAX_CONCURRENT_INDEX,
  DEFAULT_MIN_LINES,
  DEFAULT_PROMPT_ORDER,
  DEFAULT_REINDEX_DEBOUNCE_MS,
  DEFAULT_SOFT_GATE_COOLDOWN,
  DEFAULT_UI_PORT,
  DEFAULT_UPDATE_CHECK_INTERVAL_HOURS,
  LOG_LEVELS,
  ROUTE_MODE,
} from './types.mjs'

const require = createRequire(import.meta.url)

/**
 * Create a minimal Schemastery-compatible field descriptor for offline tests.
 * Supports `.default()`, `.description()`, Standard Schema `validate`, and `toJSON()`.
 */
function createFallbackSchema() {
  const wrap = (base) => {
    const node = {
      ...base,
      default(value) {
        return wrap({ ...base, defaultValue: value })
      },
      description(text) {
        return wrap({ ...base, desc: text })
      },
      toJSON() {
        const json = { ...base.json }
        if (base.defaultValue !== undefined) json.default = base.defaultValue
        if (base.desc) json.description = base.desc
        return json
      },
    }
    node['~standard'] = {
      version: 1,
      vendor: 'dsh-code-cache',
      validate(input) {
        return { value: base.coerce(input, base.defaultValue) }
      },
    }
    return node
  }

  return {
    string: () => wrap({
      json: { type: 'string' },
      coerce: (v, d) => (typeof v === 'string' ? v : d),
    }),
    boolean: () => wrap({
      json: { type: 'boolean' },
      coerce: (v, d) => (typeof v === 'boolean' ? v : d),
    }),
    number: () => wrap({
      json: { type: 'number' },
      coerce: (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d),
    }),
    natural: () => wrap({
      json: { type: 'integer', minimum: 0 },
      coerce: (v, d) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d),
    }),
    const: (literal) => wrap({
      json: { const: literal },
      coerce: (v) => (v === literal ? literal : undefined),
    }),
    union: (schemas) => wrap({
      json: { anyOf: schemas.map((s) => s.toJSON()) },
      coerce: (v, d) => {
        for (const s of schemas) {
          const res = s['~standard'].validate(v)
          if (res.value !== undefined) return res.value
        }
        return d
      },
    }),
    object: (shape) => {
      const schema = {
        dict: shape,
        toJSON() {
          const properties = {}
          for (const [k, s] of Object.entries(shape)) {
            properties[k] = s.toJSON()
          }
          return { type: 'object', properties, additionalProperties: true }
        },
      }
      schema['~standard'] = {
        version: 1,
        vendor: 'dsh-code-cache',
        validate(input) {
          const src = input && typeof input === 'object' ? input : {}
          const value = {}
          for (const [k, s] of Object.entries(shape)) {
            const res = s['~standard'].validate(src[k])
            if (res.value !== undefined) value[k] = res.value
          }
          return { value }
        },
      }
      return schema
    },
  }
}

let Schema
try {
  const mod = require('@deepseek-ai/schemastery')
  Schema = mod?.default || mod
} catch {
  Schema = createFallbackSchema()
}

/** Static default configuration object shared across host services. */
export const DEFAULT_CONFIG = Object.freeze({
  // Base & daemon
  exePath: '',
  uiEnabled: true,
  port: DEFAULT_UI_PORT,
  eagerStart: true,
  preflightEnabled: true,
  circuitFailureThreshold: DEFAULT_CIRCUIT_THRESHOLD,
  circuitResetMs: DEFAULT_CIRCUIT_RESET_MS,
  checkUpdates: true,
  updateCheckIntervalHours: DEFAULT_UPDATE_CHECK_INTERVAL_HOURS,
  allowDirectInstall: true,
  allowDirectUpdate: true,
  partialIndexStrategy: 'auto',

  // Indexing & updates
  autoIndex: true,
  autoIndexMode: DEFAULT_AUTO_INDEX_MODE,
  autoIndexPersistence: false,
  autoIndexMaxFiles: DEFAULT_AUTO_INDEX_MAX_FILES,
  autoIndexTimeoutMs: DEFAULT_AUTO_INDEX_TIMEOUT_MS,
  maxConcurrentIndex: DEFAULT_MAX_CONCURRENT_INDEX,
  autoReindexOnEdit: true,
  reindexDebounceMs: DEFAULT_REINDEX_DEBOUNCE_MS,
  localFsWatch: false,

  // Routing & guidance
  autoInject: true,
  routeMode: ROUTE_MODE.NUDGE,
  promptOrder: DEFAULT_PROMPT_ORDER,
  minLines: DEFAULT_MIN_LINES,
  cooldown: DEFAULT_COOLDOWN,
  softGateCooldown: DEFAULT_SOFT_GATE_COOLDOWN,
  includeSource: DEFAULT_INCLUDE_SOURCE,
  excludeSource: DEFAULT_EXCLUDE_SOURCE,
  correctMCP: true,
  errorRepeat: DEFAULT_ERROR_REPEAT,

  // Composer badge
  badgeVisible: true,
  badgeCompact: false,

  // Observability & logging
  logLevel: LOG_LEVELS.INFO,
  logMaxBytes: DEFAULT_LOG_MAX_BYTES,
  logMaxFiles: DEFAULT_LOG_MAX_FILES,
  metricsEnabled: true,
})

/** Schemastery schema driving DSH Settings page auto-form and validation. */
export const Config = Schema.object({
  // --- 基础与 Daemon ---
  exePath: Schema.string().default(DEFAULT_CONFIG.exePath).description('codebase-memory-mcp 可执行文件路径；留空按 CBM_EXE → CODEBASE_MEMORY_EXE → 常见路径 → PATH → WSL 自动探测。'),
  uiEnabled: Schema.boolean().default(DEFAULT_CONFIG.uiEnabled).description('启动时传入 --ui=true 以启用 CBM Lens 图形界面。'),
  port: Schema.number().default(DEFAULT_CONFIG.port).description('CBM Lens 优先端口（被其它进程占用时自动顺延）。'),
  eagerStart: Schema.boolean().default(DEFAULT_CONFIG.eagerStart).description('插件加载时立即启动 Daemon（测试环境默认关闭）。'),
  preflightEnabled: Schema.boolean().default(DEFAULT_CONFIG.preflightEnabled).description('启动前探测并自愈旧世代 Daemon 冲突。'),
  circuitFailureThreshold: Schema.natural().default(DEFAULT_CONFIG.circuitFailureThreshold).description('连续致命失败多少次后打开熔断器。'),
  circuitResetMs: Schema.natural().default(DEFAULT_CONFIG.circuitResetMs).description('熔断冷却时间（毫秒）。'),
  checkUpdates: Schema.boolean().default(DEFAULT_CONFIG.checkUpdates).description('低频检查上游 codebase-memory-mcp 新版本（离线内网可关闭）。'),
  updateCheckIntervalHours: Schema.natural().default(DEFAULT_CONFIG.updateCheckIntervalHours).description('版本更新检查缓存周期（小时，配合 ETag 防限流）。'),
  allowDirectInstall: Schema.boolean().default(DEFAULT_CONFIG.allowDirectInstall).description('是否允许在未安装弹窗二次确认后直接下载安装（始终传 --skip-config）。'),
  allowDirectUpdate: Schema.boolean().default(DEFAULT_CONFIG.allowDirectUpdate).description('是否允许在弹窗/总览内一键执行安全更新（停 Daemon → 更新 → 自愈重连）。'),
  partialIndexStrategy: Schema.union([
    Schema.const('auto'),
    Schema.const('cbmignore'),
    Schema.const('subdirs'),
  ]).default(DEFAULT_CONFIG.partialIndexStrategy).description('部分目录索引策略：auto 自动按是否独立 Git 仓选择，cbmignore 单仓排除，subdirs 按子目录拆分。'),

  // --- 索引与更新 ---
  autoIndex: Schema.boolean().default(DEFAULT_CONFIG.autoIndex).description('发现未索引源码 Git 仓库时自动后台建立索引。'),
  autoIndexMode: Schema.union([
    Schema.const('fast'),
    Schema.const('moderate'),
    Schema.const('full'),
  ]).default(DEFAULT_CONFIG.autoIndexMode).description('自动首次建索引模式（fast 最快，moderate/full 含更深语义）。'),
  autoIndexPersistence: Schema.boolean().default(DEFAULT_CONFIG.autoIndexPersistence).description('是否将索引快照持久化到 .codebase-memory/graph.db.zst。'),
  autoIndexMaxFiles: Schema.natural().default(DEFAULT_CONFIG.autoIndexMaxFiles).description('自动索引文件数上限（超过则标记 skipped，可手动强制）。'),
  autoIndexTimeoutMs: Schema.natural().default(DEFAULT_CONFIG.autoIndexTimeoutMs).description('单次索引任务超时时间（毫秒）。'),
  maxConcurrentIndex: Schema.natural().default(DEFAULT_CONFIG.maxConcurrentIndex).description('全局最大并发索引任务数。'),
  autoReindexOnEdit: Schema.boolean().default(DEFAULT_CONFIG.autoReindexOnEdit).description('文件写入或 Git 变更后防抖标记并触发增量更新。'),
  reindexDebounceMs: Schema.natural().default(DEFAULT_CONFIG.reindexDebounceMs).description('变更后增量更新防抖时间（毫秒）。'),
  localFsWatch: Schema.boolean().default(DEFAULT_CONFIG.localFsWatch).description('是否额外启用本地 fs.watch 监听（默认关闭，优先上游 Git-poll + 工具写触发）。'),

  // --- 路由与引导 ---
  autoInject: Schema.boolean().default(DEFAULT_CONFIG.autoInject).description('总开关：是否自动引导 DSH 使用代码缓存（无需手动敲斜杠命令）。'),
  routeMode: Schema.union([
    Schema.const('observe'),
    Schema.const('nudge'),
    Schema.const('soft_gate'),
  ]).default(DEFAULT_CONFIG.routeMode).description('路由模式：observe 仅记录 / nudge 温和提醒 / soft_gate 强引导软拦截。'),
  promptOrder: Schema.number().default(DEFAULT_CONFIG.promptOrder).description('systemPrompt 段落排序（紧贴 tool:grep 1500 前）。'),
  minLines: Schema.natural().default(DEFAULT_CONFIG.minLines).description('read 结果达到该行数时计为长源码读取。'),
  cooldown: Schema.natural().default(DEFAULT_CONFIG.cooldown).description('温和提醒节奏：第 1 次必发，之后每 N 次再发。'),
  softGateCooldown: Schema.natural().default(DEFAULT_CONFIG.softGateCooldown).description('软拦截冷却计数，防止重复打扰与死循环。'),
  includeSource: Schema.string().default(DEFAULT_CONFIG.includeSource).description('判定为源码工作的正则表达式。'),
  excludeSource: Schema.string().default(DEFAULT_CONFIG.excludeSource).description('排除日志、文档、构建产物的正则表达式。'),
  correctMCP: Schema.boolean().default(DEFAULT_CONFIG.correctMCP).description('工具报错时注入针对性参数或 Daemon 自愈纠正。'),
  errorRepeat: Schema.natural().default(DEFAULT_CONFIG.errorRepeat).description('同一错误签名第 1 次必发，之后每 N 次再发。'),

  // --- 底栏入口 ---
  badgeVisible: Schema.boolean().default(DEFAULT_CONFIG.badgeVisible).description('是否在输入栏左侧显示「代码缓存」状态按钮。'),
  badgeCompact: Schema.boolean().default(DEFAULT_CONFIG.badgeCompact).description('紧凑模式：底栏仅显示状态圆点与图标。'),

  // --- 观测与日志 ---
  logLevel: Schema.union([
    Schema.const('off'),
    Schema.const('error'),
    Schema.const('warn'),
    Schema.const('info'),
    Schema.const('debug'),
  ]).default(DEFAULT_CONFIG.logLevel).description('NDJSON 结构化日志记录级别。'),
  logMaxBytes: Schema.natural().default(DEFAULT_CONFIG.logMaxBytes).description('单个日志文件轮转上限（字节）。'),
  logMaxFiles: Schema.natural().default(DEFAULT_CONFIG.logMaxFiles).description('归档日志文件保留数量。'),
  metricsEnabled: Schema.boolean().default(DEFAULT_CONFIG.metricsEnabled).description('是否采集采纳率、耗时分位、节省估算与热点泄漏榜。'),
})

/**
 * Compile a regex pattern safely, falling back to a default pattern when invalid.
 *
 * @param {unknown} value - Candidate regex pattern string.
 * @param {string} fallback - Known-valid default pattern string.
 * @returns {RegExp} Compiled regular expression.
 */
export function compileSafeRegex(value, fallback) {
  if (typeof value === 'string' && value.length > 0) {
    try {
      return new RegExp(value)
    } catch {
      return new RegExp(fallback)
    }
  }
  return new RegExp(fallback)
}

/**
 * Validate and normalize raw plugin config with compiled source regexes.
 *
 * @param {object} [raw] - Raw plugin configuration from Cordis or caller.
 * @returns {object} Resolved configuration object with safe defaults.
 */
export function resolveConfig(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {}
  let validated = input
  try {
    const result = Config['~standard'].validate(input)
    if (result && !result.issues && result.value !== undefined) {
      validated = result.value
    }
  } catch {
    validated = input
  }
  const merged = { ...DEFAULT_CONFIG, ...validated }
  return {
    ...merged,
    maxConcurrentIndex: Math.max(1, Number(merged.maxConcurrentIndex) || DEFAULT_MAX_CONCURRENT_INDEX),
    cooldown: Math.max(1, Number(merged.cooldown) || DEFAULT_COOLDOWN),
    softGateCooldown: Math.max(1, Number(merged.softGateCooldown) || DEFAULT_SOFT_GATE_COOLDOWN),
    errorRepeat: Math.max(1, Number(merged.errorRepeat) || DEFAULT_ERROR_REPEAT),
    circuitFailureThreshold: Math.max(1, Number(merged.circuitFailureThreshold) || DEFAULT_CIRCUIT_THRESHOLD),
    includeSourceRegex: compileSafeRegex(merged.includeSource, DEFAULT_INCLUDE_SOURCE),
    excludeSourceRegex: compileSafeRegex(merged.excludeSource, DEFAULT_EXCLUDE_SOURCE),
  }
}
