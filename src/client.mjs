/**
 * Upstream stdio JSON-RPC 2.0 client for `codebase-memory-mcp`.
 * Adds `LOCALAPPDATA`-aware discovery, `refreshExePath()` hot reload,
 * CBM Lens port fallback, preflight integration, backoff circuit breaker,
 * and fixes dropped arguments (`depth`, `end_line` -> `max_lines`, `format`).
 * @module dsh-code-cache/client
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import net from 'node:net'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { runPreflight } from './preflight.mjs'
import {
  DEFAULT_CIRCUIT_RESET_MS,
  DEFAULT_CIRCUIT_THRESHOLD,
  DEFAULT_UI_PORT,
  EVENT_TYPES,
  UI_PORT_SCAN_RANGE,
} from './types.mjs'

/**
 * Create an `AbortError` so DSH tool execution records aborted calls accurately.
 *
 * @param {string} method - RPC method that was aborted.
 * @returns {Error} Error with `name = 'AbortError'`.
 */
function abortError(method) {
  const err = new Error(`codebase-memory-mcp rpc aborted: ${method}`)
  err.name = 'AbortError'
  return err
}

/**
 * Build the ordered list of candidate executable paths for the current platform.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @param {NodeJS.Platform} [platform=process.platform] - Target platform.
 * @returns {string[]} Deduplicated candidate paths checked during discovery.
 */
export function getSearchCandidatePaths(env = process.env, platform = process.platform) {
  const candidates = []
  if (env.CBM_EXE) candidates.push(env.CBM_EXE)
  if (env.CODEBASE_MEMORY_EXE) candidates.push(env.CODEBASE_MEMORY_EXE)

  const isWin = platform === 'win32'
  const exeName = isWin ? 'codebase-memory-mcp.exe' : 'codebase-memory-mcp'
  const home = env.USERPROFILE || env.HOME || homedir()

  if (isWin) {
    const localAppData = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    candidates.push(join(localAppData, 'Programs', 'codebase-memory-mcp', exeName))
    candidates.push(join(home, '.local', 'bin', exeName))
    candidates.push(join(process.cwd(), exeName))
  } else {
    candidates.push(join(home, '.local', 'bin', exeName))
    candidates.push(join('/usr/local/bin', exeName))
    candidates.push(join('/usr/bin', exeName))
    candidates.push(join(process.cwd(), exeName))
  }

  for (const dir of String(env.PATH || '').split(delimiter)) {
    if (dir) candidates.push(join(dir, exeName))
  }

  if (!isWin && existsSync('/proc/sys/fs/binfmt_misc/WSLInterop')) {
    for (const dir of String(env.PATH || '').split(delimiter)) {
      if (dir) candidates.push(join(dir, 'codebase-memory-mcp.exe'))
    }
  }

  return [...new Set(candidates)]
}

/**
 * Locate the `codebase-memory-mcp` executable on disk.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env] - Environment variables.
 * @param {string} [overridePath=''] - Explicit path from plugin config.
 * @param {NodeJS.Platform} [platform=process.platform] - Target platform.
 * @returns {string|null} Resolved executable path or `null` if missing.
 */
export function findCodebaseMemoryExe(env = process.env, overridePath = '', platform = process.platform) {
  if (overridePath && existsSync(overridePath)) return overridePath
  for (const candidate of getSearchCandidatePaths(env, platform)) {
    if (candidate && existsSync(candidate)) return candidate
  }
  return null
}

/**
 * Check whether a TCP port is currently free on loopback.
 *
 * @param {number} port - TCP port number.
 * @returns {Promise<boolean>} True if the port is free.
 */
export function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => {
      server.close(() => resolve(true))
    })
    server.listen(port, '127.0.0.1')
  })
}

/**
 * Pick a free UI port starting at `preferredPort`, scanning forward up to `range`.
 *
 * @param {number} [preferredPort=DEFAULT_UI_PORT] - Preferred CBM Lens port.
 * @param {number} [range=UI_PORT_SCAN_RANGE] - Number of consecutive ports to test.
 * @returns {Promise<number>} Selected port number.
 */
export async function pickAvailablePort(preferredPort = DEFAULT_UI_PORT, range = UI_PORT_SCAN_RANGE) {
  for (let offset = 0; offset < range; offset += 1) {
    const candidate = preferredPort + offset
    if (await isPortFree(candidate)) return candidate
  }
  return preferredPort
}

/**
 * Managed JSON-RPC 2.0 client over stdio for `codebase-memory-mcp`.
 */
export class CodebaseMemoryClient {
  /**
   * @param {object} [opts] - Client options.
   * @param {string} [opts.exePath] - Explicit binary path.
   * @param {boolean} [opts.uiEnabled=true] - Pass `--ui=true` to daemon.
   * @param {number} [opts.port=DEFAULT_UI_PORT] - Preferred CBM Lens port.
   * @param {boolean} [opts.preflightEnabled=true] - Run preflight probe before spawning.
   * @param {number} [opts.circuitFailureThreshold=DEFAULT_CIRCUIT_THRESHOLD] - Fatal errors before opening breaker.
   * @param {number} [opts.circuitResetMs=DEFAULT_CIRCUIT_RESET_MS] - Breaker cooldown in ms.
   * @param {object} [opts.env=process.env] - Environment override.
   * @param {object} [opts.logger] - Optional structured logger or console-like sink.
   * @param {Function} [opts.onEvent] - Optional lifecycle event callback.
   */
  constructor(opts = {}) {
    this.env = opts.env || process.env
    this.overrideExePath = opts.exePath || ''
    this.exePath = findCodebaseMemoryExe(this.env, this.overrideExePath)
    this.uiEnabled = opts.uiEnabled ?? true
    this.preferredPort = opts.port || DEFAULT_UI_PORT
    this.port = this.preferredPort
    this.preflightEnabled = opts.preflightEnabled ?? true
    this.circuitFailureThreshold = opts.circuitFailureThreshold ?? DEFAULT_CIRCUIT_THRESHOLD
    this.circuitResetMs = opts.circuitResetMs ?? DEFAULT_CIRCUIT_RESET_MS
    this.rpcTimeoutMs = opts.rpcTimeoutMs ?? 60_000
    this.initTimeoutMs = opts.initTimeoutMs ?? 30_000
    this.logger = opts.logger || null
    this.onEvent = opts.onEvent || null
    this.preflightFn = opts.preflightFn || runPreflight

    this.child = null
    this.nextId = 1
    this.pending = new Map()
    this.buffer = ''
    this.startPromise = null
    this.serverInfo = null
    this.isDisposed = false
    this.lastPreflight = null

    // Circuit breaker state.
    this.consecutiveFailures = 0
    this.circuitOpenUntil = 0
  }

  /** Whether the resolved binary currently exists on disk. */
  get isAvailable() {
    return Boolean(this.exePath && existsSync(this.exePath))
  }

  /** Whether the circuit breaker is currently open and cooling down. */
  get isCircuitOpen() {
    return this.circuitOpenUntil > Date.now()
  }

  /**
   * Re-scan executable paths so installing or updating the binary takes effect
   * without restarting DSH.
   *
   * @param {string} [overridePath] - Optional new explicit binary path.
   * @returns {string|null} Updated executable path.
   */
  refreshExePath(overridePath) {
    if (overridePath !== undefined) this.overrideExePath = overridePath
    this.exePath = findCodebaseMemoryExe(this.env, this.overrideExePath)
    if (this.isAvailable) {
      this.resetCircuit()
    }
    return this.exePath
  }

  /** Reset circuit breaker counters and allow immediate retry. */
  resetCircuit() {
    const wasOpen = this.isCircuitOpen || this.consecutiveFailures > 0
    this.consecutiveFailures = 0
    this.circuitOpenUntil = 0
    if (wasOpen) {
      this.onEvent?.(EVENT_TYPES.CIRCUIT_RESET, { level: 'info', summary: 'Circuit breaker reset' })
    }
  }

  /** Record a fatal start/RPC failure and open the circuit breaker at threshold. */
  recordFatalFailure(reason) {
    this.consecutiveFailures += 1
    if (this.consecutiveFailures >= this.circuitFailureThreshold) {
      this.circuitOpenUntil = Date.now() + this.circuitResetMs
      this.onEvent?.(EVENT_TYPES.CIRCUIT_OPEN, {
        level: 'warn',
        summary: `Circuit opened after ${this.consecutiveFailures} failures: ${reason}`,
        detail: { reason, openUntil: new Date(this.circuitOpenUntil).toISOString() },
      })
    }
  }

  /** Return a diagnostic snapshot for P1/P2 UI and `/cbm status`. */
  getDiagnostics() {
    return {
      exePath: this.exePath,
      available: this.isAvailable,
      running: this.isRunning(),
      pid: this.child?.pid ?? null,
      uiEnabled: this.uiEnabled,
      port: this.port,
      uiUrl: this.uiEnabled ? `http://localhost:${this.port}/` : null,
      serverInfo: this.serverInfo,
      lastPreflight: this.lastPreflight,
      circuit: {
        open: this.isCircuitOpen,
        consecutiveFailures: this.consecutiveFailures,
        threshold: this.circuitFailureThreshold,
        resetAt: this.circuitOpenUntil > 0 ? new Date(this.circuitOpenUntil).toISOString() : null,
      },
    }
  }

  /** Ensure the child MCP process is spawned and handshake completed. */
  async ensureStarted() {
    if (this.isDisposed) throw new Error('CodebaseMemoryClient is disposed')
    if (this.isCircuitOpen) throw new Error('CodebaseMemoryClient circuit breaker is open')
    if (!this.isAvailable) {
      // One lazy re-probe in case the user installed the binary after boot.
      this.exePath = findCodebaseMemoryExe(this.env, this.overrideExePath)
      if (!this.isAvailable) {
        throw new Error('codebase-memory-mcp executable not found')
      }
    }
    if (this.isRunning()) return
    if (this.startPromise) return this.startPromise

    this.startPromise = (async () => {
      if (this.preflightEnabled) {
        try {
          this.lastPreflight = await this.preflightFn(this.exePath, { env: this.env })
          if (this.lastPreflight?.repaired) {
            this.onEvent?.(EVENT_TYPES.DAEMON_REPAIR, {
              level: 'warn',
              summary: this.lastPreflight.message,
              detail: this.lastPreflight,
            })
          }
        } catch (err) {
          this.lastPreflight = { ok: false, repaired: false, probeBefore: 'error', probeAfter: 'error', message: err.message }
        }
      }

      if (this.uiEnabled) {
        this.port = await pickAvailablePort(this.preferredPort)
      }

      const args = this.uiEnabled ? ['--ui=true', `--port=${this.port}`] : ['--ui=false']
      this.child = spawn(this.exePath, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })

      this.child.stdout.on('data', (chunk) => {
        this.buffer += chunk.toString('utf8')
        this.flushBuffer()
      })

      // Never forward daemon chatter to stdout (stdout may carry host ACP frames).
      this.child.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8').trim()
        if (text && !text.includes('warning:')) {
          this.logger?.debug?.(`[cbm-stderr] ${text}`)
        }
      })

      this.child.on('error', (err) => {
        this.logger?.warn?.(`[cbm-proc] error: ${err.message}`)
        this.rejectAllPending(err)
      })

      this.child.on('close', (code) => {
        this.rejectAllPending(new Error(`codebase-memory-mcp process closed (code: ${code})`))
        this.child = null
        this.startPromise = null
      })

      const initId = this.nextId++
      const initPromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(initId)
          reject(new Error(`codebase-memory-mcp initialize timeout (${this.initTimeoutMs}ms)`))
        }, this.initTimeoutMs)
        this.pending.set(initId, { resolve, reject, timer })
      })

      this.child.stdin.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: initId,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'dsh-code-cache', version: '1.0.0' },
          },
        })}\n`,
      )

      const initResult = await initPromise
      if (initResult?.serverInfo) this.serverInfo = initResult.serverInfo

      this.child.stdin.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          method: 'notifications/initialized',
          params: {},
        })}\n`,
      )

      this.resetCircuit()
      this.onEvent?.(EVENT_TYPES.DAEMON_START, {
        level: 'info',
        summary: `Daemon started (pid=${this.child?.pid}, ui=${this.uiEnabled ? this.port : 'off'})`,
        detail: { pid: this.child?.pid, port: this.port, exePath: this.exePath },
      })
      this.startPromise = null
    })().catch((err) => {
      this.startPromise = null
      this.recordFatalFailure(err.message)
      this.stopChildOnly()
      throw err
    })

    return this.startPromise
  }

  /** Parse newline-delimited JSON-RPC responses from stdout buffer. */
  flushBuffer() {
    let newlineIdx
    while ((newlineIdx = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, newlineIdx).trim()
      this.buffer = this.buffer.slice(newlineIdx + 1)
      if (!line) continue
      try {
        const msg = JSON.parse(line)
        if (msg.id != null && this.pending.has(msg.id)) {
          const { resolve, reject, timer } = this.pending.get(msg.id)
          clearTimeout(timer)
          this.pending.delete(msg.id)
          if (msg.error) {
            reject(new Error(msg.error.message || `JSON-RPC error ${msg.error.code}`))
          } else {
            resolve(msg.result)
          }
        }
      } catch {
        // Ignore non-JSON banner lines.
      }
    }
  }

  /** Reject all in-flight RPC requests and clear their timers. */
  rejectAllPending(err) {
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer)
      reject(err)
    }
    this.pending.clear()
  }

  /**
   * Send one JSON-RPC request with timeout and AbortSignal handling.
   *
   * @param {string} method - JSON-RPC method name.
   * @param {object} [params={}] - Request params.
   * @param {number} [timeoutMs=this.rpcTimeoutMs] - Request timeout.
   * @param {AbortSignal} [signal] - Optional cancellation signal.
   * @returns {Promise<any>} Resolved JSON-RPC result.
   */
  async rpc(method, params = {}, timeoutMs = this.rpcTimeoutMs, signal = undefined) {
    if (signal?.aborted) throw abortError(method)
    await this.ensureStarted()
    const id = this.nextId++

    return new Promise((resolve, reject) => {
      const finish = (fn, value) => {
        clearTimeout(timer)
        this.pending.delete(id)
        signal?.removeEventListener('abort', onAbort)
        fn(value)
      }
      const timer = setTimeout(() => {
        finish(reject, new Error(`codebase-memory-mcp rpc timeout: ${method}`))
      }, timeoutMs)
      const onAbort = () => finish(reject, abortError(method))

      this.pending.set(id, {
        resolve: (value) => finish(resolve, value),
        reject: (err) => finish(reject, err),
        timer,
      })
      signal?.addEventListener('abort', onAbort, { once: true })

      try {
        this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
      } catch (err) {
        finish(reject, err)
      }
    })
  }

  /**
   * Invoke an upstream MCP tool with graceful degradation and circuit breaker tracking.
   *
   * @param {string} toolName - Upstream tool name.
   * @param {object} [args={}] - Tool arguments.
   * @param {AbortSignal} [signal] - Cancellation signal.
   * @returns {Promise<object>} MCP tool result envelope.
   */
  async callTool(toolName, args = {}, signal) {
    if (signal?.aborted) throw abortError('tools/call')
    if (this.isCircuitOpen) {
      return {
        isError: true,
        degraded: true,
        circuitOpen: true,
        content: [{ type: 'text', text: 'Code Cache circuit breaker is open; falling back temporarily.' }],
      }
    }
    if (!this.isAvailable) {
      this.exePath = findCodebaseMemoryExe(this.env, this.overrideExePath)
      if (!this.isAvailable) {
        return {
          isError: true,
          degraded: true,
          notInstalled: true,
          content: [{ type: 'text', text: 'codebase-memory-mcp executable not found. Use /cbm install or the composer Code Cache popover to install it.' }],
        }
      }
    }

    try {
      const result = await this.rpc('tools/call', { name: toolName, arguments: args }, this.rpcTimeoutMs, signal)
      if (!result?.isError) this.resetCircuit()
      return result
    } catch (err) {
      if (err?.name === 'AbortError') throw err
      this.recordFatalFailure(err.message)
      return {
        isError: true,
        degraded: true,
        content: [{ type: 'text', text: `Code Cache degraded: ${err.message}` }],
      }
    }
  }

  /** Compatibility helper returning raw text or throwing on tool error. */
  async call(name, args = {}, signal) {
    const res = await this.callTool(name, args, signal)
    if (res?.isError) {
      const text = (res.content || []).map((c) => (c.type === 'text' ? c.text ?? '' : JSON.stringify(c))).join('\n')
      throw new Error(text || `codebase-memory tool failed: ${name}`)
    }
    return (res?.content || []).map((c) => (c.type === 'text' ? c.text ?? '' : JSON.stringify(c))).join('\n') || '{}'
  }

  /**
   * Build or update an index via upstream `index_repository`.
   *
   * @param {string} repoPath - Absolute path to index.
   * @param {object|string} [optsOrProject] - Mode/persistence options or legacy project string.
   * @param {string} [legacyMode='fast'] - Legacy mode positional argument.
   * @param {AbortSignal} [signal] - Cancellation signal.
   */
  async indexRepository(repoPath, optsOrProject, legacyMode = 'fast', signal) {
    const opts = typeof optsOrProject === 'object' && optsOrProject !== null
      ? optsOrProject
      : { mode: legacyMode }
    const payload = { repo_path: repoPath, mode: opts.mode || 'fast' }
    if (opts.persistence === true) payload.persistence = true
    if (opts.async === true) payload.async = true
    if (opts.status === true) payload.status = true
    return this.callTool('index_repository', payload, opts.signal || signal)
  }

  /** Poll an async indexing job by repository path (upstream `index_repository` with status flag). */
  indexJobStatus(repoPath, signal) {
    return this.callTool('index_repository', { repo_path: repoPath, status: true }, signal)
  }

  /** Delete a project's graph database so the next index starts from scratch. */
  deleteProject(project, signal) {
    return this.callTool('delete_project', { project }, signal)
  }

  /** Search AST symbols while stripping empty `semantic_query` keys. */
  async searchGraph(args = {}, signal) {
    const payload = { project: args.project }
    if (args.name_pattern) payload.name_pattern = args.name_pattern
    if (args.label) payload.label = args.label
    if (args.file_path_pattern || args.file_pattern) payload.file_path_pattern = args.file_path_pattern || args.file_pattern
    if (args.limit) payload.limit = args.limit
    return this.callTool('search_graph', payload, signal)
  }

  /** Fetch symbol outline for a file without loading the entire file. */
  async getFileOutline(args = {}, signal) {
    const payload = {
      project: args.project,
      file_path: args.file_path || args.filePath || '',
    }
    return this.callTool('get_file_outline', payload, signal)
  }

  /** Fetch a bounded code snippet, converting `end_line` to `max_lines` when needed. */
  async getCodeSnippet(args = {}, signal) {
    const payload = {
      project: args.project,
      qualified_name: args.qualified_name || args.qualifiedName || args.symbol || '',
    }
    if (args.file_path || args.filePath) payload.file_path = args.file_path || args.filePath
    const startLine = args.start_line ?? args.startLine
    const endLine = args.end_line ?? args.endLine
    let maxLines = args.max_lines ?? args.maxLines
    if (Number.isFinite(startLine) && startLine > 0) payload.start_line = startLine
    if (!Number.isFinite(maxLines) && Number.isFinite(endLine) && Number.isFinite(startLine) && endLine >= startLine) {
      maxLines = endLine - startLine + 1
    }
    if (Number.isFinite(maxLines) && maxLines > 0) payload.max_lines = maxLines
    return this.callTool('get_code_snippet', payload, signal)
  }

  /** Trace inbound, outbound, or bidirectional call paths. */
  async tracePath(args = {}, signal) {
    const payload = {
      project: args.project,
      function_name: args.function_name || args.symbol || '',
      direction: args.direction || 'both',
      depth: args.depth || args.max_depth || args.maxDepth || 3,
    }
    return this.callTool('trace_path', payload, signal)
  }

  /** Query directory-level architecture, properly forwarding `depth`. */
  async getArchitecture(args = {}, signal) {
    const payload = {
      project: args.project,
      path: args.path || args.directory || '',
    }
    if (Number.isFinite(args.depth)) payload.depth = args.depth
    if (args.aspects) payload.aspects = args.aspects
    return this.callTool('get_architecture', payload, signal)
  }

  /** Search indexed source files using a text/regex pattern. */
  async searchCode(args = {}, signal) {
    const payload = {
      project: args.project,
      pattern: args.pattern || args.query || '',
    }
    if (args.file_pattern || args.filePattern) payload.file_pattern = args.file_pattern || args.filePattern
    if (args.limit) payload.limit = args.limit
    return this.callTool('search_code', payload, signal)
  }

  /** List all indexed projects (requests JSON when supported by upstream). */
  async listProjects(signal) {
    return this.callTool('list_projects', { format: 'json' }, signal)
  }

  /** Query upstream index status for one project. */
  async indexStatus(project, signal) {
    return this.callTool('index_status', { project }, signal)
  }

  /** Detect changed symbols since `baseBranch` or HEAD. */
  async detectChanges(project, baseBranch, signal) {
    const payload = { project }
    if (baseBranch) payload.base_branch = baseBranch
    return this.callTool('detect_changes', payload, signal)
  }

  /** Verify index coverage for a project or optional subset of paths. */
  async checkIndexCoverage(project, paths, signal) {
    const payload = { project }
    if (Array.isArray(paths) && paths.length > 0) payload.paths = paths
    return this.callTool('check_index_coverage', payload, signal)
  }

  /** Return whether the child MCP process is alive. */
  isRunning() {
    return Boolean(this.child && !this.child.killed && this.child.exitCode === null)
  }

  /** Kill the active child without permanently disposing this client (allows restart). */
  stopChildOnly() {
    if (this.child) {
      try {
        this.child.kill('SIGTERM')
      } catch {
        // Ignore already-exited process.
      }
      this.child = null
    }
    this.buffer = ''
    this.rejectAllPending(new Error('CodebaseMemoryClient stopped'))
  }

  /** Restart the daemon cleanly (re-probes executable path and port). */
  async restart() {
    this.stopChildOnly()
    this.isDisposed = false
    this.refreshExePath()
    await this.ensureStarted()
    return this.getDiagnostics()
  }

  /** Start the daemon eagerly. */
  start() {
    return this.ensureStarted()
  }

  /** Permanently stop the client and release pending promises. */
  stop() {
    this.isDisposed = true
    this.stopChildOnly()
    this.onEvent?.(EVENT_TYPES.DAEMON_STOP, { level: 'info', summary: 'Daemon stopped' })
  }

  /** Dispose this client and clear shared singleton if it matches. */
  dispose() {
    this.stop()
    if (sharedClient === this) sharedClient = null
  }
}

let sharedClient = null

/** Retrieve or create the shared singleton client. */
export function getOrCreateCodeClient(opts = {}) {
  if (!sharedClient || sharedClient.isDisposed) {
    sharedClient = new CodebaseMemoryClient(opts)
  }
  return sharedClient
}

/** Dispose and clear the shared singleton client. */
export function resetSharedCodeClient() {
  if (sharedClient) {
    sharedClient.dispose()
    sharedClient = null
  }
}

export const findExe = findCodebaseMemoryExe
export const getOrCreateClient = getOrCreateCodeClient
