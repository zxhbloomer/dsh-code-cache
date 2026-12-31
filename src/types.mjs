/**
 * Shared constants, enumerations, and default values for dsh-code-cache.
 * @module dsh-code-cache/types
 */

/** Plugin identifier registered with Cordis. */
export const PLUGIN_NAME = 'code-cache'

/** Package name used in bundle declarations and UI metadata. */
export const PACKAGE_NAME = 'dsh-code-cache'

/** Producer identity stamped onto injected notices. */
export const SOURCE_KIND = 'code-cache'

/** Default HTTP port for the upstream CBM Lens graph UI. */
export const DEFAULT_UI_PORT = 9749

/** Number of fallback ports scanned when the preferred port is occupied. */
export const UI_PORT_SCAN_RANGE = 11

/** Upstream repository coordinates used for safe binary install and release checks. */
export const UPSTREAM_REPO = 'DeusData/codebase-memory-mcp'
export const UPSTREAM_RELEASES_API = `https://api.github.com/repos/${UPSTREAM_REPO}/releases/latest`
export const UPSTREAM_RELEASES_PAGE = `https://github.com/${UPSTREAM_REPO}/releases`
export const UPSTREAM_INSTALL_SH_URL = `https://raw.githubusercontent.com/${UPSTREAM_REPO}/main/install.sh`
export const UPSTREAM_INSTALL_PS1_URL = `https://raw.githubusercontent.com/${UPSTREAM_REPO}/main/install.ps1`

/** Default indexing mode used on first automatic pass. */
export const DEFAULT_AUTO_INDEX_MODE = 'fast'

/** Default file cap before auto-indexing skips a repository. */
export const DEFAULT_AUTO_INDEX_MAX_FILES = 20000

/** Default timeout (ms) for a single indexing run. */
export const DEFAULT_AUTO_INDEX_TIMEOUT_MS = 180000

/** Default maximum concurrent index jobs. */
export const DEFAULT_MAX_CONCURRENT_INDEX = 2

/** Default debounce delay (ms) after edits or git operations. */
export const DEFAULT_REINDEX_DEBOUNCE_MS = 3000

/** Default minimum line count for `read` calls to qualify as long source reads. */
export const DEFAULT_MIN_LINES = 100

/** Default nudge cadence (emit on 1st qualifying call, then every Nth). */
export const DEFAULT_COOLDOWN = 6

/** Default soft-gate cooldown per `(agent, pattern)`. */
export const DEFAULT_SOFT_GATE_COOLDOWN = 6

/** Default repeat cadence for identical tool error signatures. */
export const DEFAULT_ERROR_REPEAT = 3

/** Default circuit breaker threshold (consecutive fatal failures). */
export const DEFAULT_CIRCUIT_THRESHOLD = 3

/** Default circuit breaker reset cooldown (ms). */
export const DEFAULT_CIRCUIT_RESET_MS = 60000

/** Default system prompt section order (placed immediately before tool:grep at 1500). */
export const DEFAULT_PROMPT_ORDER = 1450

/** Default NDJSON log rotation size threshold (10 MB). */
export const DEFAULT_LOG_MAX_BYTES = 10 * 1024 * 1024

/** Default archived log file count kept on rotation. */
export const DEFAULT_LOG_MAX_FILES = 3

/** Default update check interval (hours). */
export const DEFAULT_UPDATE_CHECK_INTERVAL_HOURS = 24

/** Default source-inclusion regex supporting both POSIX `/` and Windows `\` paths. */
export const DEFAULT_INCLUDE_SOURCE = String.raw`\.(?:kt|kts|java|ts|tsx|mts|cts|js|jsx|mjs|cjs|py|pyw|dart|go|rs|swift|rb|cs|php|c|cc|cpp|cxx|h|hpp|vue|svelte|scala|sql)\b|(?:^|[\s'"=(/\\])(?:src|app|lib|packages|services|modules|core|feature|server|client|internal|cmd|pkg)(?:[/\\]|(?=[\s'")]|$))`

/** Default source-exclusion regex for logs, docs, build output, and VCS metadata. */
export const DEFAULT_EXCLUDE_SOURCE = String.raw`(?:^|[/\\])(?:tmp|var[/\\]folders|test-results|build|dist|out|target|node_modules|docs|\.git|\.cache|coverage)(?:[/\\]|$)|\.log\b|\.md\b|\.txt\b|\.json\b|\.xml\b|\.lock\b`

/** Repository and binary lifecycle states. */
export const INDEX_STATUS = Object.freeze({
  NOT_INSTALLED: 'not_installed',
  DAEMON_CONFLICT: 'daemon_conflict',
  NOT_INDEXED: 'not_indexed',
  QUEUED: 'queued',
  INDEXING: 'indexing',
  READY: 'ready',
  PARTIAL: 'partial',
  UPDATING: 'updating',
  STALE: 'stale',
  DEGRADED: 'degraded',
  ERROR: 'error',
  SKIPPED: 'skipped',
  CIRCUIT_OPEN: 'circuit_open',
})

/** Supported indexing quality modes. */
export const INDEX_MODES = Object.freeze({
  FAST: 'fast',
  MODERATE: 'moderate',
  FULL: 'full',
})

/** Call-graph traversal directions. */
export const TRACE_DIRECTIONS = Object.freeze({
  INBOUND: 'inbound',
  OUTBOUND: 'outbound',
  BOTH: 'both',
})

/** Routing modes controlling how aggressively the plugin steers exploration to CBM. */
export const ROUTE_MODE = Object.freeze({
  OBSERVE: 'observe',
  NUDGE: 'nudge',
  SOFT_GATE: 'soft_gate',
})

/** Scope modes describing how much of a workspace directory is covered by indexes. */
export const SCOPE_MODE = Object.freeze({
  FULL: 'full',
  PARTIAL_CBMIGNORE: 'partial_cbmignore',
  PARTIAL_SUBDIRS: 'partial_subdirs',
})

/** Detected installation source channels for binary upgrades. */
export const INSTALL_SOURCE = Object.freeze({
  SCRIPT: 'script',
  NPM: 'npm',
  PIP: 'pip',
  CUSTOM: 'custom',
  UNKNOWN: 'unknown',
})

/** Supported NDJSON log levels. */
export const LOG_LEVELS = Object.freeze({
  OFF: 'off',
  ERROR: 'error',
  WARN: 'warn',
  INFO: 'info',
  DEBUG: 'debug',
})

/** Numeric severities for log level filtering. */
export const LOG_LEVEL_WEIGHT = Object.freeze({
  off: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
})

/** Canonical event types written to NDJSON logs and pushed over `cbm:event`. */
export const EVENT_TYPES = Object.freeze({
  INDEX_QUEUED: 'index.queued',
  INDEX_START: 'index.start',
  INDEX_READY: 'index.ready',
  INDEX_ERROR: 'index.error',
  INDEX_SKIPPED: 'index.skipped',
  WATCHER_DIRTY: 'watcher.dirty',
  WATCHER_SYNC: 'watcher.sync',
  TOOL_EXEC: 'tool.exec',
  NUDGE_EMIT: 'nudge.emit',
  GATE_DENY: 'gate.deny',
  GATE_ALLOW: 'gate.allow',
  CORRECTION_EMIT: 'correction.emit',
  DAEMON_START: 'daemon.start',
  DAEMON_STOP: 'daemon.stop',
  DAEMON_REPAIR: 'daemon.repair',
  CIRCUIT_OPEN: 'circuit.open',
  CIRCUIT_RESET: 'circuit.reset',
  BINARY_INSTALL: 'binary.install',
  BINARY_UPDATE: 'binary.update',
  SCOPE_UPDATE: 'scope.update',
})

/** All 10 native CBM tool names registered with DSH. */
export const CBM_TOOL_NAMES = Object.freeze([
  'cbm_projects',
  'cbm_search',
  'cbm_outline',
  'cbm_snippet',
  'cbm_trace',
  'cbm_arch',
  'cbm_search_code',
  'cbm_index',
  'cbm_status',
  'cbm_changes',
])

/** Valid AST node labels accepted by `cbm_search`. */
export const SEARCH_LABELS = Object.freeze([
  'Function',
  'Method',
  'Class',
  'Interface',
  'Struct',
  'Enum',
  'Type',
  'Variable',
  'Module',
  'File',
  'Package',
])

/** Exact list of 25 RPC channels registered on `connection.rpc`. */
export const RPC_CHANNELS = Object.freeze([
  'cbm:badge.status',
  'cbm:overview',
  'cbm:projects.list',
  'cbm:projects.index',
  'cbm:projects.changes',
  'cbm:projects.coverage',
  'cbm:projects.setOverride',
  'cbm:projects.remove',
  'cbm:daemon.status',
  'cbm:daemon.repair',
  'cbm:daemon.restart',
  'cbm:metrics.query',
  'cbm:metrics.export',
  'cbm:metrics.reset',
  'cbm:logs.query',
  'cbm:logs.clear',
  'cbm:rules.test',
  'cbm:config.patchMode',
  'cbm:config.patchInject',
  'cbm:binary.status',
  'cbm:binary.install',
  'cbm:binary.update',
  'cbm:binary.prompt',
  'cbm:scope.probe',
  'cbm:scope.set',
])

/** Absolute RPC channel registered on the DSH 0.4 host connection. */
export const RPC_SERVER_CHANNEL = '/cbm'

/** Legacy push event name (DSH 0.4 has no host connection.emit channel). */
export const RPC_EVENT_CHANNEL = 'cbm:event'

/** Supported JSON Schema keywords verified against DSH's strict subset. */
export const SUPPORTED_SCHEMA_KEYWORDS = Object.freeze(new Set([
  'type',
  'properties',
  'required',
  'description',
  'enum',
  'additionalProperties',
  'items',
]))
