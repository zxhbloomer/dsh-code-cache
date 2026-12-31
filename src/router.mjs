/**
 * Tool pipeline router implementing `tools/pre-execute`, `tools/post-execute`,
 * and `tools/result` hooks with:
 *   - `autoInject` master switch (zero slash commands required when on)
 *   - Partial-scope protection (never nudge/gate on unindexed sibling dirs)
 *   - Soft-gate anti-loop guarantee (retrying the same grep always passes)
 *   - Decision-point nudges, error corrections, dirty marking, and metrics
 * @module dsh-code-cache/router
 */

import { randomUUID } from 'node:crypto'
import { baseNameAny, extractObservedPath, gitRootOf, resolveSafeRepoPath } from './discovery.mjs'
import { errorSignatureOf, matchCorrection } from './corrections.mjs'
import { resolveWorkspace } from './tools.mjs'
import { CBM_TOOL_NAMES, EVENT_TYPES, INDEX_STATUS, ROUTE_MODE, SOURCE_KIND } from './types.mjs'

/** Matches grep-family commands inside shell tool invocations. */
export const GREP_COMMAND_REGEX = /(?:^|[\s|&;(])(?:rg|grep|egrep|fgrep|ripgrep|ast-grep|ag|sg)(?=[\s|&;)<]|$)/

/** Matches git commands that can change indexed source files or branches. */
export const GIT_MUTATION_REGEX = /\bgit\s+(?:pull|checkout|switch|merge|rebase|cherry-pick|reset|worktree\s+add)\b/

const CBM_SET = new Set(CBM_TOOL_NAMES)

/** Extract concatenated text from a DSH tool result object. */
export function textOfResult(result) {
  if (!result || !Array.isArray(result.content)) return ''
  return result.content
    .filter((b) => b && typeof b === 'object' && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('')
}

/** Count lines cheaply without allocating a split array. */
export function countLines(text) {
  if (!text) return 0
  let lines = 1
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) lines += 1
  }
  return lines
}

/** Build a frozen producer-sourced notice injected into `additionalContexts`. */
function createNotice(text, summary) {
  const flat = String(summary ?? '').replace(/\s+/g, ' ').trim()
  const bounded = flat.length <= 120 ? flat : `${flat.slice(0, 119)}…`
  return Object.freeze({
    id: randomUUID(),
    role: 'user',
    content: Object.freeze([Object.freeze({ type: 'text', text })]),
    source: Object.freeze({ kind: SOURCE_KIND, form: 'notice', summary: bounded }),
  })
}

/** Check whether a string represents repository source work rather than logs/docs/build output. */
export function isSourceWork(subject, cfg) {
  if (typeof subject !== 'string' || !subject.trim()) return false
  if (cfg.excludeSourceRegex.test(subject)) return false
  return cfg.includeSourceRegex.test(subject)
}

/** Convert an absolute path to repo-relative when inside `repoRoot` so ancestor dirs like `/tmp` never false-exclude source code. */
function subjectForRepo(rawPath, repoRoot) {
  if (!rawPath) return ''
  if (repoRoot) {
    const rel = resolveSafeRepoPath(repoRoot, rawPath)
    if (rel && rel !== '.') return rel
  }
  return rawPath
}

/**
 * Predict source classification and routing decision (also powers P4 RuleTester).
 *
 * @param {object} params - `{ tool, input, cfg, engine, autoInject }`.
 * @returns {object} Detailed prediction output.
 */
export function predictRouteDecision({ tool, input, cfg, engine, autoInject = true }) {
  const raw = String(input ?? '')
  const syntheticExec = tool === 'bash'
    ? { name: 'bash', arguments: { command: raw } }
    : tool === 'read'
      ? { name: 'read', arguments: { file_path: raw, limit: cfg.minLines } }
      : { name: 'grep', arguments: { pattern: raw, path: raw } }

  const observed = extractObservedPath(syntheticExec) || ''
  const git = observed ? gitRootOf(observed) : null
  const repoRoot = git ? git.root : null
  const subject = observed ? subjectForRepo(observed, repoRoot) : raw
  const excluded = cfg.excludeSourceRegex.test(subject)
  const included = cfg.includeSourceRegex.test(subject)
  const isSource = !excluded && included
  const meta = repoRoot ? engine?.getCachedStatus?.(repoRoot) : null
  const project = repoRoot ? engine?.resolveProjectName?.(repoRoot) : null
  const indexStatus = meta?.status || INDEX_STATUS.NOT_INDEXED
  const covered = repoRoot && engine ? engine.isPathCovered(repoRoot, observed) : false

  let predictedDecision = 'allow'
  if (!autoInject || cfg.routeMode === ROUTE_MODE.OBSERVE) {
    predictedDecision = 'allow (observe / autoInject off)'
  } else if (!isSource) {
    predictedDecision = 'allow (non-source)'
  } else if (engine?.isDegraded) {
    predictedDecision = 'allow (degraded)'
  } else if (!covered) {
    predictedDecision = 'allow (not indexed or outside partial scope)'
  } else if (cfg.routeMode === ROUTE_MODE.SOFT_GATE && (tool === 'grep' || (tool === 'bash' && GREP_COMMAND_REGEX.test(raw)))) {
    predictedDecision = 'soft_gate deny (first attempt)'
  } else if (cfg.routeMode === ROUTE_MODE.NUDGE) {
    predictedDecision = 'nudge (post-execute)'
  }

  return {
    observedPath: observed,
    repoRoot,
    project,
    isSource,
    matchedInclude: included,
    matchedExclude: excluded,
    indexStatus,
    covered,
    predictedDecision,
  }
}

/**
 * Resolve agent-level `autoInject` override if set via P0 popover or `/cbm inject`.
 */
function isAutoInjectEnabled(state, sessionId, repoRoot, config) {
  if (sessionId && state.sessionInject.has(sessionId)) return state.sessionInject.get(sessionId)
  if (repoRoot && state.repoInject.has(repoRoot)) return state.repoInject.get(repoRoot)
  return config.autoInject !== false
}

/**
 * Create the router state container and attach `tools/pre-execute`,
 * `tools/post-execute`, and `tools/result` hooks to Cordis `ctx`.
 *
 * @param {object} ctx - Cordis context.
 * @param {object} deps - `{ config, engine, watcher, metrics, logger, onPreflightRepair }`.
 * @returns {object} Router controller exposing runtime mode/inject toggles.
 */
export function attachToolRouter(ctx, deps) {
  const { engine, watcher, metrics, logger } = deps
  const state = {
    config: deps.config,
    sessionInject: new Map(),
    repoInject: new Map(),
    seenNudge: new WeakMap(),
    seenErrors: new WeakMap(),
    deniedPatterns: new Map(), // agentKey|pattern -> count
    pendingFollowup: new Map(), // sessionKey -> { triggerEventId, ts }
    cbmEmptyFallback: new Set(), // sessionKey
  }

  const keyFor = (exec) => exec?.agent?.session?.id || exec?.agent?.id || 'default'
  const sessionIdOf = (exec) => exec?.agent?.session?.id || exec?.agent?.id || null

  const bumpMap = (weak, agent, sig) => {
    const owner = agent && typeof agent === 'object' ? agent : state
    let inner = weak.get(owner)
    if (!inner) {
      inner = new Map()
      weak.set(owner, inner)
    }
    const next = (inner.get(sig) || 0) + 1
    if (inner.size > 64 && !inner.has(sig)) inner.clear()
    inner.set(sig, next)
    return next
  }

  const resolveRepoForExec = (exec) => {
    const observed = extractObservedPath(exec)
    const fallbackCwd = resolveWorkspace(exec?.agent)
    const candidate = observed || fallbackCwd
    const git = gitRootOf(candidate)
    return { observed: observed || candidate, repoRoot: git ? git.root : candidate }
  }

  // --- 1. tools/pre-execute: soft-gate broad source grep when indexed & covered ---
  const onPreExecute = async (exec, next) => {
    const cfg = state.config
    const name = String(exec?.name || '')
    const isGrepLike = name === 'grep' || (name === 'bash' && GREP_COMMAND_REGEX.test(String(exec?.arguments?.command || '')))
    if (!isGrepLike) return next ? next() : { kind: 'allow' }

    const { observed, repoRoot } = resolveRepoForExec(exec)
    const sessionId = sessionIdOf(exec)
    const sKey = keyFor(exec)
    const autoOn = isAutoInjectEnabled(state, sessionId, repoRoot, cfg)

    if (!autoOn || cfg.routeMode !== ROUTE_MODE.SOFT_GATE || engine.isDegraded) {
      return next ? next() : { kind: 'allow' }
    }

    const args = exec?.arguments || {}
    const subject = name === 'grep'
      ? `${subjectForRepo(String(args.path ?? ''), repoRoot)} ${String(args.include ?? '')}`.trim() || String(args.pattern ?? '')
      : subjectForRepo(String(args.command ?? ''), repoRoot)

    if (name === 'grep' && args.path && !isSourceWork(subject, cfg)) {
      return next ? next() : { kind: 'allow' }
    }
    if (name === 'bash' && !isSourceWork(subject, cfg)) {
      return next ? next() : { kind: 'allow' }
    }

    // Never block unindexed repositories or directories outside partial coverage.
    if (!engine.isPathCovered(repoRoot, observed)) {
      engine.ensureIndexed(repoRoot, exec?.agent)
      return next ? next() : { kind: 'allow' }
    }

    const patternKey = `${sKey}|${name === 'grep' ? args.pattern : args.command}`
    // Anti-loop guarantee: retrying the same pattern or falling back after empty CBM allows immediately.
    if (state.cbmEmptyFallback.has(sKey) || (state.deniedPatterns.get(patternKey) || 0) >= 1) {
      state.cbmEmptyFallback.delete(sKey)
      metrics?.recordSignal('gate_allow_fallback', { routeMode: cfg.routeMode, repoRoot, sessionId })
      logger?.log(EVENT_TYPES.GATE_ALLOW, {
        level: 'info',
        sessionId,
        repoRoot,
        tool: name,
        routeMode: cfg.routeMode,
        summary: `Allowed fallback retry for ${name}`,
      })
      return next ? next() : { kind: 'allow' }
    }

    const project = engine.resolveProjectName(repoRoot)
    const samplePattern = name === 'grep' ? String(args.pattern || '<symbol>') : '<symbol>'
    state.deniedPatterns.set(patternKey, 1)
    if (state.deniedPatterns.size > 128) {
      const oldest = state.deniedPatterns.keys().next().value
      state.deniedPatterns.delete(oldest)
    }

    state.pendingFollowup.set(sKey, { triggerEventId: `gate-${Date.now()}`, ts: Date.now() })
    metrics?.recordSignal('gate_deny', { routeMode: cfg.routeMode, repoRoot, sessionId })
    logger?.log(EVENT_TYPES.GATE_DENY, {
      level: 'info',
      sessionId,
      repoRoot,
      project,
      tool: name,
      routeMode: cfg.routeMode,
      summary: `Soft-gated ${name}; guided to cbm_search`,
      detail: { pattern: samplePattern },
    })

    return {
      kind: 'deny',
      reason: `该目录已建立代码缓存（project="${project}"）。请优先调用 cbm_search({ project: "${project}", name_pattern: ${JSON.stringify(samplePattern)} }) 或 cbm_trace(...)；若图谱无结果或确实需要纯文本匹配，原样重试本次 ${name} 将自动放行。`,
    }
  }

  // --- 2. tools/post-execute: error corrections, decision-point nudges, dirty marks ---
  const onPostExecute = async (exec, result, next) => {
    const downstream = next ? await next() : { additionalContexts: [] }
    const cfg = state.config
    const name = String(exec?.name || '')
    const sessionId = sessionIdOf(exec)
    const sKey = keyFor(exec)
    const { observed, repoRoot } = resolveRepoForExec(exec)

    // Dirty marking for writes and git mutations (independent of autoInject).
    if (!result?.isError && (name === 'edit' || name === 'write')) {
      watcher?.markDirty(repoRoot, name)
    } else if (!result?.isError && name === 'bash' && GIT_MUTATION_REGEX.test(String(exec?.arguments?.command || ''))) {
      watcher?.markDirty(repoRoot, 'git_change')
    }

    // Track empty CBM results so subsequent grep is always allowed without friction.
    if (CBM_SET.has(name)) {
      const txt = textOfResult(result)
      if (result?.isError || /No matching|No matches|No call paths/i.test(txt)) {
        state.cbmEmptyFallback.add(sKey)
      }
    }

    // Corrective notices on failed CBM tool calls.
    if (cfg.correctMCP && result?.isError === true && CBM_SET.has(name)) {
      const errText = textOfResult(result)
      const matched = matchCorrection(errText)
      if (matched) {
        const sig = errorSignatureOf(name, errText)
        const count = bumpMap(state.seenErrors, exec?.agent, sig)
        if (count === 1 || count % cfg.errorRepeat === 0) {
          metrics?.recordSignal('correction', { routeMode: cfg.routeMode, repoRoot, sessionId })
          logger?.log(EVENT_TYPES.CORRECTION_EMIT, {
            level: 'warn',
            sessionId,
            repoRoot,
            tool: name,
            isError: true,
            summary: `Correction emitted (${matched.id}) for ${name}`,
            detail: { errorSig: sig, ruleId: matched.id },
          })
          if (matched.triggersRepair) {
            void deps.onPreflightRepair?.()
          }
          return {
            ...downstream,
            additionalContexts: [createNotice(matched.text, `fix ${name}`), ...(downstream?.additionalContexts || [])],
          }
        }
      }
      return downstream
    }

    const autoOn = isAutoInjectEnabled(state, sessionId, repoRoot, cfg)
    if (!autoOn || cfg.routeMode === ROUTE_MODE.OBSERVE) return downstream

    // Detect qualifying grep / bash grep / long source read.
    const args = exec?.arguments || {}
    let triggerText = null
    if (name === 'read' && !result?.isError) {
      const filePath = String(args.file_path || '')
      if (isSourceWork(subjectForRepo(filePath, repoRoot), cfg)) {
        const lines = Math.max(countLines(textOfResult(result)), Number(args.limit) || 0)
        if (lines >= cfg.minLines) {
          triggerText = `刚才读取了 ${baseNameAny(filePath)} 的 ${lines} 行源码`
        }
      }
    } else if (name === 'grep') {
      const scope = `${subjectForRepo(String(args.path || ''), repoRoot)} ${String(args.include || '')}`.trim()
      if (!scope || isSourceWork(scope, cfg)) {
        triggerText = `刚才用 grep 检索了 ${JSON.stringify(String(args.pattern || ''))}`
      }
    } else if (name === 'bash') {
      const cmd = String(args.command || '')
      if (GREP_COMMAND_REGEX.test(cmd) && isSourceWork(subjectForRepo(cmd, repoRoot), cfg)) {
        triggerText = `刚才在 bash 执行了 grep 类源码检索`
      }
    }

    if (!triggerText) return downstream

    // Always kick off background indexing for unindexed git repos when autoIndex is enabled.
    if (!engine.isPathCovered(repoRoot, observed)) {
      engine.ensureIndexed(repoRoot, exec?.agent)
      return downstream
    }

    if (cfg.routeMode !== ROUTE_MODE.NUDGE) return downstream
    const count = bumpMap(state.seenNudge, exec?.agent, name)
    if (count === 1 || count % cfg.cooldown === 0) {
      const project = engine.resolveProjectName(repoRoot)
      const noticeText = `【代码缓存】${triggerText}。当前范围已建索引（project="${project}"），下一步优先用 cbm_search({ project: "${project}", name_pattern: "..." })、cbm_outline({ project: "${project}", file_path: "..." }) 或 cbm_trace(...)，更快且更省上下文。`
      state.pendingFollowup.set(sKey, { triggerEventId: `nudge-${Date.now()}`, ts: Date.now() })
      metrics?.recordSignal('nudge', { routeMode: cfg.routeMode, repoRoot, sessionId })
      logger?.log(EVENT_TYPES.NUDGE_EMIT, {
        level: 'info',
        sessionId,
        repoRoot,
        project,
        tool: name,
        routeMode: cfg.routeMode,
        summary: `Nudge emitted for ${name} (${project})`,
      })
      return {
        ...downstream,
        additionalContexts: [createNotice(noticeText, `nudge ${name}`), ...(downstream?.additionalContexts || [])],
      }
    }

    return downstream
  }

  // --- 3. tools/result: authoritative timing, byte size & conversion metrics ---
  const onResult = (exec, result) => {
    const name = String(exec?.name || '')
    const sessionId = sessionIdOf(exec)
    const sKey = keyFor(exec)
    const { observed, repoRoot } = resolveRepoForExec(exec)
    const isCbm = CBM_SET.has(name)
    const args = exec?.arguments || {}
    const txt = textOfResult(result)
    const resultBytes = Buffer.byteLength(txt, 'utf8')
    const durationMs = Number.isFinite(result?.durationMs) ? result.durationMs : 0

    const isBashGrep = name === 'bash' && GREP_COMMAND_REGEX.test(String(args.command || ''))
    const isLongRead = name === 'read' && Math.max(countLines(txt), Number(args.limit) || 0) >= state.config.minLines
    const isQualifyingSourceOp = isCbm
      || (name === 'grep' && (!args.path || isSourceWork(subjectForRepo(String(args.path), repoRoot), state.config)))
      || (isBashGrep && isSourceWork(subjectForRepo(String(args.command || ''), repoRoot), state.config))
      || (isLongRead && isSourceWork(subjectForRepo(String(args.file_path || ''), repoRoot), state.config))

    if (!isQualifyingSourceOp) return

    const isCovered = isCbm || engine.isPathCovered(repoRoot, observed)
    const unscopedFallback = !isCbm && !isCovered

    let followupSwitched = false
    let followupFrom = null
    if (isCbm && state.pendingFollowup.has(sKey)) {
      followupFrom = state.pendingFollowup.get(sKey).triggerEventId
      state.pendingFollowup.delete(sKey)
      followupSwitched = true
    }

    const project = isCovered ? engine.resolveProjectName(repoRoot) : null
    metrics?.recordExecution({
      tool: name,
      repoRoot,
      sessionId,
      routeMode: state.config.routeMode,
      durationMs,
      resultBytes,
      isError: Boolean(result?.isError),
      degraded: Boolean(result?.degraded),
      isCbm,
      isBashGrep,
      isLongRead,
      isQualifyingSourceOp,
      isCovered,
      unscopedFallback,
      followupSwitched,
      target: String(args.file_path || args.path || args.pattern || args.command || '').slice(0, 120),
    })

    logger?.log(EVENT_TYPES.TOOL_EXEC, {
      level: result?.isError ? 'warn' : 'info',
      sessionId,
      repoRoot,
      project,
      tool: name,
      routeMode: state.config.routeMode,
      durationMs,
      resultBytes,
      isError: Boolean(result?.isError),
      summary: `${name} (${durationMs}ms, ${resultBytes}B)${unscopedFallback ? ' [outside-scope]' : ''}`,
      detail: {
        isCbm,
        isCovered,
        unscopedFallback,
        followupFrom,
        errorSig: result?.isError ? errorSignatureOf(name, txt) : null,
      },
    })
  }

  if (typeof ctx?.on === 'function') {
    const offs = [
      ctx.on('tools/pre-execute', onPreExecute),
      ctx.on('tools/post-execute', onPostExecute),
      ctx.on('tools/result', onResult),
    ]
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => {
        for (const off of offs) {
          if (typeof off === 'function') off()
        }
      }, 'code-cache: tool router hooks')
    }
  }

  return {
    onPreExecute,
    onPostExecute,
    onResult,
    setRouteMode(mode) {
      if (Object.values(ROUTE_MODE).includes(mode)) {
        state.config = { ...state.config, routeMode: mode }
      }
      return state.config.routeMode
    },
    setAutoInject(enabled, scope = 'global', target = {}) {
      const val = Boolean(enabled)
      if (scope === 'session' && target.sessionId) {
        state.sessionInject.set(target.sessionId, val)
      } else if (scope === 'repo' && target.repoRoot) {
        state.repoInject.set(target.repoRoot, val)
      } else {
        state.config = { ...state.config, autoInject: val }
      }
      return { autoInject: val, scope }
    },
    getAutoInject(sessionId, repoRoot) {
      return isAutoInjectEnabled(state, sessionId, repoRoot, state.config)
    },
  }
}
